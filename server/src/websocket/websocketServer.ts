import { musicService } from "../music/catalog.js";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import WebSocket, { WebSocketServer } from "ws";
import { ClientMessageSchema } from "@karaoke/shared";
import type { VoiceManager } from "../bot/VoiceManager.js";
import { RoomManager } from "../rooms/RoomManager.js";
import { getActivity, type Identity } from "./tickets.js";
import { authenticate } from "./authHandler.js";
import { handleRoomCommand, broadcastRoomState } from "./messageHandler.js";
import { sendMessage, broadcastOnlineCount, type Clients } from "./messaging.js";
import { bindMusicEvents, createMusicHandler } from "./musicHandler.js";
import { bindVoiceEvents, createVoiceHandler } from "./voiceHandler.js";

export function setupWebSocketServer(server: Server, voice?: VoiceManager): WebSocketServer {
    const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });
    wss.on("connection", createSessionHandler(voice));
    return wss;
}

// The locally initiated WSS connection becomes a single Activity session.
// The first frame comes from Render after consumption of the one-use OAuth ticket.
export function connectActivity(socket: WebSocket, voice: VoiceManager, owner: string) {
    createSessionHandler(voice, owner)(socket);
}

function createSessionHandler(voice?: VoiceManager, owner?: string) {
    const rooms = new RoomManager();
    const clients: Clients = new Map();
    if (voice) {
        bindVoiceEvents(voice, clients);
        bindMusicEvents(voice, clients);
    }

    return (socket: WebSocket) => {
        const clientId = randomUUID();
        const handleMusic = createMusicHandler(voice);
        const handleVoice = createVoiceHandler(voice);
        let checking = false;
        let timer: NodeJS.Timeout | undefined;
        let nextSearch = 0;
        if (!owner) timer = setTimeout(() => socket.close(1008, "Login timeout"), 12000);

        function admit(identity: Identity): void {
            clearTimeout(timer);
            clients.set(clientId, { ...identity, socket });
            sendMessage(socket, { type: "CONNECTED", clientId, localBot: owner ? true : undefined });
            if (identity.instanceId) {
                const room = rooms.joinRoom(clientId, "discord:" + identity.instanceId);
                broadcastRoomState(room, clients);
                const status = voice?.status(identity.instanceId) ?? "idle";
                sendMessage(socket, { type: "VOICE_STATE", status });
                const music = voice?.musicState(identity.instanceId);
                if (music) sendMessage(socket, music);
            }
            broadcastOnlineCount(clients);
        }

        socket.on("error", error => console.error("WebSocket error:", error));

        socket.on("message", async raw => {
            if (socket.readyState !== WebSocket.OPEN) return;
            try {
                const json = JSON.parse(raw.toString());
                if (owner && !clients.has(clientId)) {
                    if (checking) return;
                    checking = true;
                    const identity = json?.identity;
                    if (json?.type !== "OPEN_ACTIVITY" || identity?.userId !== owner ||
                        typeof identity.username !== "string" || typeof identity.instanceId !== "string" ||
                        !/^[a-zA-Z0-9_-]{1,256}$/.test(identity.instanceId) || !await getActivity(identity)) {
                        return socket.close(1008,"Activity access denied");
                    }
                    if (socket.readyState === WebSocket.OPEN) {
                        admit({ userId:owner, username:identity.username, instanceId:identity.instanceId });
                    }
                    return;
                }
                const result = ClientMessageSchema.safeParse(json);
                if (!result.success) {
                    sendMessage(socket, { type: "ERROR", message: "Invalid message format" });
                    return;
                }

                const data = result.data;
                const client = clients.get(clientId);
                if (!client) {
                    if (checking) return;
                    checking = true;
                    const identity = await authenticate(clientId, data);
                    if (socket.readyState !== WebSocket.OPEN) return;
                    if (!identity) return socket.close(1008, "Access denied");

                    admit(identity);
                    return;
                }

                switch (data.type) {
                    case "LOCAL_SEARCH": {
                        const {query,requestId} = data;
                        if (!owner || Date.now() < nextSearch) {
                            sendMessage(socket,{type:"LOCAL_RESULTS",requestId,songs:[],failed:true});
                            return;
                        }
                        nextSearch = Date.now()+250;
                        try {
                            const songs = await musicService.search(query);
                            sendMessage(socket,{type:"LOCAL_RESULTS",requestId,songs:songs.slice(0,20),failed:false});
                        } catch {
                            sendMessage(socket,{type:"LOCAL_RESULTS",requestId,songs:[],failed:true});
                        }
                        return;
                    }
                    case "AUTH":
                    case "GUEST":
                        return socket.close(1008, "Already connected");
                    case "QUEUE_ADD":
                    case "QUEUE_REMOVE":
                    case "QUEUE_SKIP":
                        await handleMusic(client, data);
                        return;
                    case "PLAY_SONG":
                        await handleMusic(client, "PLAY", data.songId);
                        return;
                    case "MUSIC":
                        await handleMusic(client, data.action);
                        return;
                    case "VOICE_JOIN":
                    case "VOICE_LEAVE":
                        await handleVoice(client, data.type);
                        return;
                    default:
                        handleRoomCommand(clientId, data, rooms, clients);
                }
            } catch {
                socket.close(1011, "Message or login failed");
            }
        });

        socket.on("close", () => {
            clearTimeout(timer);
            const instance = clients.get(clientId)?.instanceId;
            if (!clients.delete(clientId)) return;
            const room = rooms.leaveRoom(clientId);
            if (room) broadcastRoomState(room, clients);
            if (instance && room?.isEmpty) voice?.release(instance);
            broadcastOnlineCount(clients);
        });
    };
}

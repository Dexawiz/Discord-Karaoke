import type { Server } from "node:http";
import WebSocket, { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { ClientMessageSchema } from "@karaoke/shared";
import { RoomManager } from "../rooms/RoomManager.js";
import { sendMessage, broadcastOnlineCount } from "./messaging.js";
import { handleMessage, broadcastRoomState, type Clients } from "./messageHandler.js";
import { consumeTicket, getActivity, type Identity } from "./tickets.js";

import type { VoiceManager } from "../bot/VoiceManager.js";

export function setupWebSocketServer(server: Server, voice?: VoiceManager): WebSocketServer {
    const roomManager = new RoomManager();
    const clients: Clients = new Map();
    const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });

    if (voice) {
        voice.onChange = (instanceId, status) => {
            for (const client of clients.values()) {
                if (client.instanceId === instanceId) {
                    sendMessage(client.socket, { type: "VOICE_STATE", status });
                }
            }
        };
    }

    wss.on("connection", (socket) => {
        let voiceBusy = false;
        let nextVoiceRequest = 0;
        const clientId = randomUUID();
        let checking = false;
        const timer = setTimeout(() => socket.close(1008, "Login timeout"), 12000);
        socket.on("error", error => console.error("WebSocket error:", error));

        function admit(identity: Identity): void {
            if (socket.readyState !== WebSocket.OPEN) return;
            clearTimeout(timer);
            clients.set(clientId, { ...identity, socket });
            sendMessage(socket, { type: "CONNECTED", clientId });
            if (identity.instanceId) {
                const room = roomManager.joinRoom(clientId, "discord:" + identity.instanceId);
                broadcastRoomState(room, clients);
                sendMessage(socket, { type: "VOICE_STATE", status: voice?.status(identity.instanceId) ?? "idle" });
            }
            broadcastOnlineCount(clients);
        }

        socket.on("message", async raw => {
            if (socket.readyState !== WebSocket.OPEN) return;
            try {
                const result = ClientMessageSchema.safeParse(JSON.parse(raw.toString()));
                if (!result.success) {
                    sendMessage(socket, { type: "ERROR", message: "Invalid message format" });
                    return;
                }
                const data = result.data;
                if (clients.has(clientId)) {
                    if (data.type === "AUTH" || data.type === "GUEST") {
                        socket.close(1008, "Already connected");
                        return;
                    }
                    if (data.type === "VOICE_JOIN" || data.type === "VOICE_LEAVE") {
                        const identity = clients.get(clientId);
                        const fail = (message: string) => sendMessage(socket, { type: "VOICE_ERROR", message });
                        if (!identity?.instanceId || !voice) return fail("Voice requires Discord and a running bot");
                        if (voiceBusy || Date.now() < nextVoiceRequest) return fail("Please wait a moment");
                        voiceBusy = true;
                        nextVoiceRequest = Date.now() + 1500;
                        try {
                            const location = await getActivity(identity);
                            if (socket.readyState !== WebSocket.OPEN || !clients.has(clientId)) return;
                            if (!location?.guildId || !location.channelId) return fail("Open the Activity in a server voice channel");
                            await voice.command({
                                userId: identity.userId, instanceId: identity.instanceId,
                                guildId: location.guildId, channelId: location.channelId
                            }, data.type);
                            sendMessage(socket, { type: "VOICE_STATE", status: voice.status(identity.instanceId) });
                        } catch (error) {
                            fail(error instanceof Error ? error.message : "Voice request failed");
                        } finally {
                            voiceBusy = false;
                        }
                        return;
                    }
                    handleMessage(socket, clientId, data, roomManager, clients);
                    return;
                }

                // Only one login attempt may run per connection.
                if (checking) return;
                checking = true;
                if (data.type === "GUEST" && process.env.NODE_ENV !== "production") {
                    admit({ userId: clientId, username: "Guest-" + clientId.slice(0, 8), instanceId: null });
                    return;
                }
                const identity = data.type === "AUTH" ? consumeTicket(data.ticket) : undefined;
                if (!identity || !await getActivity(identity)) {
                    socket.close(1008, "Access denied");
                    return;
                }
                admit(identity);
            } catch {
                socket.close(1011, "Message or login failed");
            }
        });

        socket.on("close", () => {
            clearTimeout(timer);
            const instance = clients.get(clientId)?.instanceId;
            if (!clients.delete(clientId)) return;
            const room = roomManager.leaveRoom(clientId);
            if (room) broadcastRoomState(room, clients);
            if (instance && room?.isEmpty) voice?.release(instance);
            broadcastOnlineCount(clients);
        });
    });
    return wss;
}

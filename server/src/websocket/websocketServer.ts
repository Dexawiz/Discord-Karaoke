import type { Server } from "node:http";
import WebSocket, { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { ClientMessageSchema } from "@karaoke/shared";
import { RoomManager } from "../rooms/RoomManager.js";
import { sendMessage, broadcastOnlineCount } from "./messaging.js";
import { handleMessage, broadcastRoomState, type Clients } from "./messageHandler.js";
import { consumeTicket, isParticipant, type Identity } from "./tickets.js";

export function setupWebSocketServer(server: Server): WebSocketServer {
    const roomManager = new RoomManager();
    const clients: Clients = new Map();
    const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 });

    wss.on("connection", (socket) => {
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
                if (!identity || !await isParticipant(identity)) {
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
            if (!clients.delete(clientId)) return;
            const room = roomManager.leaveRoom(clientId);
            if (room) broadcastRoomState(room, clients);
            broadcastOnlineCount(clients);
        });
    });
    return wss;
}

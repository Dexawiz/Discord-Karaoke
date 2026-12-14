import type { Server } from "node:http";
import WebSocket, { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import { ClientMessageSchema } from "@karaoke/shared";

import { RoomManager } from "../rooms/RoomManager.js";

import {
    sendMessage,
    broadcastOnlineCount
} from "./messaging.js";

import {
    handleMessage,
    broadcastRoomState
} from "./messageHandler.js";

export function setupWebSocketServer(
    server: Server
): WebSocketServer {
    const roomManager = new RoomManager();

    const clients = new Map<string, WebSocket>();

    const wss = new WebSocketServer({
        server,
        path: "/ws",
        maxPayload: 16 * 1024
    });

    wss.on("connection", (socket) => {
        const clientId = randomUUID();

        clients.set(clientId, socket);

        console.log("Client connected:", clientId);

        socket.on("error", (error) => {
            console.error("WebSocket error:", error);
        });

        sendMessage(socket, {
            type: "CONNECTED",
            clientId
        });

        broadcastOnlineCount(wss);

        socket.on("message", (rawData) => {
            try {
                const json: unknown = JSON.parse(
                    rawData.toString()
                );

                const result =
                    ClientMessageSchema.safeParse(json);

                if (!result.success) {
                    console.warn(result.error.issues);

                    sendMessage(socket, {
                        type: "ERROR",
                        message: "Invalid message format"
                    });

                    return;
                }

                handleMessage(
                    socket,
                    clientId,
                    result.data,
                    roomManager,
                    clients
                );

            } catch (error) {
                console.error("Message processing failed:", error);

                sendMessage(socket, {
                    type: "ERROR",
                    message: "Failed to process message"
                });
            }
        });

        socket.on("close", () => {
            clients.delete(clientId);

            const room = roomManager.leaveRoom(clientId);

            if (room) {
                broadcastRoomState(room, clients);
            }

            broadcastOnlineCount(wss);

            console.log("Client disconnected:", clientId);
        });
    });

    return wss;
}
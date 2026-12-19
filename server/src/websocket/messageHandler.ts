import type WebSocket from "ws";
import type { Identity } from "./tickets.js";

import type { ClientMessage } from "@karaoke/shared";
import type { RoomManager } from "../rooms/RoomManager.js";
import type { Room } from "../rooms/Room.js";
import { sendMessage } from "./messaging.js";

export type Clients = Map<string, Identity & { socket: WebSocket }>;

export function handleMessage(
    socket: WebSocket,
    clientId: string,
    data: ClientMessage,
    roomManager: RoomManager,
    clients: Clients
): void {
    const sender = clients.get(clientId);
    if (!sender) return;
    if (sender.instanceId && data.type !== "CHAT") {
        sendMessage(socket, { type: "ERROR", message: "Activity room is fixed" });
        return;
    }
    switch (data.type) {
        case "JOIN_ROOM": {
            const previousRoom = roomManager.getClientRoom(clientId);

            const room = roomManager.joinRoom(
                clientId,
                "guest:" + data.roomId
            );

            if (previousRoom && previousRoom.id !== room.id) {
                broadcastRoomState(previousRoom, clients);
            }

            broadcastRoomState(room, clients);

            break;
        }

        case "LEAVE_ROOM": {
            const room = roomManager.leaveRoom(clientId);

            sendMessage(socket, {
                type: "ROOM_LEFT"
            });

            if (room) {
                broadcastRoomState(room, clients);
            }

            break;
        }

        case "CHAT": {
            const room = roomManager.getClientRoom(clientId);

            if (!room) {
                sendMessage(socket, {
                    type: "ERROR",
                    message: "You must join a room first"
                });

                return;
            }

            for (const memberId of room.getMembers()) {
                const memberSocket = clients.get(memberId)?.socket;

                if (memberSocket) {
                    sendMessage(memberSocket, {
                        type: "MESSAGE",
                        senderId: sender.userId,
                        username: sender.username,
                        message: data.message
                    });
                }
            }

            break;
        }
    }
}

export function broadcastRoomState(
    room: Room,
    clients: Clients
): void {
    const connections = room.getMembers();
    const members = [...new Set(connections.map(id => clients.get(id)?.userId)
        .filter((id): id is string => id !== undefined))];

    for (const memberId of connections) {
        const socket = clients.get(memberId)?.socket;

        if (socket) {
            sendMessage(socket, {
                type: "ROOM_STATE",
                roomId: room.id,
                members: members
            });
        }
    }
}

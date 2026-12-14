import type WebSocket from "ws";
import type { ClientMessage } from "@karaoke/shared";
import type { RoomManager } from "../rooms/RoomManager.js";
import type { Room } from "../rooms/Room.js";
import { sendMessage } from "./messaging.js";

export function handleMessage(
    socket: WebSocket,
    clientId: string,
    data: ClientMessage,
    roomManager: RoomManager,
    clients: Map<string, WebSocket>
): void {
    switch (data.type) {
        case "JOIN_ROOM": {
            const previousRoom = roomManager.getClientRoom(clientId);

            const room = roomManager.joinRoom(
                clientId,
                data.roomId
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
                const memberSocket = clients.get(memberId);

                if (memberSocket) {
                    sendMessage(memberSocket, {
                        type: "MESSAGE",
                        senderId: clientId,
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
    clients: Map<string, WebSocket>
): void {
    const members = room.getMembers();

    for (const memberId of members) {
        const socket = clients.get(memberId);

        if (socket) {
            sendMessage(socket, {
                type: "ROOM_STATE",
                roomId: room.id,
                members: members
            });
        }
    }
}
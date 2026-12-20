import type { ServerMessage } from "@karaoke/shared";

import { renderOnlineCount } from "../ui/appView";

import {
    renderRoomState,
    renderRoomLeft
} from "../ui/roomView";

import {
    renderChatMessage,
    clearChat
} from "../ui/chatView";

let currentRoomId: string | null = null;

export function handleServerMessage(
    data: ServerMessage
): void {
    switch (data.type) {
        case "ONLINE_COUNT": {
            renderOnlineCount(data.count);
            break;
        }

        case "CONNECTED": {
            console.log("Client ID:", data.clientId);
            break;
        }

        case "MESSAGE": {
            renderChatMessage(
                data.username,
                data.message
            );

            break;
        }

        case "ROOM_STATE": {
            if (currentRoomId !== data.roomId) {
                clearChat();
            }

            currentRoomId = data.roomId;

            renderRoomState(
                data.roomId,
                data.members
            );

            break;
        }

        case "ROOM_LEFT": {
            resetRoom();
            break;
        }

        case "ERROR": {
            console.warn("Server error:", data.message);
            break;
        }
    }
}

export function resetRoom(): void {
    currentRoomId = null;

    renderRoomLeft();
    clearChat();
}

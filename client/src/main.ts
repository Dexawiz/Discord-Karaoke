import "./style.css";

import {
    checkServer,
    fetchInfo
} from "./api/appApi";

import {
    renderAppInfo,
    renderServerStatus,
    renderOnlineCount
} from "./ui/appView";

import {
    connectWebSocket,
    sendCommand
} from "./websocket/websocket";

import {
    handleServerMessage,
    resetRoom
} from "./websocket/messageHandler";

import { initializeDiscordSdk } from "./discord/discordSdk";

import {
    renderDiscordStatus,
    renderDiscordInfo,
    renderDiscordUser
} from "./ui/discordView";

import { authenticateDiscord } from "./discord/discordAuth";

// HTTP initialization

async function initialize(): Promise<void> {
    try {
        const health = await checkServer();
        const isOnline = health.status === "ok";

        renderServerStatus(isOnline);

        if (!isOnline) {
            return;
        }

    } catch (error) {
        renderServerStatus(false);
        console.error("Server connection failed:", error);
        return;
    }

    try {
        const info = await fetchInfo();
        renderAppInfo(info);

    } catch (error) {
        console.error("Failed to fetch app info:", error);
    }
}

async function initializeDiscord(): Promise<void> {
    try {
        const sdk = await initializeDiscordSdk();

        if (!sdk) {
            renderDiscordStatus("Browser mode");
            return;
        }

        renderDiscordStatus("Discord connected");

        renderDiscordInfo(
            sdk.instanceId,
            sdk.channelId,
            sdk.guildId
        );

        renderDiscordStatus("Authenticating...");

        const user = await authenticateDiscord(sdk);

        renderDiscordUser(
            user.username,
            user.id
        );

        renderDiscordStatus("Discord authenticated");

    } catch (error) {
        renderDiscordStatus("Discord authentication failed");

        console.error("Discord initialization failed:", error);
    }
}
// WebSocket initialization

const socket = connectWebSocket(
    handleServerMessage,
    () => {
        resetRoom();
        renderOnlineCount(0);
    }
);

// Chat

const sendButton =
    document.querySelector<HTMLButtonElement>("#send-button");

const messageInput =
    document.querySelector<HTMLInputElement>("#message-input");

sendButton?.addEventListener("click", () => {
    const message = messageInput?.value.trim();

    if (!message || !messageInput) {
        return;
    }

    const sent = sendCommand(socket, {
        type: "CHAT",
        message
    });

    if (sent) {
        messageInput.value = "";
    }
});

// Rooms

const roomInput =
    document.querySelector<HTMLInputElement>("#room-input");

const joinButton =
    document.querySelector<HTMLButtonElement>("#join-room-button");

const leaveButton =
    document.querySelector<HTMLButtonElement>("#leave-room-button");

joinButton?.addEventListener("click", () => {
    const roomId = roomInput?.value.trim();

    if (!roomId) {
        return;
    }

    sendCommand(socket, {
        type: "JOIN_ROOM",
        roomId
    });
});

leaveButton?.addEventListener("click", () => {
    sendCommand(socket, {
        type: "LEAVE_ROOM"
    });
});

// Start application

void initialize();
void initializeDiscord();
import { initSongSearch, localSearchMessage } from "./ui/songSearch";
import "./style.css";
import { initDesign } from "./ui/design";
import { musicPanel } from "./ui/musicPanel";
import { voicePanel } from "./ui/voicePanel";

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
            if (import.meta.env.DEV) {
                renderDiscordStatus("Browser mode");
                startSocket();
            } else {
                renderDiscordStatus("Open this Activity in Discord");
            }
            return;
        }

        renderDiscordStatus("Discord connected");

        renderDiscordInfo(
            sdk.instanceId,
            sdk.channelId,
            sdk.guildId
        );

        renderDiscordStatus("Authenticating...");

        const { user, ticket } = await authenticateDiscord(sdk);

        renderDiscordUser(
            user.username,
            user.id
        );

        renderDiscordStatus("Checking Activity membership...");
        startSocket(ticket);

    } catch (error) {
        renderDiscordStatus("Discord authentication failed");

        console.error("Discord initialization failed:", error);
    }
}
// WebSocket initialization

let socket: WebSocket | undefined;

function startSocket(ticket?: string): void {
    let viewer = false;
    const connection = connectWebSocket(data => {
        localSearchMessage(data,connection);
        if (data.type === "CONNECTED") {
            socket = connection;
            viewer = !!data.viewer;
            if (viewer) {
                document.body.classList.add("viewer");
                renderDiscordStatus("Watching · Host controls playback");
                document.querySelector<HTMLButtonElement>('[data-panel="upnext"]')!.click();
            } else if (ticket) renderDiscordStatus("Discord authenticated");
            else setRoomControls(true);
        }
        if (ticket && data.type === "VOICE_STATE") {
            if (viewer) {
                if (data.status !== "ready") musicPanel.waitForHost();
                return;
            }
            voicePanel.update(connection, data.status);
            musicPanel.connect(data.status === "ready" ? connection : null);
        }
        if (data.type === "MUSIC_STATE") musicPanel.render(data);
        if (data.type === "MUSIC_ERROR") musicPanel.error(data.message);
        if (data.type === "VOICE_ERROR") voicePanel.error(data.message);
        if (data.type === "ROOM_STATE") setChat(true);
        if (data.type === "ROOM_LEFT") setChat(false);
        handleServerMessage(data);
    }, () => {
        musicPanel.connect(null);
        voicePanel.hide();
        socket = undefined;
        setChat(false);
        setRoomControls(false);
        resetRoom();
        renderOnlineCount(0);
        renderDiscordStatus("Disconnected. Reopen the Activity or reload the page.");
    });
    connection.addEventListener("open", () => {
        sendCommand(connection, ticket ? { type: "AUTH", ticket } : { type: "GUEST" });
    }, { once: true });
}

// Chat

const sendButton =
    document.querySelector<HTMLButtonElement>("#send-button");

const messageInput =
    document.querySelector<HTMLInputElement>("#message-input");

sendButton?.addEventListener("click", () => {
    const message = messageInput?.value.trim();

    if (!socket || !message || !messageInput) {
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

    if (!socket || !roomId) {
        return;
    }

    sendCommand(socket, {
        type: "JOIN_ROOM",
        roomId
    });
});

leaveButton?.addEventListener("click", () => {
    if (!socket) return;
    sendCommand(socket, {
        type: "LEAVE_ROOM"
    });
});

function setChat(enabled: boolean): void {
    if (sendButton) sendButton.disabled = !enabled;
    if (messageInput) messageInput.disabled = !enabled;
}

function setRoomControls(visible: boolean): void {
    for (const element of [roomInput, joinButton, leaveButton]) {
        if (element) element.hidden = !visible;
    }
}

initDesign();
setChat(false);
setRoomControls(false);

// Start application

void initialize();
void initializeDiscord();

initSongSearch();

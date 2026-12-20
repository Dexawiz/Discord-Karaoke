import WebSocket from "ws";
import type { MusicAction, QueueCommand } from "@karaoke/shared";
import type { VoiceManager } from "../bot/VoiceManager.js";
import { getActivity } from "./tickets.js";
import { sendMessage, type Clients, type ConnectedClient } from "./messaging.js";

export function bindMusicEvents(voice: VoiceManager, clients: Clients): void {
    voice.onMusic = (instanceId, state) => {
        for (const client of clients.values()) {
            if (client.instanceId === instanceId) sendMessage(client.socket, state);
        }
    };
}

export function createMusicHandler(voice?: VoiceManager) {
    let busy = false;
    let next = 0;
    return async (client: ConnectedClient, action: MusicAction | QueueCommand, songId?: string): Promise<void> => {
        const { socket, instanceId, userId } = client;
        const fail = (message: string) => sendMessage(socket, { type: "MUSIC_ERROR", message });
        if (!voice || !instanceId) return fail("Open the Activity in Discord");
        if (busy || Date.now() < next) return fail("Please wait a moment");
        busy = true;
        next = Date.now() + 500;
        try {
            const location = await getActivity(client);
            if (socket.readyState !== WebSocket.OPEN) return;
            if (!location?.guildId || !location.channelId) return fail("Activity unavailable");
            await voice.controlMusic({
                guildId: location.guildId, channelId: location.channelId, userId, instanceId
            }, action, songId, client.username);
        } catch (error) {
            console.warn("Music command failed:", error instanceof Error ? error.message : "unknown");
            if (error instanceof Error && error.message === "Queue full") return fail("Queue full (20 tracks)");
            fail("Playback unavailable. Check your voice channel and try again.");
        } finally {
            busy = false;
        }
    };
}

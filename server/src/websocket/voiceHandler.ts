import WebSocket from "ws";
import type { VoiceManager } from "../bot/VoiceManager.js";
import { getActivity } from "./tickets.js";
import { sendMessage, type Clients, type ConnectedClient } from "./messaging.js";

const COOLDOWN_MS = 1500;
type VoiceAction = Parameters<VoiceManager["command"]>[1];

export function bindVoiceEvents(voice: VoiceManager, clients: Clients): void {
    voice.onChange = (instanceId, status) => {
        for (const client of clients.values()) {
            if (client.instanceId === instanceId) {
                sendMessage(client.socket, { type: "VOICE_STATE", status });
            }
        }
    };
}

// One handler per socket. Slow requests must not block other participants.
export function createVoiceHandler(voice?: VoiceManager) {
    let busy = false;
    let nextRequest = 0;

    return async function handleVoice(
        client: ConnectedClient,
        action: VoiceAction
    ): Promise<void> {
        const { socket, instanceId, userId } = client;
        function fail(message: string): void {
            sendMessage(socket, { type: "VOICE_ERROR", message });
        }

        if (!instanceId || !voice) return fail("Voice requires Discord and a running bot");
        if (busy || Date.now() < nextRequest) return fail("Please wait a moment");

        busy = true;
        nextRequest = Date.now() + COOLDOWN_MS;
        try {
            // Derive the target from Discord again, even for an authenticated socket.
            const location = await getActivity(client);
            if (socket.readyState !== WebSocket.OPEN) return;
            if (!location?.guildId || !location.channelId) {
                return fail("Open the Activity in a server voice channel");
            }

            await voice.command({
                userId,
                instanceId,
                guildId: location.guildId,
                channelId: location.channelId
            }, action);

            sendMessage(socket, { type: "VOICE_STATE", status: voice.status(instanceId) });
        } catch (error) {
            fail(error instanceof Error ? error.message : "Voice request failed");
        } finally {
            busy = false;
        }
    };
}

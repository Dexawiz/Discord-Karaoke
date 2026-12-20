import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Client } from "discord.js";
import type { VoiceManager } from "../bot/VoiceManager.js";

export async function playDemo(client: Client, voice: VoiceManager, userId: string,
    guildId: string | undefined, signal: AbortSignal) {
    signal.throwIfAborted();
    const matches = client.guilds.cache.filter(guild =>
        (!guildId || guild.id === guildId) && !!guild.voiceStates.cache.get(userId)?.channelId
    );
    const guild = matches.first();
    if (!guild) throw new Error("Join a voice channel on a server with this bot. Check DEV_USER_ID and DEV_GUILD_ID.");
    if (matches.size !== 1) throw new Error("Multiple voice channels found. Set DEV_GUILD_ID.");
    if (guild.members.me?.voice.channelId) throw new Error("Bot already in voice. Disconnect it before testing.");

    const channelId = guild.voiceStates.cache.get(userId)!.channelId!;
    const instanceId = "dev:" + randomUUID();
    const target = { instanceId, guildId: guild.id, channelId, userId };
    const release = () => voice.release(instanceId);
    signal.addEventListener("abort", release, {once:true});
    let started = false;
    let finished = false;
    let failure = "";
    let last = -1;
    voice.onMusic = (id, state) => {
        if (id !== instanceId) return;
        if (state.error) failure = state.error;
        if (state.status === "playing") {
            started = true;
            const second = Math.floor(state.positionMs / 1000);
            if (second !== last) console.log(state.title, second + "s");
            last = second;
        }
        if (state.status === "idle" && started) finished = true;
    };
    try {
        console.log("Joining", guild.name, "/", guild.channels.cache.get(channelId)?.name);
        await voice.command(target, "VOICE_JOIN");
        signal.throwIfAborted();
        const memberPresent = () => guild.voiceStates.cache.get(userId)?.channelId === channelId;
        if (!memberPresent()) throw new Error("User left voice");
        console.log("Voice ready. Starting demo.ogg");
        await voice.controlMusic(target, "PLAY");
        const start = Date.now();
        while (!finished && !failure) {
            signal.throwIfAborted();
            if (!memberPresent()) throw new Error("User left voice");
            if (voice.status(instanceId) !== "ready") throw new Error("Voice disconnected");
            if (Date.now() - start > (started ? 60000 : 12000)) throw new Error("Playback timeout");
            await sleep(200, undefined, {signal});
        }
        if (failure) throw new Error(failure);
        console.log("Demo finished");
    } finally {
        signal.removeEventListener("abort", release);
        release();
    }
}

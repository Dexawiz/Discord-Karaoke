import { createInterface, type Interface } from "node:readline";
import type { Client } from "discord.js";
import type { VoiceManager } from "../bot/VoiceManager.js";
import { catalog, musicService } from "../music/catalog.js";
import { findChannel } from "./findChannel.js";
import { createCommands, help } from "./commands.js";

export async function runTerminal(client: Client, voice: VoiceManager, userId: string,
    guildId: string | undefined, signal: AbortSignal) {
    signal.throwIfAborted();
    const { target, guild, channelId, instanceId } = findChannel(client, userId, guildId);
    let terminal: Interface | undefined;
    let closed = false;
    const close = () => {
        if (closed) return;
        closed = true;
        terminal?.close();
        voice.release(instanceId);
    };
    signal.addEventListener("abort", close, {once:true});
    const present = () => guild.voiceStates.cache.get(userId)?.channelId === channelId;
    const monitor = setInterval(() => {
        if (!present() || voice.status(instanceId) === "idle") {
            console.log("Voice session ended");
            close();
        }
    }, 500);

    try {
        console.log("Joining", guild.name, "/", guild.channels.cache.get(channelId)?.name);
        await voice.command(target, "VOICE_JOIN");
        if (closed || !present() || voice.status(instanceId) !== "ready") return;
        const execute = createCommands(musicService, {
            state: () => voice.musicState(instanceId),
            scan: () => catalog.scan(),
            send: (action, id) => voice.controlMusic(target, action, id, client.users.cache.get(userId)?.username ?? "Dev")
        });
        console.log("Voice ready. " + help);
        await execute("list");
        if (closed) return;
        const rl = terminal = createInterface({input:process.stdin, output:process.stdout, prompt:"music> "});
        rl.on("SIGINT", close);
        voice.onMusic = (id, state) => {
            if (id === instanceId && state.error) {
                console.error("\n" + state.error);
                rl.prompt(true);
            }
        };
        rl.prompt();
        for await (const line of rl) {
            if (closed) break;
            try {
                if (!await execute(line)) break;
            } catch (error) {
                console.error(error instanceof Error ? error.message : "Command failed");
            }
            if (!closed) rl.prompt();
        }
    } finally {
        clearInterval(monitor);
        signal.removeEventListener("abort", close);
        close();
    }
}

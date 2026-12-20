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
        let visible = false;
        let last = "";
        const display = (state: ReturnType<typeof voice.musicState>) => {
            const frame = state?.lyrics;
            if (!visible || !frame || state?.status === "buffering") { last = ""; return; }
            const token = JSON.stringify([state?.songId, frame.status, frame.index]);
            if (token === last) return;
            last = token;
            const text = frame.status === "synced" ? frame.current || "♫"
                : frame.status === "loading" ? "Looking for lyrics…"
                : frame.status === "missing" ? "No synced lyrics" : "Lyrics unavailable";
            console.log("\n♪ " + text);
            rl.prompt(true);
        };
        voice.onMusic = (id, state) => {
            if (id === instanceId && !closed) display(state);
            if (id === instanceId && state.error) {
                console.error("\n" + state.error);
                rl.prompt(true);
            }
        };
        rl.prompt();
        for await (const line of rl) {
            if (closed) break;
            try {
                const command = line.trim().toLowerCase();
                if (/^lyrics(?: on| off)?$/.test(command)) {
                    visible = command === "lyrics" ? !visible : command === "lyrics on";
                    console.log(visible ? "Lyrics on" : "Lyrics off");
                    last = "";
                    display(voice.musicState(instanceId));
                    if (last) continue;
                } else if (!await execute(line)) break;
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

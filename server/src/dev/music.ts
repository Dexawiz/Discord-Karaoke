import { checkAudioNode } from "../lavalink/check.js";
import { startAudioNode } from "../lavalink/managed.js";
import { nodeName } from "../lavalink/engine.js";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { VoiceManager } from "../bot/VoiceManager.js";
import { load, request } from "../lavalink/node.js";
import { catalog, musicService } from "../music/catalog.js";
import { runTerminal } from "./terminal.js";
import { playDemo } from "./playDemo.js";

async function main() {
    if (process.env.AUDIO_ENGINE !== "rezaletlink") process.env.AUDIO_ENGINE = "lavalink";
    const stopAudio = await startAudioNode();
    try { await runMusic(); } finally { await stopAudio(); }
}

async function runMusic() {
    if (process.argv.includes("--check")) return checkAudioNode();
    process.env.MUSIC_DEBUG ??= "1";
    const info = await request("info");
    if (process.argv[2] === "--search") {
        if (!info.sourceManagers.includes("youtube")) throw new Error("No YouTube source on audio server");
        const songs = await musicService.search("yt:" + process.argv.slice(3).join(" "));
        console.table(songs.map(({ title, artist, durationMs }) => ({ title, artist, durationMs })));
        return;
    }
    const demoMode = process.argv.includes("--demo");
    if (demoMode) {
        const demo = await load("demo.ogg");
        console.log(nodeName(), info.version.semver, "demo.ogg", demo.info.length ? demo.info.length + " ms" : "loaded (duration unavailable)");
    } else {
        console.log(nodeName(), info.version.semver, "| Local tracks:", await catalog.scan());
    }

    const token = (process.env.DEV_BOT_TOKEN || process.env.DISCORD_BOT_TOKEN)?.trim();
    const userId = process.env.DEV_USER_ID?.trim();
    const guildId = process.env.DEV_GUILD_ID?.trim();
    if (!token) throw new Error("Missing DEV_BOT_TOKEN or DISCORD_BOT_TOKEN");
    if (!userId || !/^\d{17,20}$/.test(userId)) throw new Error("Set DEV_USER_ID to your Discord user ID");
    if (guildId && !/^\d{17,20}$/.test(guildId)) throw new Error("Invalid DEV_GUILD_ID");

    const client = new Client({intents:[GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates]});
    const controller = new AbortController();
    const stop = () => controller.abort(new Error("Test interrupted"));
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    client.on(Events.Error, () => controller.abort(new Error("Discord connection error")));
    const timer = setTimeout(() => controller.abort(new Error("Discord login timeout")), 30000);
    try {
        await new Promise<void>((resolve, reject) => {
            controller.signal.addEventListener("abort", () => reject(controller.signal.reason), {once:true});
            client.once(Events.ClientReady, () => resolve());
            void client.login(token).catch(() => reject(new Error("Discord login failed. Check bot token.")));
        });
        clearTimeout(timer);
        console.log("Bot online:", client.user?.tag);
        const run = demoMode ? playDemo : runTerminal;
        await run(client, new VoiceManager(client), userId, guildId, controller.signal);
    } finally {
        clearTimeout(timer);
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
        await client.destroy();
    }
}

main().catch(error => {
    console.error(error instanceof Error ? error.message : "Music test failed");
    process.exitCode = 1;
});

import { Client, Events, GatewayIntentBits } from "discord.js";
import { VoiceManager } from "../bot/VoiceManager.js";
import { load, request } from "../lavalink/node.js";
import { playDemo } from "./playDemo.js";

async function main() {
    process.env.AUDIO_ENGINE = "lavalink";
    const info = await request("info");
    const demo = await load("demo.ogg");
    console.log("Lavalink", info.version.semver, "demo.ogg", demo.info.length, "ms");
    if (process.argv.includes("--check")) return;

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
        await playDemo(client, new VoiceManager(client), userId, guildId, controller.signal);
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

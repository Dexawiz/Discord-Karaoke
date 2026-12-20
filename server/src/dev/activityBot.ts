import { Client, Events, GatewayIntentBits } from "discord.js";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import { VoiceManager } from "../bot/VoiceManager.js";
import { startAudioNode } from "../lavalink/managed.js";
import { catalog } from "../music/catalog.js";
import { checkConfig } from "./relay.js";
import { connectActivity } from "../websocket/websocketServer.js";

async function main() {
    const {key,owner} = checkConfig();
    const token = process.env.DISCORD_BOT_TOKEN;
    if (!token || !process.env.DISCORD_CLIENT_ID) throw new Error("Set DISCORD_BOT_TOKEN and DISCORD_CLIENT_ID");
    const url = new URL(process.argv[2] ?? process.env.KARAOKE_RELAY_URL ?? "");
    if (url.protocol !== "wss:" || url.pathname !== "/ws" || url.username || url.password)
        throw new Error("Expected wss://your-service.onrender.com/ws");
    process.env.NODE_ENV = "production";
    process.env.AUDIO_ENGINE = "rezaletlink";
    process.env.MUSIC_DEBUG ??= "1";
    if (process.env.REZALET_URL) throw new Error("Unset REZALET_URL for the local audio test");
    const client = new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildVoiceStates]});
    const stopAudio = await startAudioNode();
    let socket: WebSocket | undefined;
    const abort = new AbortController();
    const stop = () => { abort.abort(); socket?.terminate(); };
    process.once("SIGINT",stop);
    process.once("SIGTERM",stop);
    try {
        console.log("Local tracks:", await catalog.scan());
        const ready = once(client, Events.ClientReady, {signal:AbortSignal.timeout(30000)});
        await Promise.all([ready,client.login(token)]);
        if (client.user?.id !== process.env.DISCORD_CLIENT_ID) throw new Error("Bot and Activity application IDs differ");
        const voice = new VoiceManager(client);
        console.log("Bot online:",client.user.tag);
        while (!abort.signal.aborted) {
            const ws = socket = new WebSocket(url, {
                headers:{"X-Karaoke-Worker":key}, handshakeTimeout:30000, maxPayload:32768,
                followRedirects:false, perMessageDeflate:false
            });
            ws.on("error", e => console.error("Relay:",e.message));
            let fatal = false;
            let authenticated = false;
            let seen = Date.now();
            const check = setInterval(() => { if (Date.now()-seen > 55000) ws.terminate(); },10000);
            ws.on("ping", () => { seen = Date.now(); });
            const hello = setTimeout(() => ws.terminate(), 35000);
            ws.once("message", raw => {
                clearTimeout(hello);
                try {
                    const welcome = JSON.parse(raw.toString());
                    if (welcome.type !== "WORKER_READY" || welcome.owner !== owner) throw new Error();
                    console.log("Relay ready. Open Karaoke Party in Discord.");
                    authenticated = true;
                    connectActivity(ws,voice,owner);
                } catch {
                    fatal = true;
                    ws.close(1008,"Check Render mode and DEV_USER_ID");
                }
            });
            const code = await new Promise<number>(resolve => ws.once("close", resolve));
            clearInterval(check);
            clearTimeout(hello);
            if (fatal || (code === 1008 && !authenticated && !abort.signal.aborted)) {
                console.error("Check KARAOKE_RELAY_KEY, DEV_USER_ID and Render mode.");
                process.exitCode = 1;
                return;
            }
            if (!abort.signal.aborted) {
                console.log("Relay closed",code,"Reconnecting…");
                await wait(code === 1000 ? 500 : 4000, undefined, {signal:abort.signal}).catch(() => {});
            }
        }
    } finally {
        socket?.terminate();
        await client.destroy();
        await stopAudio();
    }
}

main().catch(e => {
    console.error(e instanceof Error ? e.message : "Local bot failed");
    process.exitCode = 1;
});

import { covers } from "./routes/covers.js";
import { setupRelay } from "./dev/relay.js";
import { startAudioNode } from "./lavalink/managed.js";
import { catalog, musicService } from "./music/catalog.js";
import { createMusicRoutes } from "./routes/musicRoutes.js";
import express from "express";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { appRoutes } from "./routes/appRoutes.js";
import { setupWebSocketServer } from "./websocket/websocketServer.js";
import { authRoutes } from "./routes/authRoutes.js";
import { MusicBot } from "./bot/MusicBot.js";

const app = express();

const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

// HTTP API

app.use("/api", appRoutes);
app.use("/api/covers", covers);
app.use("/api/auth", authRoutes);

const relayMode = process.env.KARAOKE_LOCAL_BOT === "true";
if (relayMode) {
    app.use("/api/music", (_req, res) => {
        res.status(403).json({error:"Use the authenticated Activity for local search"});
    });
} else {
    console.log("Songs indexed", await catalog.scan());
    app.use("/api/music", createMusicRoutes(musicService));
}

// Static frontend files

const clientDistPath = fileURLToPath(
    new URL("../../client/dist/", import.meta.url)
);

app.use(express.static(clientDistPath));

// HTTP and WebSocket server

const server = createServer(app);

const stopAudio = relayMode ? async () => {} : await startAudioNode();
async function shutdown() {
    await stopAudio();
    process.exit(0);
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
if (relayMode) {
    setupRelay(server);
    console.log("Local bot mode. Waiting for worker.");
} else {
    const bot = new MusicBot();
    setupWebSocketServer(server, bot.voice);
    const token = process.env.DISCORD_BOT_TOKEN?.trim();
    if (token) void bot.start(token).catch(() => console.error("Bot login failed"));
    else console.warn("Bot disabled: missing DISCORD_BOT_TOKEN");
}

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});

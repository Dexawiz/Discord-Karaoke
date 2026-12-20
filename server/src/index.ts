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
app.use("/api/auth", authRoutes);

console.log("Songs indexed", await catalog.scan());
app.use("/api/music", createMusicRoutes(musicService));

// Static frontend files

const clientDistPath = fileURLToPath(
    new URL("../../client/dist/", import.meta.url)
);

app.use(express.static(clientDistPath));

// HTTP and WebSocket server

const server = createServer(app);

const stopAudio = await startAudioNode();
async function shutdown() {
    await stopAudio();
    process.exit(0);
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
const bot = new MusicBot();

setupWebSocketServer(server, bot.voice);

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});

// Discord Bot

const token = process.env.DISCORD_BOT_TOKEN?.trim();

if (token) {
    void bot.start(token).catch((error: unknown) => {
        console.error(
            "Bot login failed:",
            error instanceof Error
                ? error.message
                : "Unknown error"
        );
    });
} else {
    console.warn("Bot disabled: missing DISCORD_BOT_TOKEN");
}
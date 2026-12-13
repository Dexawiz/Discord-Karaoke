import express from "express";
import { createServer } from "node:http";
import WebSocket, { WebSocketServer } from "ws";

const app = express();
const PORT = 3000;

app.use(express.json());

// HTTP endpoints

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        service: "discord-karaoke"
    });
});

app.get("/api/info", (req, res) => {
    res.json({
        name: "discord-karaoke",
        version: "2.0.0",
        description: "A multiplayer karaoke activity for Discord"
    });
});

// HTTP server

const server = createServer(app);

// WebSocket server

const wss = new WebSocketServer({
    server,
    path: "/ws"
});

wss.on("connection", (socket) => {
    console.log("Client connected");

    socket.on("error", (error) => {
        console.error("WebSocket error:", error);
    });

    socket.send(JSON.stringify({
        type: "CONNECTED",
        message: "Welcome to Discord Karaoke!"
    }));

    socket.on("message", (data) => {
        const message = data.toString();

        console.log("Received:", message);

        socket.send(JSON.stringify({
            type: "ECHO",
            message: message
        }));
    });

    socket.on("close", () => {
        console.log("Client disconnected");
    });
});

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
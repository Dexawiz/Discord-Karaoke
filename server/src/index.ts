import express from "express";
import { createServer } from "node:http";
import WebSocket, { WebSocketServer } from "ws";
import { randomUUID } from "node:crypto";
import type { ServerMessage } from "@karaoke/shared";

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
    const clientId = randomUUID();

    console.log("Client connected with ID:", clientId);

    socket.on("error", (error) => {
        console.error("WebSocket error:", error);
    });

    sendMessage(socket, {
        type: "CONNECTED",
        clientId: clientId
    });

    broadcastOnlineCount();

    socket.on("message", (data) => {
        const message = data.toString();

        console.log("Received:", message);

        broadcast({
            type: "MESSAGE",
            senderId: clientId,
            message: message
        });
    });

    socket.on("close", () => {
        console.log("Client disconnected with ID:", clientId);

        broadcastOnlineCount();
    });
});

function sendMessage(
    socket: WebSocket,
    message: ServerMessage
): void {
    if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
    }
}

function broadcast(message: ServerMessage): void {
    const payload = JSON.stringify(message);

    wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
        }
    });
}

function broadcastOnlineCount(): void {
    broadcast({
        type: "ONLINE_COUNT",
        count: wss.clients.size
    });
}

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
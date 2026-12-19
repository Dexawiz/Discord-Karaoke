import express from "express";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

import { appRoutes } from "./routes/appRoutes.js";
import { setupWebSocketServer } from "./websocket/websocketServer.js";
import { authRoutes } from "./routes/authRoutes.js";

const app = express();

const PORT = Number(process.env.PORT) || 3000;

app.use(express.json());

// HTTP API

app.use("/api", appRoutes);
app.use("/api/auth", authRoutes);

// Static frontend files

const clientDistPath = fileURLToPath(
    new URL("../../client/dist/", import.meta.url)
);

app.use(express.static(clientDistPath));

// HTTP and WebSocket server

const server = createServer(app);

setupWebSocketServer(server);

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
});
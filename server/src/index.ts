import express from "express";
import { createServer } from "node:http";

import { appRoutes } from "./routes/appRoutes.js";
import { setupWebSocketServer } from "./websocket/websocketServer.js";

const app = express();
const PORT = 3000;

app.use(express.json());
app.use("/api", appRoutes);

const server = createServer(app);

setupWebSocketServer(server);

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
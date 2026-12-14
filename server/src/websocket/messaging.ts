import WebSocket, { WebSocketServer } from "ws";
import type { ServerMessage } from "@karaoke/shared";

export function sendMessage(
    socket: WebSocket,
    message: ServerMessage
): void {
    if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
    }
}

export function broadcast(
    wss: WebSocketServer,
    message: ServerMessage
): void {
    const payload = JSON.stringify(message);

    wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(payload);
        }
    });
}

export function broadcastOnlineCount(
    wss: WebSocketServer
): void {
    broadcast(wss, {
        type: "ONLINE_COUNT",
        count: wss.clients.size
    });
}
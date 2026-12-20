import type { Identity } from "./tickets.js";
import WebSocket from "ws";
import type { ServerMessage } from "@karaoke/shared";

export type ConnectedClient = Identity & { socket: WebSocket };
export type Clients = Map<string, ConnectedClient>;

export function sendMessage(
    socket: WebSocket,
    message: ServerMessage
): void {
    if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
    }
}

// Count Discord accounts globally and guest tabs separately.
export function broadcastOnlineCount(clients: Clients): void {
    const online = new Set<string>();
    let guests = 0;
    for (const client of clients.values()) {
        if (client.instanceId) online.add(client.userId);
        else guests++;
    }
    for (const client of clients.values()) {
        sendMessage(client.socket, {
            type: "ONLINE_COUNT",
            count: client.instanceId ? online.size : guests
        });
    }
}

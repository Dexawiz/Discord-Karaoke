import {
    ServerMessageSchema,
    type ServerMessage,
    type ClientMessage
} from "@karaoke/shared";

export function connectWebSocket(
    onMessage: (message: ServerMessage) => void,
    onDisconnect: () => void
): WebSocket {
    const protocol = window.location.protocol === "https:"
        ? "wss:"
        : "ws:";

    const url = `${protocol}//${window.location.host}/ws`;

    const socket = new WebSocket(url);

    socket.addEventListener("open", () => {
        console.log("WebSocket connected");
    });

    socket.addEventListener("message", (event) => {
        try {
            const json: unknown = JSON.parse(event.data);

            const result = ServerMessageSchema.safeParse(json);

            if (!result.success) {
                console.warn(
                    "Invalid server message:",
                    result.error.issues
                );

                return;
            }

            onMessage(result.data);

        } catch (error) {
            console.error("Failed to process message:", error);
        }
    });

    socket.addEventListener("close", () => {
        console.log("WebSocket disconnected");

        onDisconnect();
    });

    socket.addEventListener("error", (error) => {
        console.error("WebSocket error:", error);
    });

    return socket;
}

export function sendCommand(
    socket: WebSocket,
    command: ClientMessage
): boolean {
    if (socket.readyState !== WebSocket.OPEN) {
        console.warn("WebSocket is not connected");
        return false;
    }

    socket.send(JSON.stringify(command));

    return true;
}
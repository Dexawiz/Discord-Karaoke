import type { ServerMessage } from "@karaoke/shared";
export function connectWebSocket(): WebSocket {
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
            const data = JSON.parse(event.data) as ServerMessage;

            switch (data.type) {
                case "ONLINE_COUNT": {
                    const element =
                        document.getElementById("online-count");

                    if (element) {
                        element.textContent = `Online: ${data.count}`;
                    }

                    break;
                }

                case "MESSAGE": {
                    console.log(`${data.senderId}: ${data.message}`);
                    break;
                }

                case "CONNECTED": {
                    console.log(`Connected with client ID: ${data.clientId}`);
                    break;
                }
            }
        } catch (error) {
            console.error("Failed to process message:", error);
        }
    });

    socket.addEventListener("close", () => {
        console.log("WebSocket disconnected");
    });

    socket.addEventListener("error", (error) => {
        console.error("WebSocket error:", error);
    });

    return socket;
}
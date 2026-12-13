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
            const data = JSON.parse(event.data);

            console.log("Received:", data);

            if (data.type === "ONLINE_COUNT") {
                const onlineCount = document.getElementById("online-count");

                if (onlineCount) {
                    onlineCount.textContent = `Online: ${data.count}`;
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
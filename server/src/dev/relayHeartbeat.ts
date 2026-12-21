import WebSocket from "ws";

export function monitorRelay(ws: WebSocket, intervalMs = 15000, timeoutMs = 60000) {
    const start = performance.now();
    let seen = start;
    let last = "open";
    const mark = (kind: string) => {
        seen = performance.now();
        last = kind;
    };
    ws.on("open", () => mark("open"));
    ws.on("message", () => mark("message"));
    ws.on("ping", () => mark("ping"));
    ws.on("pong", () => mark("pong"));

    // Do not require unsolicited ping frames from the server.
    const timer = setInterval(() => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (performance.now() - seen >= timeoutMs) {
            console.warn("Local relay timeout: no incoming frames for", Math.round(performance.now()-seen), "ms");
            ws.terminate();
            return;
        }
        ws.ping();
    }, intervalMs);
    timer.unref();
    ws.once("close", () => clearInterval(timer));
    return () => {
        const now = performance.now();
        return "uptime=" + Math.round((now-start)/1000) + "s last=" + last +
            " " + Math.round((now-seen)/1000) + "s ago";
    };
}

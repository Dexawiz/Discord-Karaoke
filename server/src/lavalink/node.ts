import WebSocket from "ws";
import { posix } from "node:path";

function config() {
    const password = process.env.LAVALINK_PASSWORD;
    if (!password) throw new Error("Missing LAVALINK_PASSWORD");
    const url = new URL(process.env.LAVALINK_URL || "http://127.0.0.1:2333");
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid Lavalink URL");
    return { origin: url.origin, headers: { Authorization: password } };
}

export async function request(path: string, method = "GET", data?: unknown) {
    const { origin, headers } = config();
    const response = await fetch(origin + "/v4/" + path, {
        method, headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify(data), signal: AbortSignal.timeout(8000), redirect: "error"
    });
    if (!response.ok) throw new Error("Lavalink HTTP " + response.status);
    return response.status === 204 ? null : response.json();
}

export function connect(userId: string) {
    const { origin, headers } = config();
    return new WebSocket(origin.replace(/^http/, "ws") + "/v4/websocket", {
        headers: { ...headers, "User-Id": userId, "Client-Name": "DiscordKaraoke/2.0" },
        handshakeTimeout: 8000
    });
}

// Only server-side catalog filenames are passed here.
export async function load(filename: string) {
    const identifier = posix.join(process.env.LAVALINK_MUSIC_DIR || "/music", filename);
    const result = await request("loadtracks?" + new URLSearchParams({ identifier }));
    if (result.loadType !== "track" || !result.data?.encoded) throw new Error("Cannot load audio in Lavalink");
    return result.data;
}

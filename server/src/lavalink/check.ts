import { once } from "node:events";
import { connect, load, request } from "./node.js";

try {
    const info = await request("info");
    console.log("Lavalink", info.version.semver);
    const demo = await load("demo.ogg");
    console.log("demo.ogg", demo.info.length, "ms");
    const socket = connect(process.env.DISCORD_CLIENT_ID || "123456789012345678");
    try {
        const [raw] = await once(socket, "message", { signal: AbortSignal.timeout(10000) });
        if (JSON.parse(raw.toString()).op !== "ready") throw new Error("No ready event");
        console.log("Lavalink WebSocket ready");
    } finally { socket.close(); }
} catch (error) {
    console.error(error instanceof Error ? error.message : "Lavalink check failed");
    process.exitCode = 1;
}

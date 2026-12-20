import { once } from "node:events";
import { connect, load, request } from "./node.js";
import { startAudioNode } from "./managed.js";
import { nodeName } from "./engine.js";

export async function checkAudioNode() {
    const info = await request("info");
    console.log(nodeName(), info.version.semver);
    const demo = await load("demo.ogg");
    console.log("demo.ogg", demo.info.length ? demo.info.length + " ms" : "loaded (duration unavailable)");
    const socket = connect(process.env.DISCORD_CLIENT_ID || "123456789012345678");
    try {
        const [raw] = await once(socket, "message", { signal: AbortSignal.timeout(10000) });
        if (JSON.parse(raw.toString()).op !== "ready") throw new Error("No ready event");
        console.log(nodeName(), "WebSocket ready");
    } finally { socket.close(); }
}

if (import.meta.main) {
    try {
        const stop = await startAudioNode();
        try { await checkAudioNode(); } finally { await stop(); }
    } catch (error) {
        console.error(error instanceof Error ? error.message : "Audio check failed");
        process.exitCode = 1;
    }
}

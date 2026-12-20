import type { Server } from "node:http";
import { timingSafeEqual } from "node:crypto";
import WebSocket, { WebSocketServer } from "ws";
import { ClientMessageSchema } from "@karaoke/shared";
import { consumeTicket } from "../websocket/tickets.js";

export function checkConfig(key = process.env.KARAOKE_RELAY_KEY, owner = process.env.DEV_USER_ID) {
    if (!key || !/^[a-f0-9]{64}$/.test(key)) throw new Error("Set KARAOKE_RELAY_KEY to 64 lowercase hex characters");
    if (!owner || !/^\d{17,20}$/.test(owner)) throw new Error("Set DEV_USER_ID to your Discord user ID");
    return { key, owner };
}

// One developer, one Activity tab, one authenticated outbound bot connection.
// No public music API or inbound port on the developer's computer.
export function setupRelay(server: Server, {key, owner} = checkConfig()) {
    let bot: WebSocket | undefined;
    let active: WebSocket | undefined;
    const wss = new WebSocketServer({server, path:"/ws", maxPayload:256*1024, perMessageDeflate:false});
    wss.on("connection", (ws, req) => {
        ws.on("error", () => ws.terminate());
        let alive = true;
        ws.on("pong", () => { alive = true; });
        const heartbeat = setInterval(() => {
            if (!alive) return ws.terminate();
            alive = false;
            if (ws.readyState === WebSocket.OPEN) ws.ping();
        }, 20000);
        ws.once("close", () => clearInterval(heartbeat));

        const supplied = req.headers["x-karaoke-worker"];
        if (supplied !== undefined) {
            if (typeof supplied !== "string" || !/^[a-f0-9]{64}$/.test(supplied)
                || !timingSafeEqual(Buffer.from(key),Buffer.from(supplied))) {
                return ws.close(1008, "Invalid worker key");
            }
            if (bot) return ws.close(1013, "Worker already connected");
            bot = ws;
            console.log("Local bot connected");
            ws.send(JSON.stringify({type:"WORKER_READY", owner}));
            ws.on("message", (data, binary) => {
                if (ws === bot && !binary && active?.readyState === WebSocket.OPEN) {
                    if (active.bufferedAmount > 512*1024) return active.terminate();
                    active.send(data, {binary:false});
                }
            });
            ws.once("close", () => {
                if (bot !== ws) return;
                bot = undefined;
                const peer = active;
                active = undefined;
                peer?.close(1011, "Local bot disconnected");
                console.log("Local bot disconnected");
            });
            return;
        }

        const timeout = setTimeout(() => ws.close(1008,"Login timeout"),12000);
        ws.once("close", () => {
            clearTimeout(timeout);
            if (active !== ws) return;
            active = undefined;
            const peer = bot;
            bot = undefined;
            peer?.close(1000,"Activity closed");
        });
        ws.on("message", (raw, binary) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const text = raw.toString();
            if (binary || Buffer.byteLength(text) > 16384) return ws.close(1009);
            if (active === ws) {
                if (!bot || bot.readyState !== WebSocket.OPEN || bot.bufferedAmount > 65536) return ws.close(1013);
                bot.send(text);
                return;
            }
            try {
                const login = ClientMessageSchema.parse(JSON.parse(text));
                const identity = login.type === "AUTH" ? consumeTicket(login.ticket) : undefined;
                if (!identity?.instanceId || identity.userId !== owner) return ws.close(1008,"Private test");
                if (active || !bot || bot.readyState !== WebSocket.OPEN) return ws.close(1013,"Local bot busy or offline");
                clearTimeout(timeout);
                active = ws;
                bot.send(JSON.stringify({type:"OPEN_ACTIVITY",identity}));
            } catch { ws.close(1008,"Invalid login"); }
        });
    });
    return wss;
}

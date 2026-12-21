import type { Server } from "node:http";
import { randomUUID, timingSafeEqual } from "node:crypto";
import WebSocket, { WebSocketServer } from "ws";
import { ClientMessageSchema, ServerMessageSchema, type ServerMessage } from "@karaoke/shared";
import { consumeTicket, getActivity, type Identity } from "../websocket/tickets.js";

export function checkConfig(key = process.env.KARAOKE_RELAY_KEY, owner = process.env.DEV_USER_ID) {
    if (!key || !/^[a-f0-9]{64}$/.test(key)) throw new Error("Set KARAOKE_RELAY_KEY to 64 lowercase hex characters");
    if (!owner || !/^\d{17,20}$/.test(owner)) throw new Error("Set DEV_USER_ID to your Discord user ID");
    return { key, owner };
}

// One controller and verified viewers in the same Discord Activity instance.
// No public music API or inbound port on the developer's computer.
export function setupRelay(server: Server, {key, owner} = checkConfig()) {
    let bot: WebSocket | undefined;
    let active: WebSocket | undefined;
    let host: Identity | undefined;
    let ready = false;
    const viewers = new Map<WebSocket, Identity>();
    let voice: ServerMessage = {type:"VOICE_STATE", status:"idle"};
    let music: ServerMessage | undefined;

    function send(peer: WebSocket, message: ServerMessage) {
        if (peer.readyState !== WebSocket.OPEN) return;
        if (peer.bufferedAmount > 512*1024) return peer.terminate();
        peer.send(JSON.stringify(message));
    }
    function broadcast(message: ServerMessage) {
        if (active) send(active,message);
        for (const peer of viewers.keys()) send(peer,message);
    }
    function room() {
        if (!ready || !host?.instanceId) return;
        const members = [...new Set([owner,...Array.from(viewers.values(), v => v.userId)])];
        broadcast({type:"ROOM_STATE", roomId:"discord:"+host.instanceId, members});
        broadcast({type:"ONLINE_COUNT", count:members.length});
    }
    function reset() {
        ready = false;
        host = undefined;
        voice = {type:"VOICE_STATE", status:"idle"};
        music = undefined;
        for (const peer of viewers.keys()) peer.close(1000,"Host left");
        viewers.clear();
    }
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
                    let message: ServerMessage;
                    try { message = ServerMessageSchema.parse(JSON.parse(data.toString())); }
                    catch { return ws.close(1008,"Invalid worker response"); }
                    switch (message.type) {
                        case "CONNECTED":
                            ready = true;
                            send(active,message);
                            room();
                            break;
                        case "ROOM_STATE":
                        case "ONLINE_COUNT":
                            break; // Render knows the viewers, the worker only sees the host.
                        case "VOICE_STATE":
                            voice = message;
                            if (message.status !== "ready") music = undefined;
                            broadcast(message);
                            break;
                        case "MUSIC_STATE":
                            music = message;
                            broadcast(message);
                            break;
                        default:
                            send(active,message);
                    }
                }
            });
            ws.once("close", () => {
                if (bot !== ws) return;
                bot = undefined;
                const peer = active;
                active = undefined;
                reset();
                peer?.close(1011, "Local bot disconnected");
                console.log("Local bot disconnected");
            });
            return;
        }

        let checking = false;
        let lastChat = 0;
        const timeout = setTimeout(() => ws.close(1008,"Login timeout"),12000);
        ws.once("close", () => {
            clearTimeout(timeout);
            if (viewers.delete(ws)) { room(); return; }
            if (active !== ws) return;
            reset();
            active = undefined;
            const peer = bot;
            bot = undefined;
            peer?.close(1000,"Activity closed");
        });
        ws.on("message", async (raw, binary) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const text = raw.toString();
            if (binary || Buffer.byteLength(text) > 16384) return ws.close(1009);
            const sender = active === ws ? host : viewers.get(ws);
            if (sender) {
                let cmd;
                try { cmd = ClientMessageSchema.parse(JSON.parse(text)); }
                catch { return ws.close(1008,"Invalid command"); }
                if (cmd.type === "CHAT" && ready) {
                    if (Date.now() - lastChat < 300) return;
                    lastChat = Date.now();
                    broadcast({type:"MESSAGE", username:sender.username, senderId:sender.userId, message:cmd.message});
                    return;
                }
                if (active !== ws) return send(ws,{type:"ERROR",message:"Host controls playback"});
                if (!bot || bot.readyState !== WebSocket.OPEN || bot.bufferedAmount > 65536) return ws.close(1013);
                bot.send(text);
                return;
            }
            try {
                if (checking) return;
                checking = true;
                const login = ClientMessageSchema.parse(JSON.parse(text));
                const identity = login.type === "AUTH" ? consumeTicket(login.ticket) : undefined;
                if (!identity?.instanceId) return ws.close(1008,"Invalid ticket");
                if (identity.userId !== owner) {
                    const session = active;
                    if (!ready || !session || host?.instanceId !== identity.instanceId ||
                        !await getActivity(identity) || session !== active || !ready ||
                        session.readyState !== WebSocket.OPEN || ws.readyState !== WebSocket.OPEN) {
                        return ws.close(1008,"Join the host Activity");
                    }
                    clearTimeout(timeout);
                    viewers.set(ws,identity);
                    send(ws,{type:"CONNECTED",clientId:randomUUID(),viewer:true});
                    room();
                    send(ws,voice);
                    if (music) send(ws,music);
                    return;
                }
                if (active || !bot || bot.readyState !== WebSocket.OPEN) return ws.close(1013,"Local bot busy or offline");
                clearTimeout(timeout);
                active = ws;
                host = identity;
                bot.send(JSON.stringify({type:"OPEN_ACTIVITY",identity}));
            } catch { ws.close(1008,"Invalid login"); }
        });
    });
    return wss;
}

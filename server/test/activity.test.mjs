// Run from the repository root after npm run build.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import express from "express";
import WebSocket from "ws";
import { ServerMessageSchema } from "@karaoke/shared";
import { setupWebSocketServer } from "../dist/websocket/websocketServer.js";
import { authRoutes } from "../dist/routes/authRoutes.js";

test("Activity identity, room isolation and local guests", { timeout: 8000 }, async t => {
    Object.assign(process.env, {
        DISCORD_CLIENT_ID: "100", DISCORD_CLIENT_SECRET: "mock",
        DISCORD_BOT_TOKEN: "mock", NODE_ENV: "production"
    });
    const http = globalThis.fetch;
    t.mock.method(globalThis, "fetch", async (url, opts) => {
        if (url.endsWith("/token")) return Response.json({ access_token: opts.body.get("code") });
        if (url.endsWith("/users/@me")) {
            const id = opts.headers.Authorization.slice(7);
            return Response.json({ id, username: "user-" + id });
        }
        assert.equal(opts.headers.Authorization, "Bot mock");
        const instance_id = url.split("/").pop();
        return Response.json({ instance_id, application_id: "100", users: instance_id === "a" ? ["1","2"] : ["3"] });
    });
    const app = express();
    app.use(express.json(), authRoutes);
    const server = createServer(app);
    const wss = setupWebSocketServer(server);
    t.after(() => {
        for (const ws of wss.clients) ws.terminate();
        wss.close();
        server.close();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const host = "127.0.0.1:" + server.address().port;
    async function login(code, instanceId = "a") {
        const response = await http("http://" + host + "/discord", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code, instanceId })
        });
        assert.equal(response.status, 200);
        return { type: "AUTH", ticket: (await response.json()).ticket };
    }
    async function connect(command, denied = false) {
        const ws = new WebSocket("ws://" + host + "/ws");
        const events = [];
        ws.on("message", raw => events.push(ServerMessageSchema.parse(JSON.parse(raw.toString()))));
        await once(ws, "open");
        const send = data => ws.send(JSON.stringify(data));
        send(command);
        if (denied) {
            assert.equal((await once(ws, "close"))[0], 1008);
            return;
        }
        async function wait(type, predicate = () => true) {
            for (;;) {
                const i = events.findIndex(e => e.type === type && predicate(e));
                if (i !== -1) return events.splice(i, 1)[0];
                await once(ws, "message");
            }
        }
        await wait("CONNECTED");
        return { ws, events, send, wait };
    }
    await connect({ type: "GUEST" }, true);
    await connect({ type: "CHAT", message: "early" }, true);
    await connect(await login("3"), true);
    const first = await login("1");
    const a = await connect(first);
    await connect(first, true);
    const b = await connect(await login("1"));
    assert.equal((await b.wait("ONLINE_COUNT")).count, 1);
    assert.deepEqual((await b.wait("ROOM_STATE")).members, ["1"]);
    a.ws.close();
    await once(a.ws, "close");
    assert.equal((await b.wait("ONLINE_COUNT")).count, 1);
    const c = await connect(await login("2"));
    assert.deepEqual((await c.wait("ROOM_STATE")).members, ["1","2"]);
    const d = await connect(await login("3","b"));
    assert.equal((await d.wait("ONLINE_COUNT")).count, 3);
    b.send({ type: "JOIN_ROOM", roomId: "b" });
    await b.wait("ERROR");
    b.send({ type: "CHAT", message: "hello", username: "fake" });
    assert.equal((await c.wait("MESSAGE")).username, "user-1");
    d.send({ type: "CHAT", message: "other" });
    assert.equal((await d.wait("MESSAGE")).message, "other");
    process.env.NODE_ENV = "development";
    const guest = await connect({ type: "GUEST" });
    guest.send({ type: "JOIN_ROOM", roomId: "discord:a" });
    assert.deepEqual((await guest.wait("ROOM_STATE")).members.length, 1);
});

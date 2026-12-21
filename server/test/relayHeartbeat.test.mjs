import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket, { WebSocketServer } from "ws";
import { monitorRelay } from "../dist/dev/relayHeartbeat.js";

async function pair(t,autoPong) {
    const server = new WebSocketServer({host:"127.0.0.1",port:0,autoPong});
    await once(server,"listening");
    const connected = once(server,"connection");
    const ws = new WebSocket("ws://127.0.0.1:"+server.address().port);
    t.after(() => { ws.terminate(); server.close(); });
    const [remote] = await connected;
    await once(ws,"open");
    return {ws,remote};
}

test("worker stays online when server only answers pings", {timeout:3000}, async t => {
    const {ws} = await pair(t,true);
    const report = monitorRelay(ws,25,300);
    await wait(550);
    assert.equal(ws.readyState,WebSocket.OPEN);
    assert.match(report(),/last=pong/);
});
test("traffic counts as liveness and silence eventually closes a dead peer", {timeout:3000}, async t => {
    const {ws,remote} = await pair(t,false);
    const report = monitorRelay(ws,25,300);
    const timer = setInterval(()=>remote.send("test"),35);
    t.after(()=>clearInterval(timer));
    await wait(550);
    clearInterval(timer);
    assert.equal(ws.readyState,WebSocket.OPEN);
    assert.match(report(),/last=message/);
    const [code] = await once(ws,"close");
    assert.equal(code,1006);
});

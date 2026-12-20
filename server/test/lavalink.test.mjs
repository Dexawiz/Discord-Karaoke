import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../dist/music/catalog.js";
import { LavalinkPlayer } from "../dist/lavalink/LavalinkPlayer.js";
import { ServerMessageSchema } from "@karaoke/shared";

test("Lavalink ignores old end events and preserves the queue after Stop", async () => {
    await catalog.scan();
    const [demo] = await catalog.search("Night Tram");
    const calls = [];
    const p = new LavalinkPlayer(async body => calls.push(body),
        state => ServerMessageSchema.parse(state), async name => ({encoded:name}));
    const add = () => p.updateQueue({type:"QUEUE_ADD",songId:demo.id},"User");
    await Promise.all([add(), add(), add()]);
    assert.equal(p.snapshot().queue.length, 2);
    const first = calls[0].track.userData.key;
    await p.event("TrackStartEvent",first);
    await p.event("playerUpdate",undefined,undefined,1234);
    assert.equal(p.snapshot().positionMs,1234);
    await p.command("PAUSE");
    assert.equal(calls.at(-1).paused,true);
    await p.command("RESUME");
    await p.updateQueue({type:"QUEUE_SKIP"},"User");
    const second = calls.at(-1).track.userData.key;
    await p.event("TrackEndEvent",first,"finished");
    assert.equal(p.snapshot().queue.length,1);
    await p.event("TrackEndEvent",second,"finished");
    assert.equal(p.snapshot().queue.length,0);
    await add();
    await p.command("STOP");
    assert.equal(p.snapshot().status,"idle");
    assert.equal(p.snapshot().queue.length,1);
    await p.command("PLAY");
    assert.equal(p.snapshot().queue.length,0);
    p.destroy();
});

import { createServer } from "node:http";
import { once } from "node:events";
import { WebSocketServer } from "ws";
import { LavalinkVoice } from "../dist/lavalink/LavalinkVoice.js";

test("voice adapter joins once, passes both Discord updates and leaves", {timeout:5000}, async t => {
    const guildId = "111", channelId = "222";
    let ws, voice;
    const http = createServer(async (req,res) => {
        let data = "";
        for await (const chunk of req) data += chunk;
        voice = JSON.parse(data).voice;
        res.end("{}");
        ws.send(JSON.stringify({op:"playerUpdate",guildId,state:{connected:true,position:0}}));
    });
    const wss = new WebSocketServer({server:http});
    wss.on("connection", socket => {
        ws = socket;
        socket.send(JSON.stringify({op:"ready",sessionId:"test"}));
    });
    http.listen(0,"127.0.0.1");
    await once(http,"listening");
    const previous = {...process.env};
    process.env.LAVALINK_URL = "http://127.0.0.1:" + http.address().port;
    process.env.LAVALINK_PASSWORD = "mock";
    const channels = [];
    const guild = {id:guildId,voiceAdapterCreator(callbacks) {
        return {destroy(){},sendPayload({d}) {
            channels.push(d.channel_id);
            if (d.channel_id) {
                callbacks.onVoiceServerUpdate({token:"t",endpoint:"host"});
                callbacks.onVoiceStateUpdate({user_id:"333",session_id:"s",channel_id:channelId});
            }
            return true;
        }};
    }};
    const link = new LavalinkVoice(guild,channelId,()=>link.destroy(),()=>{});
    t.after(() => {
        link.destroy();
        wss.close();
        http.close();
        for (const key of ["LAVALINK_URL","LAVALINK_PASSWORD"]) {
            if (previous[key] === undefined) delete process.env[key];
            else process.env[key] = previous[key];
        }
    });
    await link.join("333");
    assert.ok(link.ready);
    assert.deepEqual(voice,{token:"t",endpoint:"host",channelId,sessionId:"s"});
    link.destroy();
    assert.deepEqual(channels,[channelId,null]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import WebSocket from "ws";
import { setupRelay, checkConfig } from "../dist/dev/relay.js";
import { connectActivity } from "../dist/websocket/websocketServer.js";
import { issueTicket } from "../dist/websocket/tickets.js";
import { catalog } from "../dist/music/catalog.js";
import { ServerMessageSchema } from "@karaoke/shared";

test("local bot mode requires an owner and a private key", () => {
    assert.throws(() => checkConfig("abc","1".repeat(18)));
    assert.throws(() => checkConfig("a".repeat(64),""));
});

test("relay authenticates both peers, then search and play use the worker catalog", {timeout:8000}, async t => {
    const owner = "1".repeat(18), key = "a".repeat(64);
    const http = createServer();
    const relay = setupRelay(http,{key,owner});
    http.listen(0,"127.0.0.1");
    await once(http,"listening");
    const url = "ws://127.0.0.1:"+http.address().port+"/ws";
    const peers = [];
    function open(headers={}) {
        const ws = new WebSocket(url,{headers});
        peers.push(ws);
        return ws;
    }
    t.after(() => {
        for (const ws of peers) ws.terminate();
        relay.close();
        http.close();
    });
    const invalid = open({"X-Karaoke-Worker":"b".repeat(64)});
    assert.equal((await once(invalid,"close"))[0],1008);
    const worker = open({"X-Karaoke-Worker":key});
    assert.equal(JSON.parse((await once(worker,"message"))[0]).owner,owner);
    const identity = {userId:owner,username:"Tester",instanceId:"room"};
    const login = (ws, userId) => ws.send(JSON.stringify({type:"AUTH",ticket:issueTicket({...identity,userId})}));
    const other = open();
    await once(other,"open");
    login(other,"2".repeat(18));
    assert.equal((await once(other,"close"))[0],1008);

    process.env.DISCORD_CLIENT_ID = "app";
    process.env.DISCORD_BOT_TOKEN = "test";
    t.mock.method(globalThis,"fetch",async () => Response.json({
        application_id:"app",instance_id:"room",users:[owner],location:{guild_id:"guild",channel_id:"channel"}
    }));
    await catalog.scan();
    let joined = false;
    const calls = [];
    const voice = {
        status:()=>joined?"ready":"idle",musicState:()=>undefined,
        command:async (target,command) => {
            assert.equal(target.channelId,"channel");
            joined = command === "VOICE_JOIN";
        },
        controlMusic:async (target,action,id) => {
            calls.push([target.userId,action,id]);
            voice.onMusic("room",{type:"MUSIC_STATE",title:"Night Tram",positionMs:100,durationMs:32000,status:"playing"});
        },
        release:id => calls.push(["release",id])
    };
    connectActivity(worker,voice,owner);
    const tab = open();
    const send = data => tab.send(JSON.stringify(data));
    const receive = type => new Promise(resolve => {
        function read(raw) {
            const data = ServerMessageSchema.parse(JSON.parse(raw.toString()));
            if (data.type === type) { tab.off("message",read); resolve(data); }
        }
        tab.on("message",read);
    });
    await once(tab,"open");
    const idle = receive("VOICE_STATE");
    login(tab,owner);
    assert.ok((await receive("CONNECTED")).localBot);
    assert.equal((await idle).status,"idle");
    send({type:"LOCAL_SEARCH",requestId:1,query:"local:Night"});
    const result = await receive("LOCAL_RESULTS");
    assert.equal(result.songs[0].title,"Night Tram");
    send({type:"VOICE_JOIN"});
    assert.equal((await receive("VOICE_STATE")).status,"ready");
    send({type:"PLAY_SONG",songId:result.songs[0].id});
    assert.equal((await receive("MUSIC_STATE")).status,"playing");
    assert.deepEqual(calls[0],[owner,"PLAY",result.songs[0].id]);
    tab.close();
    await once(worker,"close");
    assert.deepEqual(calls.at(-1),["release","room"]);
});

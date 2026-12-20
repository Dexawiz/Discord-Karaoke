import test from "node:test";
import assert from "node:assert/strict";
import { Collection } from "discord.js";
import { playDemo } from "../dist/dev/playDemo.js";

function fixture() {
    const guild = {
        id:"guild", name:"Test", members:{me:{voice:{channelId:null}}},
        channels:{cache:new Map([["channel",{name:"Music"}]])},
        voiceStates:{cache:new Map([["user",{channelId:"channel"}]])}
    };
    const client = {guilds:{cache:new Collection([[guild.id,guild]])}};
    const controller = new AbortController();
    const calls = [];
    const voice = {
        command(target, action) {
            assert.equal(target.channelId,"channel");
            calls.push(action);
        },
        controlMusic(target, action) {
            calls.push(action);
            for (const status of ["playing","idle"]) {
                this.onMusic(target.instanceId,{status,title:"Night Tram",positionMs:0});
            }
        },
        release() { calls.push("release"); }
    };
    const run = () => playDemo(client,voice,"user",undefined,controller.signal);
    return {guild,client,calls,voice,controller,run};
}

test("dev demo plays once and leaves voice", async () => {
    const {calls,run} = fixture();
    await run();
    assert.deepEqual(calls,["VOICE_JOIN","PLAY","release"]);
});

test("dev demo refuses occupied, missing or ambiguous channels", async () => {
    const {guild,client,calls,run} = fixture();
    guild.members.me.voice.channelId = "busy";
    await assert.rejects(run(), /already/);
    guild.members.me.voice.channelId = null;
    client.guilds.cache.set("another",{...guild,id:"another"});
    await assert.rejects(run(), /Multiple/);
    client.guilds.cache.clear();
    await assert.rejects(run(), /Join a voice/);
    assert.deepEqual(calls,[]);
});

test("dev demo releases on playback error", async () => {
    const {voice,calls,run} = fixture();
    voice.controlMusic = () => { throw new Error("failed"); };
    await assert.rejects(run(), /failed/);
    assert.deepEqual(calls,["VOICE_JOIN","release"]);
});

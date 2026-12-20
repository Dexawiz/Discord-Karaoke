import test from "node:test";
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";
import {ServerMessageSchema} from "@karaoke/shared";
import {loadLyrics, lineAt, parseLrc, parseRemote} from "../dist/music/lyrics.js";
import {LavalinkPlayer} from "../dist/lavalink/LavalinkPlayer.js";

test("LRC timestamps, repeats, offset, blank breaks and exact boundaries", () => {
    const lines = parseLrc("[offset:+100]\r\n[00:04.25][00:01.5]Hi\n[00:02.103]\n[00:66]ignore");
    assert.deepEqual(lines, [{at:1400,text:"Hi"},{at:2003,text:""},{at:4150,text:"Hi"}]);
    assert.deepEqual([0,1399,1400,3000,4150].map(t=>lineAt(lines,t)), [-1,-1,0,1,2]);
});

test("RezaletLink timed lines use milliseconds and plain text is not guessed", () => {
    assert.deepEqual(parseRemote(null), []);
    assert.deepEqual(parseRemote({text:"plain"}), []);
    assert.deepEqual(parseRemote({lines:[null,{timestamp:3210,line:" One "},{timestamp:50,line:"Intro"}]}),
        [{at:50,text:"Intro"},{at:3210,text:"One"}]);
});

function setup(t, lookup) {
    const calls = [], frames = [];
    const p = new LavalinkPlayer(async body => calls.push(body),
        state => frames.push(ServerMessageSchema.parse(state)), async () => ({encoded:"demo"}), lookup);
    t.after(() => p.destroy());
    return {p,frames,async start(){
        await p.command("PLAY");
        await p.event("TrackStartEvent",calls.at(-1).track.userData.key);
    }};
}

test("Night Tram has real local cues and stop clears the frame", async t => {
    const lines = await loadLyrics("demo","demo.ogg");
    assert.equal(lines.length,8);
    const {p,start} = setup(t,async () => lines);
    await start();
    await p.event("playerUpdate",undefined,undefined,8100);
    assert.equal(p.snapshot().lyrics.current,lines[2].text);
    assert.equal(p.snapshot().lyrics.next,lines[3].text);
    await p.command("STOP");
    assert.equal(p.snapshot().lyrics,undefined);
});

test("pause freezes cues and resume sends the next line without a node update", async t => {
    const {p,start,frames} = setup(t,async () => [{at:0,text:"A"},{at:80,text:"B"}]);
    await start();
    await p.command("PAUSE");
    await wait(120);
    assert.equal(p.snapshot().lyrics.current,"A");
    await p.command("RESUME");
    await wait(135);
    assert.equal(frames.at(-1).lyrics.current,"B");
});

test("late lookup from a replaced track cannot overwrite the new one", async t => {
    const first = Promise.withResolvers();
    let count = 0;
    const {p,start} = setup(t,async () => ++count === 1 ? first.promise : [{at:0,text:"B"}]);
    await start();
    await p.command("STOP");
    await start();
    first.resolve([{at:0,text:"A"}]);
    await wait(5);
    assert.equal(p.snapshot().lyrics.current,"B");
});

test("failed lookup leaves playback running", async t => {
    const {p,start} = setup(t,async () => { throw new Error("offline"); });
    await start();
    assert.equal(p.snapshot().status,"playing");
    assert.equal(p.snapshot().lyrics.status,"error");
});

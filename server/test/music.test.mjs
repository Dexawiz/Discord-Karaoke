import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { MusicPlayer } from "../dist/music/MusicPlayer.js";
import { ClientMessageSchema, ServerMessageSchema } from "@karaoke/shared";

function harness(t, provider) {
    const packets = [];
    const statuses = [];
    const connection = {
        state: {status:"ready"},
        subscribe(player) { return player.subscribe(this); },
        prepareAudioPacket(packet) { packets.push(packet); },
        dispatchAudio() {}, setSpeaking() {}, onSubscriptionRemoved() {}
    };
    const player = new MusicPlayer(connection, state => {
        statuses.push(ServerMessageSchema.parse(state).status);
    }, provider);
    t.after(() => player.destroy());
    return {player,packets,statuses};
}

test("real Opus demo plays, pauses, resumes, stops and restarts independently", {timeout: 6000}, async t => {
    const {player, packets, statuses} = harness(t);
    const other = harness(t);
    assert.equal(ClientMessageSchema.safeParse({type:"MUSIC",action:"PLAY",url:"x"}).success,false);
    player.command("PLAY");
    while (packets.length < 5) await sleep(20);
    assert.ok(packets.some(packet => packet.length > 10));
    assert.equal(other.player.snapshot().status, "idle");
    player.command("PAUSE");
    const pausedAt = player.snapshot().positionMs;
    await sleep(160);
    assert.equal(player.snapshot().positionMs, pausedAt);
    player.command("RESUME");
    while (player.snapshot().positionMs === pausedAt) await sleep(20);
    player.command("STOP");
    assert.equal(player.snapshot().positionMs, 0);
    assert.equal(player.snapshot().status, "idle");
    player.command("PLAY");
    while (player.snapshot().positionMs < 20) await sleep(20);
    assert.ok(statuses.includes("paused"));
});

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { LocalMusicProvider } from "../dist/music/LocalMusicProvider.js";

test("MP3 selection, replay and stop during file open", {timeout: 10000}, async t => {
    const dir = await mkdtemp(join(tmpdir(), "karaoke-"));
    t.after(() => rm(dir, {recursive:true, force:true}));
    let ffmpeg = "ffmpeg";
    try { ffmpeg = createRequire(import.meta.url)("ffmpeg-static") || ffmpeg; }
    catch { /* use PATH */ }
    execFileSync(ffmpeg, ["-loglevel","error","-f","lavfi","-i","sine=frequency=440:duration=3",
        "-metadata","artist=Test band", join(dir,"Sample.mp3")]);

    const provider = new LocalMusicProvider(dir);
    await provider.scan();
    const [song] = await provider.search("sample");
    const {player, packets} = harness(t, provider);
    const command = {type:"PLAY_SONG", songId:song.id};
    assert.ok(ClientMessageSchema.safeParse(command).success);
    assert.ok(!ClientMessageSchema.safeParse({...command, songId:"../file"}).success);
    await player.command("PLAY", song.id);
    while (packets.length < 5) await sleep(20);
    assert.ok(packets.some(packet => packet.length > 10));
    assert.equal(player.snapshot().artist, "Test band");
    assert.equal(player.snapshot().title, "Sample");
    assert.equal(player.snapshot().durationMs, song.durationMs);
    await assert.rejects(player.command("PLAY", "0".repeat(64)), /Song not found/);
    assert.equal(player.snapshot().status, "playing");
    player.command("STOP");
    await player.command("PLAY");
    while (player.snapshot().positionMs < 20) await sleep(20);
    assert.equal(player.snapshot().songId, song.id);
    player.command("STOP");

    const open = provider.getAudioSource.bind(provider);
    let stream;
    provider.getAudioSource = async id => {
        const source = await open(id);
        stream = source.stream;
        player.command("STOP");
        return source;
    };
    await player.command("PLAY", song.id);
    assert.equal(stream.destroyed, true);
    assert.equal(player.snapshot().status, "idle");
});

test("queue keeps duplicates distinct, skips and preserves entries on stop", async t => {
    const provider = new LocalMusicProvider();
    await provider.scan();
    const [song] = await provider.search("Night Tram");
    const {player} = harness(t, provider);
    const add = {type:"QUEUE_ADD", songId:song.id};
    assert.ok(!ClientMessageSchema.safeParse({...add, addedBy:"spoof"}).success);
    await player.updateQueue(add, "Alice");
    assert.equal(player.snapshot().songId, song.id);
    await player.updateQueue(add, "Bob");
    await player.updateQueue(add, "Eve");
    const [first, second] = player.snapshot().queue;
    assert.notEqual(first.entryId, second.entryId);
    await player.updateQueue({type:"QUEUE_REMOVE", entryId:second.entryId}, "Eve");
    assert.equal(player.snapshot().queue[0].addedBy, "Bob");
    player.command("STOP");
    assert.equal(player.snapshot().status, "idle");
    assert.equal(player.snapshot().queue.length, 1);
    await player.command("PLAY");
    await player.updateQueue(add, "Bob");
    await player.updateQueue({type:"QUEUE_SKIP"}, "Alice");
    assert.equal(player.snapshot().queue.length, 0);
});

test("natural end starts the next queued song", {timeout: 6000}, async t => {
    const dir = await mkdtemp(join(tmpdir(), "queue-"));
    t.after(() => rm(dir, {recursive:true, force:true}));
    let ffmpeg = "ffmpeg";
    try { ffmpeg = createRequire(import.meta.url)("ffmpeg-static") || ffmpeg; }
    catch { /* use PATH */ }
    for (const name of ["First","Second"]) {
        execFileSync(ffmpeg, ["-loglevel","error","-f","lavfi","-i","sine=duration=0.5", join(dir,name+".wav")]);
    }
    const provider = new LocalMusicProvider(dir);
    await provider.scan();
    const {player} = harness(t, provider);
    for (const song of await provider.search("")) {
        await player.updateQueue({type:"QUEUE_ADD",songId:song.id}, "Bob");
    }
    assert.equal(player.snapshot().queue.length, 1);
    while (player.snapshot().title !== "Second" || player.snapshot().status !== "playing") await sleep(20);
    assert.equal(player.snapshot().queue.length, 0);
});

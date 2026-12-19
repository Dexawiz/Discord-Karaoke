import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { MusicPlayer } from "../dist/music/MusicPlayer.js";
import { ClientMessageSchema, ServerMessageSchema } from "@karaoke/shared";

function harness(t) {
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
    });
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

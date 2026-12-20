import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { VoiceManager } from "../dist/bot/VoiceManager.js";
import { ClientMessageSchema } from "@karaoke/shared";

test("voice session is tied to one instance, channel and guild", async () => {
    const target = { guildId: "g", channelId: "a", instanceId: "one", userId: "u" };
    const guild = {
        channels: { cache: new Map(["a","b"].map(id =>
            [id, { type: 2, permissionsFor: () => ({ has: () => true }) }])) },
        members: { me: { voice: { channelId: null } } },
        voiceStates: { cache: new Map([["u",{channelId:"a"}],["v",{channelId:"b"}]]) }
    };
    const client = { isReady: () => true, user: { id: "bot" },
        guilds: { cache: new Map([["g",guild]]) } };
    let joins = 0;
    const connection = Object.assign(new EventEmitter(), {
        state: {status:"connecting"}, joinConfig: {channelId:"a"},
        destroy() { this.state.status = "destroyed"; }
    });
    const manager = new VoiceManager(client, () => { joins++; return connection; });
    assert.equal(ClientMessageSchema.safeParse({type:"VOICE_JOIN", channelId:"b"}).success,false);
    await assert.rejects(manager.command({...target,userId:"v"},"VOICE_JOIN"), /Join the Activity/);
    const pending = manager.command(target, "VOICE_JOIN");
    await manager.command(target, "VOICE_JOIN");
    assert.equal(joins,1);
    assert.equal(manager.status("one"),"connecting");
    const rival = {...target, userId:"v",channelId:"b",instanceId:"two"};
    await assert.rejects(manager.command(rival,"VOICE_JOIN"),/busy/);
    await assert.rejects(manager.command(rival,"VOICE_LEAVE"),/busy/);
    connection.state.status="ready";
    connection.emit("ready");
    await pending;
    assert.equal(manager.status("one"),"ready");
    manager.release("two");
    assert.equal(manager.status("one"),"ready");
    manager.release("one");
    assert.equal(connection.state.status,"destroyed");
    assert.equal(manager.status("one"),"idle");
});

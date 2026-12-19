import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { createVoiceHandler } from "../dist/websocket/voiceHandler.js";

function fixture(t) {
    const pending = Promise.withResolvers();
    const commands = [];
    const messages = [];
    const client = {
        instanceId: "a", userId: "1", username: "test",
        socket: { readyState: WebSocket.OPEN, send: payload => messages.push(JSON.parse(payload)) }
    };
    const voice = {
        command: async (target, action) => commands.push(action),
        status: () => "ready"
    };
    process.env.DISCORD_CLIENT_ID = "100";
    process.env.DISCORD_BOT_TOKEN = "test";
    t.mock.method(globalThis, "fetch", async () => {
        await pending.promise;
        return Response.json({
            application_id: "100", instance_id: "a", users: ["1"],
            location: { guild_id: "10", channel_id: "20" }
        });
    });
    return { client, commands, messages, voice, pending };
}

test("a pending request blocks a double click only on its own socket", async t => {
    const { client, commands, messages, voice, pending } = fixture(t);
    const first = createVoiceHandler(voice);
    const second = createVoiceHandler(voice);
    const joining = first(client, "VOICE_JOIN");
    await first(client, "VOICE_JOIN");
    assert.equal(messages[0].type, "VOICE_ERROR");
    const leaving = second({ ...client, socket: { ...client.socket } }, "VOICE_LEAVE");
    pending.resolve();
    await Promise.all([joining, leaving]);
    assert.deepEqual(commands.sort(), ["VOICE_JOIN", "VOICE_LEAVE"]);
});

test("closing the socket during the Discord lookup cancels the voice request", async t => {
    const { client, commands, messages, voice, pending } = fixture(t);
    const request = createVoiceHandler(voice)(client, "VOICE_JOIN");
    client.socket.readyState = WebSocket.CLOSED;
    pending.resolve();
    await request;
    assert.deepEqual(commands, []);
    assert.deepEqual(messages, []);
});

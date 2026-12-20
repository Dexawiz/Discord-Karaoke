import test from "node:test";
import assert from "node:assert/strict";
import { MusicService } from "../dist/music/MusicService.js";
import { YouTubeProvider } from "../dist/music/YouTubeProvider.js";
import { nodeConfig, usesAudioNode } from "../dist/lavalink/engine.js";

function enable(t) {
    const settings = { AUDIO_ENGINE: "rezaletlink", YOUTUBE_ENABLED: "true",
        REZALET_PASSWORD: "test", REZALET_URL: "", LAVALINK_URL: "http://127.0.0.1:2333", LAVALINK_PASSWORD: "other" };
    for (const [k,v] of Object.entries(settings)) {
        const old = process.env[k];
        t.after(() => { if (old === undefined) delete process.env[k]; else process.env[k] = old; });
        process.env[k] = v;
    }
}

test("RezaletLink and Lavalink use independent endpoints and credentials", t => {
    enable(t);
    assert.ok(usesAudioNode());
    assert.equal(nodeConfig().origin,"http://127.0.0.1:2334");
    assert.equal(nodeConfig().headers.Authorization,"test");
    process.env.AUDIO_ENGINE="lavalink";
    assert.equal(nodeConfig().origin,"http://127.0.0.1:2333");
    assert.equal(nodeConfig().headers.Authorization,"other");
    process.env.AUDIO_ENGINE="local";
    assert.equal(usesAudioNode(),false);
});

test("plain search merges sources, list and local: stay local", async t => {
    enable(t);
    let count = 0;
    const service = new MusicService([{search:async q=>["local "+q]}],
        {search:async()=>{ count++; return ["external"]; }});
    assert.deepEqual(await service.search(""),["local "]);
    assert.deepEqual(await service.search("local: Night"),["local Night"]);
    assert.equal(count,0);
    assert.deepEqual(await service.search("Night"),["local Night","external"]);
    assert.deepEqual(await service.search("yt: Night"),["external"]);
    process.env.YOUTUBE_ENABLED = "false";
    assert.deepEqual(await service.search("Night"),["local Night"]);
    assert.equal(count,2);
});

test("external failure preserves available local results", async t => {
    enable(t);
    const service = new MusicService([{search:async q=>q==="demo"?["local"]:[]}],
        {search:async()=>{ throw Error("offline"); }});
    assert.deepEqual(await service.search("demo"),["local"]);
    await assert.rejects(service.search("no match"),/offline/);
});

test("supported video links are normalized before reaching the node", async t => {
    enable(t);
    const calls = [];
    const remote = new YouTubeProvider(async path => {
        calls.push(new URL(path,"http://local").searchParams.get("identifier"));
        return {loadType:"empty"};
    });
    const service = new MusicService([],remote);
    const id = "01234_6789A";
    for (const path of ["youtu.be/","www.youtube.com/shorts/","music.youtube.com/watch?v=","www.youtube.com/embed/"]) {
        await service.search("https://"+path+id+(path.includes("?")?"&":"?")+"x="+"z".repeat(120));
    }
    assert.deepEqual(calls,Array(4).fill("https://www.youtube.com/watch?v="+id));
    await assert.rejects(service.search("https://youtube.com.example.org/watch?v="+id));
});

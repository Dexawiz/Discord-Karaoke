import test from "node:test";
import assert from "node:assert/strict";
import { YouTubeProvider } from "../dist/music/YouTubeProvider.js";
import { musicService, youtube } from "../dist/music/catalog.js";
import { LavalinkPlayer } from "../dist/lavalink/LavalinkPlayer.js";
import { ClientMessageSchema } from "@karaoke/shared";

function track(number) {
    return {encoded:"stream"+number,info:{identifier:String(number).padStart(11,"0"),
        sourceName:"youtube", author:"Test", title:"Song "+number, length:120000, isStream:false}};
}

test("search accepts titles and normalizes video links without forwarding arbitrary URLs", async () => {
    const ids = [];
    const source = new YouTubeProvider(async path => {
        ids.push(new URL(path,"http://local/").searchParams.get("identifier"));
        return {loadType:"track",data:track(1)};
    });
    const [song] = await source.search("yt: Тест & Mix");
    assert.ok(ClientMessageSchema.safeParse({type:"PLAY_SONG",songId:song.id}).success);
    assert.equal(song.encoded,undefined);
    assert.equal(song.coverUrl,"/api/covers/00000000001");
    await source.search("https://youtu.be/00000000001?list=foo");
    await assert.rejects(source.search("https://localhost/something"));
    assert.deepEqual(ids,["ytsearch:Тест & Mix","https://www.youtube.com/watch?v=00000000001"]);
});

test("remote queue retains playback data independently from search", async t => {
    const old = {...process.env};
    t.after(()=>{
        for (const key of ["YOUTUBE_ENABLED","AUDIO_ENGINE","LAVALINK_PASSWORD"]) {
            if (old[key] === undefined) delete process.env[key];
            else process.env[key]=old[key];
        }
    });
    process.env.AUDIO_ENGINE="lavalink";
    process.env.YOUTUBE_ENABLED="false";
    await assert.rejects(musicService.search("yt: Test"));
    process.env.YOUTUBE_ENABLED="true";
    process.env.LAVALINK_PASSWORD="test";
    t.mock.method(globalThis,"fetch",async()=>Response.json({loadType:"search",data:[track(1),track(2)]}));
    const [first,second]=await musicService.search("yt: Test");
    const calls=[];
    const p = new LavalinkPlayer(async body=>calls.push(body),()=>{},async()=>{throw Error("unexpected local path")});
    await p.command("PLAY",first.id);
    await p.updateQueue({type:"QUEUE_ADD",songId:second.id},"User");
    assert.equal(calls[0].track.encoded,"stream1");
    assert.equal(p.snapshot().queue[0].title,"Song 2");
    assert.equal(p.snapshot().coverUrl,"/api/covers/00000000001");
    assert.equal(p.snapshot().queue[0].coverUrl,"/api/covers/00000000002");
    t.mock.method(youtube,"get",()=>undefined);
    await p.event("TrackEndEvent",calls[0].track.userData.key,"finished");
    assert.equal(calls[1].track.encoded,"stream2");
    assert.equal(p.snapshot().queue.length,0);
    p.destroy();
});

test("empty responses, provider failures and live streams",async()=>{
    const source = data => new YouTubeProvider(async()=>data).search("yt:test");
    assert.deepEqual(await source({loadType:"empty"}),[]);
    await assert.rejects(source({loadType:"error"}));
    const live=track(1);
    live.info.isStream=true;
    assert.deepEqual(await source({loadType:"search",data:[live]}),[]);
});

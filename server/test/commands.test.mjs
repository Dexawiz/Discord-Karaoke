import test from "node:test";
import assert from "node:assert/strict";
import { MusicService } from "../dist/music/MusicService.js";
import { createCommands } from "../dist/dev/commands.js";

function fixture() {
    const calls = [], output = [];
    const songs = ["Night Tram","Тест"].map((title,i) => ({title,id:String(i),artist:"A",durationMs:32000}));
    const service = new MusicService([{search:async q=>songs.filter(song=>song.title.includes(q))}]);
    const queue = [{entryId:"x",addedBy:"Bob",title:"Night Tram",artist:"A"}];
    const execute = createCommands(service,{
        state:()=>({queue,status:"playing",title:"Night Tram",positionMs:2000,durationMs:32000}),
        send:async (...args)=>calls.push(args), scan:async()=>songs.length
    },line=>output.push(line));
    return {calls, output, execute};
}

test("terminal uses latest search IDs and separate queue IDs", async()=>{
    const {execute,calls,output} = fixture();
    for (const command of ["list","play 2","search Night Tram","queue 1","remove 1","now"]) await execute(command);
    assert.deepEqual(calls, [["PLAY","1"],[{type:"QUEUE_ADD",songId:"0"}],[{type:"QUEUE_REMOVE",entryId:"x"}]]);
    assert.ok(output.some(line=>line.includes("0:02 / 0:32")));
    assert.equal(await execute("leave"),false);
});

test("bad indices, missing matches and rescan cannot start a stale selection",async()=>{
    const {execute,calls} = fixture();
    await execute("list");
    for (const arg of ["0","-1","1.5","3","abc"]) await assert.rejects(execute("play "+arg));
    await execute("search missing");
    await assert.rejects(execute("queue 1"));
    await execute("list");
    await execute("rescan");
    await assert.rejects(execute("play 1"));
    assert.equal(calls.length,0);
});

test("playback commands map to the existing voice protocol",async()=>{
    const {execute,calls} = fixture();
    for (const cmd of ["pause","resume","skip","stop"]) await execute(cmd);
    assert.deepEqual(calls,[["PAUSE"],["RESUME"],[{type:"QUEUE_SKIP"}],["STOP"]]);
});

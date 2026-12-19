import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { createMusicRoutes } from "../dist/routes/musicRoutes.js";
import { LocalMusicProvider } from "../dist/music/LocalMusicProvider.js";

test("search the local catalog through HTTP", async t => {
    const catalog = new LocalMusicProvider();
    await catalog.scan();
    const app = express();
    app.use("/api/music", createMusicRoutes(catalog));
    const server = app.listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const search = params => fetch("http://127.0.0.1:" + server.address().port + "/api/music/search?" + params);
    const songs = await (await search("q=tram+NIGHT")).json();
    assert.ok(songs.some(song => song.title === "Night Tram"));
    assert.ok(songs.every(song => !("path" in song)));
    assert.deepEqual(await (await search("q=unlikely_523425353")).json(), []);
    assert.equal((await search("q=a&q=b")).status, 400);
    assert.equal((await search("q=" + "a".repeat(101))).status, 400);
    assert.ok((await (await search("")).json()).length <= 20);
});

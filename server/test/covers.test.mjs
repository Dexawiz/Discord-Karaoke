import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { covers } from "../dist/routes/covers.js";

test("covers restrict IDs, media, sizes and redirects", async t => {
    const app = express();
    app.use("/api/covers",covers);
    const server = app.listen(0,"127.0.0.1");
    t.after(() => server.close());
    await once(server,"listening");
    const get = globalThis.fetch;
    const load = id => get("http://127.0.0.1:"+server.address().port+"/api/covers/"+id);
    const jpeg = new Uint8Array([255,216,255,1,2,3]);
    const options = {headers:{"content-type":"image/jpeg"}};
    const mock = t.mock.method(globalThis,"fetch",async (url, opts) => {
        assert.equal(opts.redirect,"error");
        assert.equal(url,"https://i.ytimg.com/vi/abcdefgh-_9/hqdefault.jpg");
        return new Response(jpeg,options);
    });
    assert.equal((await load("bad.id")).status,400);
    assert.equal(mock.mock.callCount(),0);
    const result = await load("abcdefgh-_9");
    assert.equal(result.status,200);
    assert.equal(result.headers.get("content-type"),"image/jpeg");
    assert.deepEqual(new Uint8Array(await result.arrayBuffer()),jpeg);
    mock.mock.mockImplementation(async () => new Response("<html>",options));
    assert.equal((await load("abcdefgh-_9")).status,404);
    mock.mock.mockImplementation(async () => new Response(new Uint8Array(600000),options));
    assert.equal((await load("abcdefgh-_9")).status,404);
});

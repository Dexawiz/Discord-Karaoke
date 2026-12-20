import test from "node:test";
import assert from "node:assert/strict";
import { explainException } from "../dist/lavalink/diagnostics.js";

test("Lavalink diagnostics preserve cause but redact URL and headers", () => {
    const message = explainException({message:"Failed",cause:"HTTP 403 https://example.com/audio?sig=private Authorization: Bearer private",extra:"private"});
    assert.match(message,/HTTP 403/);
    assert.doesNotMatch(message,/private|example.com/);
    assert.equal(explainException({message:null,cause:"Timeout"}),"Timeout");
});

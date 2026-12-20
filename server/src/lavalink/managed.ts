import { createHash, randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { isRezalet, musicFolder, nodeConfig } from "./engine.js";

function prepare(dir: string) {
    const win = process.platform === "win32";
    if (process.arch !== "x64" || (!win && process.platform !== "linux"))
        throw new Error("Managed RezaletLink requires Windows/Linux x64. Alternatively set REZALET_URL.");
    const base = "rezaletlink-v1.7.1-x86_64-" + (win ? "pc-windows-msvc" : "unknown-linux-gnu");
    const archive = base + (win ? ".zip" : ".tar.gz");
    const expected = win ? "2ae5e77ed1e482cd03d7f4a1c2c972fbb94d9d0282baed881283d22ff12de9c2"
        : "08f43cf77ea14eff2ef921603cbdf30a989420ae9c363ecafcc356e660f440de";
    const file = join(dir, archive);
    const cache = join(tmpdir(), archive);
    const valid = (path: string) => existsSync(path) && createHash("sha256").update(readFileSync(path)).digest("hex") === expected;
    if (valid(cache)) copyFileSync(cache, file);
    else {
        console.log("Downloading RezaletLink 1.7.1");
        execFileSync(win ? "curl.exe" : "curl", ["--proto","=https","--proto-redir","=https",
            "-fsSL","--max-time","120","https://rezaletlink.com/downloads/v1.7.1/"+archive,"-o",archive],
            {cwd:dir,stdio:"inherit"});
    }
    if (!valid(file)) throw new Error("RezaletLink SHA-256 mismatch");
    if (!existsSync(cache)) {
        try { copyFileSync(file, cache, 1); } catch { /* caching is optional */ }
    }
    execFileSync(win ? "tar.exe" : "tar", ["-xf",archive], {cwd:dir});
    return join(dir,base,win ? "rezaletlink.exe" : "rezaletlink");
}

// No credentials are shared with an external server unless explicitly configured.
export async function startAudioNode(): Promise<() => Promise<void>> {
    if (!isRezalet() || process.env.REZALET_URL) return async () => {};
    const dir = mkdtempSync(join(tmpdir(),"karaoke-node-"));
    const password = randomBytes(24).toString("hex");
    process.env.REZALET_PASSWORD = password;
    const {origin,headers} = nodeConfig();
    let child: ReturnType<typeof spawn> | undefined;
    let closing: Promise<void> | undefined;
    let closed: Promise<void> | undefined;
    // Node cannot await asynchronous work inside the process exit event.
    const emergencyStop = () => {
        try { child?.kill(); } catch {}
        try { rmSync(dir, {recursive:true, force:true}); } catch {}
    };
    process.once("exit", emergencyStop);

    async function shutdown() {
        try {
            if (child?.pid && closed) {
                if (child.exitCode === null && child.signalCode === null) child.kill();
                // Windows may still hold the executable and working directory.
                const done = await Promise.race([
                    closed.then(() => true),
                    wait(5000, false, {ref:false})
                ]);
                if (!done) {
                    child.unref();
                    console.warn("RezaletLink shutdown timed out. Temporary folder retained:", dir);
                    return;
                }
            }
            process.off("exit", emergencyStop);
            await rm(dir, {recursive:true, force:true, maxRetries:8, retryDelay:150});
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code ?? "unknown";
            console.warn("RezaletLink cleanup warning (" + code + "). Temporary folder:", dir);
        }
    }
    const stop = () => closing ??= shutdown();
    try {
        const binary = prepare(dir);
        writeFileSync(join(dir,"node.toml"), [
            'listen = "127.0.0.1:2334"', 'password = "' + password + '"',
            "local_dir = " + JSON.stringify(musicFolder()), "lyrics = true"
        ].join("\n"), {mode:0o600});
        const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
            /^(path|systemroot|windir|temp|tmp|lang|localappdata|appdata|userprofile)$/i.test(key)));
        child = spawn(binary, ["node.toml"], {cwd:dir,env,stdio:["ignore","ignore","inherit"]});
        const processHandle = child;
        closed = new Promise<void>(resolve => processHandle.once("close", () => resolve()));
        await once(child,"spawn");
        child.once("exit", () => {
            if (!closing) console.error("RezaletLink exited. Check port 2334 and restart the bot.");
        });
        for (let i=0; i<60 && child.exitCode === null && !child.signalCode; i++) {
            try {
                const response = await fetch(origin+"/v4/info",{headers,redirect:"error",signal:AbortSignal.timeout(800)});
                if (response.ok && (await response.json()).git?.commit === "rezaletlink") {
                    console.log("RezaletLink 1.7.1 ready on 2334");
                    return stop;
                }
            } catch { /* starting */ }
            await wait(150);
        }
        throw new Error("RezaletLink unavailable. Close the old test script and check port 2334.");
    } catch (error) {
        await stop();
        throw error;
    }
}

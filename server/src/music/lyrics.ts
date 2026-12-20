import { readFile } from "node:fs/promises";
import { parse, join } from "node:path";
import { isRezalet, musicFolder } from "../lavalink/engine.js";
import { request } from "../lavalink/node.js";

export interface Cue { at: number; text: string }

function clean(text: string) {
    return text.replace(/[\x00-\x1f\x7f-\x9f]/g, " ").trim().slice(0, 400);
}

function normalize(lines: Cue[]) {
    const byTime = new Map<number, string>();
    for (const {at, text} of lines) {
        if (Number.isSafeInteger(at) && at >= 0 && at < 86400000) byTime.set(at, clean(text));
    }
    const result = Array.from(byTime, ([at, text]) => ({at, text})).sort((a,b) => a.at - b.at);
    return result.some(x => x.text) ? result : [];
}

export function parseLrc(raw: string): Cue[] {
    const lines: Cue[] = [];
    const offset = Number(raw.match(/\[offset:([+-]?\d+)\]/i)?.[1] ?? 0);
    for (const row of raw.split(/\r?\n/)) {
        const times = [...row.matchAll(/\[(\d{1,4}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
        const last = times.at(-1);
        if (!last) continue;
        const text = row.slice(last.index! + last[0].length);
        for (const [,min,sec,frac = ""] of times) {
            const ms = (+min * 60 + +sec) * 1000 + Number(frac.padEnd(3,"0"));
            lines.push({at: Math.max(0, ms - offset), text});
        }
    }
    return normalize(lines);
}

export function parseRemote(data: unknown): Cue[] {
    if (!data || typeof data !== "object" || !("lines" in data) || !Array.isArray(data.lines)) return [];
    return normalize(data.lines.slice(0, 5000).flatMap(x =>
        typeof x?.line === "string" && Number.isSafeInteger(x.timestamp)
            ? [{at:x.timestamp, text:x.line}] : []));
}

export async function loadLyrics(encoded: string, filename?: string): Promise<Cue[]> {
    if (filename) {
        const file = join(musicFolder(), parse(filename).name + ".lrc");
        try {
            return parseLrc(await readFile(file, "utf8"));
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        }
    }
    if (!isRezalet()) return [];
    return parseRemote(await request("lyrics?" + new URLSearchParams({track:encoded})));
}

export function lineAt(lines: Cue[], ms: number) {
    let lo = 0, hi = lines.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (lines[mid].at <= ms) lo = mid + 1;
        else hi = mid;
    }
    return lo - 1;
}

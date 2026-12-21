import { debugLavalink, explainException } from "../lavalink/diagnostics.js";
import { createHash } from "node:crypto";
import { SongSchema, type Song } from "@karaoke/shared";
import { request } from "../lavalink/node.js";

export interface RemoteTrack { song: Song; encoded: string }

function identifierFor(query: string) {
    const text = query.replace(/^yt:\s*/i, "").trim();
    if (!text || text.length > (/^https?:/i.test(text) ? 1024 : 100)) throw new Error("Use yt: followed by a title or a short video link");
    if (!/^https?:/i.test(text)) return "ytsearch:" + text;

    const url = new URL(text);
    const host = url.hostname;
    const special = /^\/(?:shorts|embed|live)\/([\w-]{11})\/?$/.exec(url.pathname);
    const id = host === "youtu.be" ? url.pathname.slice(1)
        : ["youtube.com", "www.youtube.com", "music.youtube.com", "m.youtube.com"].includes(host)
            ? (url.pathname === "/watch" ? url.searchParams.get("v") : special?.[1]) : null;
    if (!id || !/^[\w-]{11}$/.test(id)) throw new Error("Expected a YouTube video link");
    return "https://www.youtube.com/watch?v=" + id;
}

export class YouTubeProvider {
    private readonly tracks = new Map<string, RemoteTrack>();
    private pending = 0;
    private starts: number[] = [];

    constructor(private readonly fetchTrack = request) {}

    get(id: string) { return this.tracks.get(id); }

    async search(query: string): Promise<Song[]> {
        const identifier = identifierFor(query);
        const now = Date.now();
        this.starts = this.starts.filter(start => start > now - 10000);
        if (this.pending >= 3 || this.starts.length >= 15) throw new Error("Too many searches. Try again shortly.");
        this.starts.push(now);
        this.pending++;
        try {
            const response = await this.fetchTrack("loadtracks?" + new URLSearchParams({identifier}));
            if (response.loadType === "empty") {
                debugLavalink("Search: empty (0 returned by Lavalink)");
                return [];
            }
            if (response.loadType === "error") debugLavalink("Search: " + explainException(response.data));
            const tracks = response.loadType === "search" ? response.data
                : response.loadType === "track" ? [response.data] : null;
            if (!Array.isArray(tracks)) throw new Error("YouTube lookup failed. Check audio server logs.");
            const found = new Map<string, Song>();
            for (const track of tracks.slice(0, 20)) {
                const info = track?.info;
                if (info?.sourceName !== "youtube" || info.isStream || !/^[\w-]{11}$/.test(info.identifier)
                    || typeof track.encoded !== "string" || !track.encoded || track.encoded.length > 32768) continue;
                const id = createHash("sha256").update("youtube:" + info.identifier).digest("hex");
                const result = SongSchema.safeParse({
                    id, title: info.title, artist: info.author || "Unknown artist", durationMs: info.length,
                    album: null, coverUrl: "/api/covers/" + info.identifier, provider: "youtube"
                });
                if (!result.success) continue;
                this.tracks.delete(id);
                this.tracks.set(id, { song: result.data, encoded: track.encoded });
                if (this.tracks.size > 500) this.tracks.delete(this.tracks.keys().next().value!);
                found.set(id, result.data);
            }
            debugLavalink("Search: received=" + tracks.length + ", checked=" + Math.min(tracks.length, 20) + ", accepted=" + found.size);
            return [...found.values()];
        } finally { this.pending--; }
    }
}

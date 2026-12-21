import { loadLyrics, lineAt, type Cue } from "../music/lyrics.js";
import { randomUUID } from "node:crypto";
import type { MusicAction, MusicState, QueueCommand, Song } from "@karaoke/shared";
import type { RemoteTrack } from "../music/YouTubeProvider.js";
import { catalog, youtube } from "../music/catalog.js";
import { MusicQueue } from "../music/MusicQueue.js";
import { load } from "./node.js";

export class LavalinkPlayer {
    private readonly queue = new MusicQueue();
    private song?: Song;
    // Keep queued tracks usable even after the global search cache evicts them.
    private readonly queued = new Map<string, RemoteTrack>();
    private selectedRemote?: RemoteTrack;
    private key?: string;
    private status: MusicState["status"] = "idle";
    private position = 0;
    private closed = false;
    private stopped = false;
    private pending = Promise.resolve();

    constructor(private readonly patch: (body: object) => Promise<unknown>,
        private readonly publish: (state: MusicState) => void,
        private readonly resolveTrack = load,
        private readonly lookup = loadLyrics) {}

    private cues: Cue[] = [];
    private lyricStatus: NonNullable<MusicState["lyrics"]>["status"] = "loading";
    private timer?: NodeJS.Timeout;
    private anchor = 0;

    // Position updates can be seconds apart. Re-anchor after each node update.
    private elapsed() {
        return this.position + (this.status === "playing" ? performance.now() - this.anchor : 0);
    }

    private scheduleLine() {
        clearTimeout(this.timer);
        if (this.closed || this.status !== "playing") return;
        const ms = this.elapsed();
        const next = this.cues[lineAt(this.cues, ms) + 1];
        if (!next) return;
        this.timer = setTimeout(() => {
            if (this.closed || this.status !== "playing") return;
            // Arm first so a timer firing just before a boundary cannot skip a cue.
            this.scheduleLine();
            this.publish({ ...this.snapshot(), positionMs: Math.round(this.elapsed()) });
        }, Math.max(1, Math.ceil(next.at - ms)));
        this.timer.unref();
    }

    private async fetchLyrics(key: string, encoded: string, filename?: string) {
        try {
            const cues = await this.lookup(encoded, filename);
            if (this.closed || this.key !== key) return;
            this.cues = cues;
            this.lyricStatus = cues.length ? "synced" : "missing";
        } catch {
            if (this.closed || this.key !== key) return;
            this.lyricStatus = "error";
        }
        this.scheduleLine();
        this.publish(this.snapshot());
    }

    snapshot(): MusicState {
        const i = lineAt(this.cues, this.elapsed());
        return {
            lyrics: this.key ? {
                status: this.lyricStatus, index: i,
                earlier: this.cues[i-2]?.text ?? "",
                later: this.cues[i+2]?.text ?? "",
                previous: this.cues[i-1]?.text ?? "",
                current: this.cues[i]?.text ?? "",
                next: this.cues[i+1]?.text ?? ""
            } : undefined,
            type: "MUSIC_STATE", title: this.song?.title ?? "Night Tram",
            artist: this.song?.artist, songId: this.song?.id, coverUrl: this.song?.coverUrl,
            durationMs: this.song?.durationMs ?? 32000, positionMs: this.position,
            status: this.status, queue: this.queue.snapshot()
        };
    }

    // One sequence per room, including end events from Lavalink.
    private run(work: () => Promise<void>) {
        const task = this.pending.then(async () => {
            if (this.closed) return;
            try { await work(); }
            finally { if (!this.closed) this.publish(this.snapshot()); }
        });
        this.pending = task.catch(() => {});
        return task;
    }

    private async play(id?: string, pinned?: RemoteTrack) {
        const remote = pinned ?? (id ? youtube.get(id) : undefined);
        const song = remote?.song ?? (id ? await catalog.getSong(id) : undefined);
        if (id && !song) throw new Error("Unknown song");
        const filename = remote ? undefined : song ? catalog.filename(song.id) : "demo.ogg";
        const track = remote ?? await this.resolveTrack(filename!);
        if (this.closed) return;
        const key = randomUUID();
        await this.patch({ track: { encoded: track.encoded, userData: { key } }, paused: false, position: 0 });
        this.stopped = false;
        this.selectedRemote = remote;
        this.song = song ?? undefined;
        this.key = key;
        this.position = 0;
        this.status = "buffering";
        clearTimeout(this.timer);
        this.cues = [];
        this.lyricStatus = "loading";
        void this.fetchLyrics(key, track.encoded, filename);
    }

    private async advance() {
        while (!this.closed && this.queue.size) {
            const item = this.queue.next()!;
            const remote = this.queued.get(item.entryId);
            this.queued.delete(item.entryId);
            try { await this.play(item.songId, remote); return; }
            catch {
                if (!this.closed) this.publish({ ...this.snapshot(), error: "Cannot play " + item.title });
            }
        }
    }

    command(action: MusicAction, id?: string) {
        return this.run(async () => {
            if (action === "PLAY") {
                if (id) return this.play(id);
                if (this.status !== "idle") return;
                if (this.queue.size) return this.advance();
                return this.play(this.song?.id, this.selectedRemote);
            }
            if (action === "STOP") {
                await this.patch({ track: { encoded: null } });
                this.stopped = true;
                clearTimeout(this.timer);
                this.key = undefined;
                this.position = 0;
                this.status = "idle";
            } else if (this.key) {
                const paused = action === "PAUSE";
                await this.patch({ paused });
                if (this.status === "playing") this.position = Math.round(this.elapsed());
                this.anchor = performance.now();
                this.status = paused ? "paused" : "playing";
                this.scheduleLine();
            }
        });
    }

    updateQueue(command: QueueCommand, username: string) {
        return this.run(async () => {
            if (command.type === "QUEUE_SKIP") return this.advance();
            if (command.type === "QUEUE_REMOVE") {
                this.queued.delete(command.entryId);
                return this.queue.remove(command.entryId);
            }
            const remote = youtube.get(command.songId);
            const song = remote?.song ?? await catalog.getSong(command.songId);
            if (!song) throw new Error("Unknown song");
            const entry = this.queue.add(song, username);
            if (remote) this.queued.set(entry.entryId, remote);
            if (!this.stopped && this.status === "idle" && this.queue.size === 1) await this.advance();
        });
    }

    event(type: string, key?: string, reason?: string, position?: number) {
        return this.run(async () => {
            if (!this.key) return;
            if (type === "playerUpdate") {
                if (this.status === "playing" && typeof position === "number" && position >= 0) {
                    this.position = position;
                    this.anchor = performance.now();
                    this.scheduleLine();
                }
                return;
            }
            if (key !== this.key) return;
            if (type === "TrackStartEvent" && this.status === "buffering") {
                this.anchor = performance.now();
                this.status = "playing";
                this.scheduleLine();
            }
            if (type === "TrackEndEvent" && (reason === "finished" || reason === "loadFailed")) {
                clearTimeout(this.timer);
                this.key = undefined;
                this.status = "idle";
                this.position = 0;
                if (reason === "loadFailed") this.publish({ ...this.snapshot(), error: "Track failed" });
                await this.advance();
            }
        });
    }

    destroy() { clearTimeout(this.timer); this.closed = true; }
}

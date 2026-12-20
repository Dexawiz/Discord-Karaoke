import { randomUUID } from "node:crypto";
import type { MusicAction, MusicState, QueueCommand, Song } from "@karaoke/shared";
import { catalog } from "../music/catalog.js";
import { MusicQueue } from "../music/MusicQueue.js";
import { load } from "./node.js";

export class LavalinkPlayer {
    private readonly queue = new MusicQueue();
    private song?: Song;
    private key?: string;
    private status: MusicState["status"] = "idle";
    private position = 0;
    private closed = false;
    private stopped = false;
    private pending = Promise.resolve();

    constructor(private readonly patch: (body: object) => Promise<unknown>,
        private readonly publish: (state: MusicState) => void,
        private readonly resolveTrack = load) {}

    snapshot(): MusicState {
        return {
            type: "MUSIC_STATE", title: this.song?.title ?? "Night Tram",
            artist: this.song?.artist, songId: this.song?.id,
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

    private async play(id?: string) {
        const song = id ? await catalog.getSong(id) : undefined;
        if (id && !song) throw new Error("Unknown song");
        const track = await this.resolveTrack(song ? catalog.filename(song.id) : "demo.ogg");
        if (this.closed) return;
        const key = randomUUID();
        await this.patch({ track: { encoded: track.encoded, userData: { key } }, paused: false, position: 0 });
        this.stopped = false;
        this.song = song ?? undefined;
        this.key = key;
        this.position = 0;
        this.status = "buffering";
    }

    private async advance() {
        while (!this.closed && this.queue.size) {
            const item = this.queue.next()!;
            try { await this.play(item.songId); return; }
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
                return this.play(this.song?.id);
            }
            if (action === "STOP") {
                await this.patch({ track: { encoded: null } });
                this.stopped = true;
                this.key = undefined;
                this.position = 0;
                this.status = "idle";
            } else if (this.key) {
                const paused = action === "PAUSE";
                await this.patch({ paused });
                this.status = paused ? "paused" : "playing";
            }
        });
    }

    updateQueue(command: QueueCommand, username: string) {
        return this.run(async () => {
            if (command.type === "QUEUE_SKIP") return this.advance();
            if (command.type === "QUEUE_REMOVE") return this.queue.remove(command.entryId);
            const song = await catalog.getSong(command.songId);
            if (!song) throw new Error("Unknown song");
            this.queue.add(song, username);
            if (!this.stopped && this.status === "idle" && this.queue.size === 1) await this.advance();
        });
    }

    event(type: string, key?: string, reason?: string, position?: number) {
        return this.run(async () => {
            if (!this.key) return;
            if (type === "playerUpdate") {
                if (this.status === "playing" && typeof position === "number") this.position = position;
                return;
            }
            if (key !== this.key) return;
            if (type === "TrackStartEvent" && this.status === "buffering") this.status = "playing";
            if (type === "TrackEndEvent" && (reason === "finished" || reason === "loadFailed")) {
                this.key = undefined;
                this.status = "idle";
                this.position = 0;
                if (reason === "loadFailed") this.publish({ ...this.snapshot(), error: "Track failed" });
                await this.advance();
            }
        });
    }

    destroy() { this.closed = true; }
}

import { catalog } from "./catalog.js";
import type { MusicProvider } from "./MusicProvider.js";
import { createSongResource } from "./AudioResourceFactory.js";
import { MusicQueue } from "./MusicQueue.js";
import type { Song, QueueCommand } from "@karaoke/shared";
import { readFileSync } from "node:fs";
import { Readable } from "node:stream";
import {
    AudioPlayerStatus, createAudioPlayer, createAudioResource,
    NoSubscriberBehavior, StreamType, type VoiceConnection, type PlayerSubscription
} from "@discordjs/voice";
import type { MusicAction, MusicState } from "@karaoke/shared";

// One small, pre-encoded demo shared in memory. Each play creates a new stream.
const demo = new URL("../../assets/music/demo.ogg", import.meta.url);
let audio: Buffer | undefined;

export class MusicPlayer {
    private readonly player = createAudioPlayer({
        behaviors: { noSubscriber: NoSubscriberBehavior.Stop }
    });
    private readonly subscription: PlayerSubscription;
    private timer?: NodeJS.Timeout;
    private generation = 0;
    private selected?: Song;
    private readonly queue = new MusicQueue();
    private stopped = false;
    private opening = false;
    private destroyed = false;

    constructor(connection: VoiceConnection, private readonly publish: (state: MusicState) => void,
        private readonly provider: MusicProvider = catalog) {
        const subscription = connection.subscribe(this.player);
        if (!subscription) throw new Error("Cannot attach player to voice connection");
        this.subscription = subscription;

        this.player.on("stateChange", (_, next) => {
            clearInterval(this.timer);
            if (next.status === AudioPlayerStatus.Playing) {
                this.timer = setInterval(() => publish(this.snapshot()), 1000);
            }
            publish(this.snapshot());
            if (next.status === AudioPlayerStatus.Idle && !this.stopped && !this.opening) {
                void this.advance();
            }
        });
        this.player.on("error", error => {
            console.error("Playback failed:", error.message);
            this.player.stop(true);
            publish({ ...this.snapshot(), error: "Cannot play this track" });
        });
    }

    snapshot(): MusicState {
        const state = this.player.state;
        return {
            type: "MUSIC_STATE",
            title: this.selected?.title ?? "Night Tram",
            artist: this.selected?.artist,
            songId: this.selected?.id,
            queue: this.queue.snapshot(),
            durationMs: this.selected?.durationMs ?? 32000,
            positionMs: "resource" in state ? Math.min(this.selected?.durationMs ?? 32000, state.resource.playbackDuration) : 0,
            status: this.opening ? "buffering" : state.status === AudioPlayerStatus.AutoPaused ? "paused" : state.status
        };
    }

    async updateQueue(command: QueueCommand, username: string): Promise<void> {
        if (this.destroyed) return;
        switch (command.type) {
            case "QUEUE_ADD": {
                const song = await this.provider.getSong(command.songId);
                if (this.destroyed) return;
                if (!song) throw new Error("Song not found");
                this.queue.add(song, username);
                if (!this.opening && !this.stopped && this.player.state.status === AudioPlayerStatus.Idle) {
                    return this.advance();
                }
                break;
            }
            case "QUEUE_REMOVE":
                this.queue.remove(command.entryId);
                break;
            case "QUEUE_SKIP":
                return this.advance();
        }
        this.publish(this.snapshot());
    }

    private async advance(): Promise<void> {
        while (!this.destroyed && this.queue.size) {
            const item = this.queue.next()!;
            const attempt = this.generation + 1;
            try {
                await this.playSong(item.songId);
                return;
            } catch {
                if (this.generation !== attempt) return;
                this.publish({ ...this.snapshot(), error: "Skipped unavailable track: " + item.title });
            }
        }
    }

    private async playSong(id: string): Promise<void> {
        const request = ++this.generation;
        this.opening = true;
        this.stopped = false;
        this.publish(this.snapshot());
        try {
            await this.openSong(id, request);
        } finally {
            if (this.generation === request) {
                this.opening = false;
                this.publish(this.snapshot());
            }
        }
    }

    private async openSong(id: string, request: number): Promise<void> {
        // A later selection, stop or disconnect invalidates in-flight file opens.
        const song = await this.provider.getSong(id);
        if (request !== this.generation) return;
        if (!song) throw new Error("Song not found");

        const source = await this.provider.getAudioSource(id);
        if (request !== this.generation) {
            source.stream.destroy();
            return;
        }

        const resource = createSongResource(source);
        const previous = this.selected;
        this.selected = song;
        try {
            this.opening = false;
            this.player.play(resource);
        } catch (error) {
            this.selected = previous;
            resource.playStream.destroy();
            throw error;
        }
    }

    command(action: MusicAction, songId?: string): void | Promise<void> {
        const status = this.player.state.status;
        switch (action) {
            case "PLAY": {
                if (songId) return this.playSong(songId);
                if (status !== AudioPlayerStatus.Idle) break;
                if (this.opening) return;
                if (this.queue.size) return this.advance();
                this.stopped = false;
                if (this.selected) return this.playSong(this.selected.id);
                this.generation++;
                audio ??= readFileSync(demo);
                const stream = Readable.from([audio], { objectMode: false });
                this.player.play(createAudioResource(stream, { inputType: StreamType.OggOpus }));
                return;
            }
            case "PAUSE":
                if (status === AudioPlayerStatus.Playing && this.player.pause()) return;
                break;
            case "RESUME":
                if (status === AudioPlayerStatus.Paused && this.player.unpause()) return;
                break;
            case "STOP":
                this.stopped = true;
                this.opening = false;
                this.generation++;
                if (status !== AudioPlayerStatus.Idle) this.player.stop(true);
                else this.publish(this.snapshot());
                return;
        }
        throw new Error("Playback state changed. Try again.");
    }

    destroy(): void {
        this.destroyed = true;
        this.stopped = true;
        this.generation++;
        this.player.stop(true);
        clearInterval(this.timer);
        this.subscription.unsubscribe();
    }
}

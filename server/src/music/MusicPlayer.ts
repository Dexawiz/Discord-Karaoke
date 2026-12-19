import { catalog } from "./catalog.js";
import type { MusicProvider } from "./MusicProvider.js";
import { createSongResource } from "./AudioResourceFactory.js";
import type { Song } from "@karaoke/shared";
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
            durationMs: this.selected?.durationMs ?? 32000,
            positionMs: "resource" in state ? Math.min(this.selected?.durationMs ?? 32000, state.resource.playbackDuration) : 0,
            status: state.status === AudioPlayerStatus.AutoPaused ? "paused" : state.status
        };
    }

    private async playSong(id: string): Promise<void> {
        // A later selection, stop or disconnect invalidates in-flight file opens.
        const request = ++this.generation;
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
                this.generation++;
                if (status !== AudioPlayerStatus.Idle) this.player.stop(true);
                return;
        }
        throw new Error("Playback state changed. Try again.");
    }

    destroy(): void {
        this.generation++;
        this.player.stop(true);
        clearInterval(this.timer);
        this.subscription.unsubscribe();
    }
}

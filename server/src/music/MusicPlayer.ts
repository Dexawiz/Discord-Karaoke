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

    constructor(connection: VoiceConnection, private readonly publish: (state: MusicState) => void) {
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
            publish({ ...this.snapshot(), error: "Cannot play the demo track" });
        });
    }

    snapshot(): MusicState {
        const state = this.player.state;
        return {
            type: "MUSIC_STATE",
            title: "Night Tram",
            durationMs: 32000,
            positionMs: "resource" in state ? Math.min(32000, state.resource.playbackDuration) : 0,
            status: state.status === AudioPlayerStatus.AutoPaused ? "paused" : state.status
        };
    }

    command(action: MusicAction): void {
        const status = this.player.state.status;
        switch (action) {
            case "PLAY": {
                if (status !== AudioPlayerStatus.Idle) break;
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
                if (status !== AudioPlayerStatus.Idle) this.player.stop(true);
                return;
        }
        throw new Error("Playback state changed. Try again.");
    }

    destroy(): void {
        this.player.stop(true);
        clearInterval(this.timer);
        this.subscription.unsubscribe();
    }
}

import type { Song } from "@karaoke/shared";
import type { Readable } from "node:stream";
import type { StreamType } from "@discordjs/voice";

export interface AudioSource {
    stream: Readable;
    inputType: StreamType;
}

export interface MusicProvider {
    readonly name: string;

    search(query: string): Promise<Song[]>;

    getSong(id: string): Promise<Song | null>;

    getAudioSource(id: string): Promise<AudioSource>;
}
import { createAudioResource } from "@discordjs/voice";
import type { AudioSource } from "./MusicProvider.js";

export function createSongResource({ stream, inputType }: AudioSource) {
    try {
        // Discord-ready Ogg Opus skips transcoding. Other files use FFmpeg.
        return createAudioResource(stream, { inputType });
    } catch (error) {
        stream.destroy();
        throw error;
    }
}

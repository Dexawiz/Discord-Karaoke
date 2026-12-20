import type { Song } from "@karaoke/shared";
import { usesAudioNode } from "../lavalink/engine.js";
import type { MusicProvider } from "./MusicProvider.js";

type Search = Pick<MusicProvider, "search">;

export class MusicService {
    constructor(private readonly providers: readonly Search[], private readonly remote?: Search) {}

    async search(query: string): Promise<Song[]> {
        const input = query.trim();
        const localOnly = /^local:/i.test(input);
        const remoteOnly = /^(yt:|https?:)/i.test(input);
        const text = input.replace(/^local:\s*/i, "");
        const limit = /^(yt:\s*)?https?:/i.test(input) ? 1024 : 100;
        if (input.length > limit) throw new Error("Search is limited to " + limit + " characters");
        const enabled = usesAudioNode() && process.env.YOUTUBE_ENABLED === "true";
        if (remoteOnly) {
            if (!this.remote || !enabled) throw new Error("Enable an audio node and YOUTUBE_ENABLED=true to use YouTube");
            return this.remote.search(input);
        }

        const local = (await Promise.all(this.providers.map(p => p.search(text)))).flat().slice(0,20);
        if (!this.remote || !enabled || localOnly || text.length < 2) return local;
        try {
            const external = await this.remote.search(text);
            if (!external.length) return local;
            const first = local.slice(0, 5);
            return [...first, ...external, ...local.slice(first.length)].slice(0,20);
        } catch (error) {
            if (!local.length) throw error;
            console.warn("External search unavailable. Showing local matches.");
            return local;
        }
    }
}

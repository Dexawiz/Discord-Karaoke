import type { Song } from "@karaoke/shared";
import type { MusicProvider } from "./MusicProvider.js";

export class MusicService {
    constructor(private readonly providers: readonly Pick<MusicProvider, "search">[],
        private readonly remote?: Pick<MusicProvider, "search">) {}

    async search(query: string): Promise<Song[]> {
        if (query.length > 100) throw new Error("Search is limited to 100 characters");
        query = query.trim();
        if (/^(yt:|https?:)/i.test(query)) {
            if (!this.remote || process.env.AUDIO_ENGINE !== "lavalink" || process.env.YOUTUBE_ENABLED !== "true") {
                throw new Error("Set AUDIO_ENGINE=lavalink and YOUTUBE_ENABLED=true to use YouTube");
            }
            return this.remote.search(query);
        }
        const results = await Promise.all(this.providers.map(provider => provider.search(query.trim())));
        return results.flat().slice(0, 20);
    }
}

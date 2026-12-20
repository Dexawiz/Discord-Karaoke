import { YouTubeProvider } from "./YouTubeProvider.js";
import { MusicService } from "./MusicService.js";
import { LocalMusicProvider } from "./LocalMusicProvider.js";

// Search and playback share the same index.
export const catalog = new LocalMusicProvider();
export const youtube = new YouTubeProvider();
export const musicService = new MusicService([catalog], youtube);

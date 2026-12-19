import { LocalMusicProvider } from "./LocalMusicProvider.js";

// Search and playback share the same index.
export const catalog = new LocalMusicProvider();

import { LocalMusicProvider } from "./LocalMusicProvider.js";

const provider = new LocalMusicProvider();

const count = await provider.scan();

const query = process.argv.slice(2).join(" ");

const results = await provider.search(query);

console.log(`Catalog: ${count} tracks. Matches: ${results.length}`);

console.table(results.map(({ title, artist, durationMs }) => ({
    title,
    artist,
    durationMs
})));
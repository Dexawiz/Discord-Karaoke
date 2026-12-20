import { createHash } from "node:crypto";
import { open, readdir } from "node:fs/promises";
import { basename, join, parse } from "node:path";
import { fileURLToPath } from "node:url";
import { StreamType } from "@discordjs/voice";
import { parseFile } from "music-metadata";
import { SongSchema, type Song } from "@karaoke/shared";
import type { AudioSource, MusicProvider } from "./MusicProvider.js";

const musicDir = fileURLToPath(new URL("../../assets/music/", import.meta.url));
const extensions = new Set([".mp3", ".ogg", ".opus", ".wav", ".flac", ".m4a"]);

// Some WAV writers put UTF-8 bytes in RIFF tags read as Latin-1.
function readTag(value: string | undefined, wav: boolean): string | undefined {
    if (!value || !wav || /[^\u0000-\u00ff]/.test(value)) return value?.trim();
    const decoded = Buffer.from(value, "latin1").toString("utf8");
    return (decoded.includes("\uFFFD") ? value : decoded).trim();
}

interface Entry {
    song: Song;
    path: string;
    inputType: StreamType;
}

export class LocalMusicProvider implements MusicProvider {
    readonly name = "local";
    private catalog = new Map<string, Entry>();

    constructor(private readonly directory = musicDir) {}

    async scan(): Promise<number> {
        const files = await readdir(this.directory, { withFileTypes: true });
        const next = new Map<string, Entry>();

        for (const file of files) {
            if (!file.isFile()) continue;

            const { name, ext } = parse(file.name);
            if (!extensions.has(ext.toLowerCase())) continue;

            try {
                const path = join(this.directory, file.name);
                const { common, format } = await parseFile(path, {
                    duration: true,
                    skipCovers: true
                });

                if (!format.duration || format.duration <= 0) {
                    throw new Error("Missing audio duration");
                }

                // Stable across restarts as long as the filename stays the same.
                const id = createHash("sha256").update(file.name).digest("hex");
                const wav = ext.toLowerCase() === ".wav";
                const song = SongSchema.parse({
                    id,
                    title: readTag(common.title, wav) || (file.name === "demo.ogg" ? "Night Tram" : name),
                    artist: readTag(common.artist, wav) || "Unknown artist",
                    album: readTag(common.album, wav) || null,
                    durationMs: Math.round(format.duration * 1000),
                    coverUrl: null,
                    provider: this.name
                });

                // Only the bundled demo is known to have 20 ms Discord-ready packets.
                const direct = file.name === "demo.ogg" && format.container === "Ogg" &&
                    format.codec === "Opus" && format.sampleRate === 48000 &&
                    format.numberOfChannels === 2;
                const inputType = direct ? StreamType.OggOpus : StreamType.Arbitrary;
                next.set(id, { song, path, inputType });
            } catch (error) {
                const reason = error instanceof Error ? error.message : "Read error";
                console.warn("Skipping", file.name, reason);
            }
        }

        // Readers see the previous catalog until the new scan is complete.
        this.catalog = next;
        return next.size;
    }

    async search(query: string): Promise<Song[]> {
        const words = query.toLowerCase().trim().split(/\s+/);
        const results: Song[] = [];

        for (const { song } of this.catalog.values()) {
            const text = [song.title, song.artist, song.album].join(" ").toLowerCase();
            if (words.every(word => text.includes(word))) results.push({ ...song });
        }

        return results.sort((a, b) => a.title.localeCompare(b.title));
    }

    async getSong(id: string): Promise<Song | null> {
        const entry = this.catalog.get(id);
        return entry ? { ...entry.song } : null;
    }

    filename(id: string): string {
        const entry = this.catalog.get(id);
        if (!entry) throw new Error("Song not found");
        return basename(entry.path);
    }

    async getAudioSource(id: string): Promise<AudioSource> {
        const entry = this.catalog.get(id);
        if (!entry) throw new Error("Song not found");

        const file = await open(entry.path, "r");
        return { stream: file.createReadStream(), inputType: entry.inputType };
    }
}

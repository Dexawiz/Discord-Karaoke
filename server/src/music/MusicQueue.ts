import { randomUUID } from "node:crypto";
import type { QueueEntry, Song } from "@karaoke/shared";

export class MusicQueue {
    private readonly entries: QueueEntry[] = [];

    add(song: Song, username: string): void {
        if (this.entries.length >= 20) throw new Error("Queue full");
        this.entries.push({
            entryId: randomUUID(), songId: song.id,
            title: song.title.slice(0, 150), artist: song.artist.slice(0, 100),
            addedBy: username
        });
    }

    remove(entryId: string): void {
        const index = this.entries.findIndex(item => item.entryId === entryId);
        if (index >= 0) this.entries.splice(index, 1);
    }

    next() { return this.entries.shift(); }
    get size() { return this.entries.length; }
    snapshot() { return this.entries.slice(); }
}

import { musicPanel } from "./musicPanel";
import { SongSchema, type Song } from "@karaoke/shared";

import { icon, paint } from "./design";

const resultsSchema = SongSchema.array().max(20);

function songRow(song: Song): HTMLLIElement {
    const row = document.createElement("li");
    const info = document.createElement("div");
    const artist = document.createElement("small");
    const duration = document.createElement("span");
    const seconds = Math.floor(song.durationMs / 1000);

    const art = document.createElement("span");
    art.className = "cover";
    paint(art, song.id, song.title);
    const name = document.createElement("strong");
    name.textContent = name.title = song.title;
    info.append(name);
    artist.textContent = (song.title === "Night Tram" && song.artist === "Unknown artist" ? "Instrumental demo" : song.artist) + (song.provider === "youtube" ? " · YouTube" : "");
    duration.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
    info.append(artist);
    const play = document.createElement("button");
    play.type = "button";
    play.className = "song-play";
    play.append(icon("play"));
    play.title = "Play now";
    play.setAttribute("aria-label", "Play " + song.title);
    play.disabled = !musicPanel.connected;
    play.onclick = () => musicPanel.playSong(song.id);
    const add = document.createElement("button");
    add.type = "button";
    add.className = "song-play";
    add.append(icon("plus"));
    add.title = "Add to queue";
    add.setAttribute("aria-label", "Queue " + song.title);
    add.disabled = !musicPanel.connected;
    add.onclick = () => musicPanel.enqueue(song.id);
    row.append(art, info, duration, play, add);
    return row;
}

export function initSongSearch(): void {
    const input = document.querySelector<HTMLInputElement>("#song-query")!;
    const status = document.querySelector("#song-status")!;
    const list = document.querySelector("#song-results")!;
    let timer: number | undefined;
    let pending: AbortController | undefined;

    async function search(query: string, signal: AbortSignal): Promise<void> {
        try {
            const params = new URLSearchParams({ q: query });
            const response = await fetch("/api/music/search?" + params, { signal });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const songs = resultsSchema.parse(await response.json());
            if (signal.aborted) return;

            list.replaceChildren(...songs.map(songRow));
            status.textContent = songs.length ? query ? songs.length + " results" : "Local library"
                : query ? "No matches" : "No songs in the library";
        } catch (error) {
            if (signal.aborted) return;
            status.textContent = "Could not load music";
            console.error(error);
        }
    }

    function refresh(): void {
        window.clearTimeout(timer);
        pending?.abort();
        const controller = new AbortController();
        pending = controller;
        const query = input.value.trim();
        status.textContent = "Searching…";
        list.replaceChildren();
        timer = window.setTimeout(() => void search(query, controller.signal), query ? 500 : 0);
    }

    input.addEventListener("input", refresh);
    refresh();
}

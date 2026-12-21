import type { MusicAction, MusicState, QueueEntry, QueueCommand } from "@karaoke/shared";
import { sendCommand } from "../websocket/websocket";

import { icon, paint } from "./design";
const cover = document.getElementById("cover")!;
const toggle = document.querySelector<HTMLButtonElement>("#music-toggle")!;
const stop = document.querySelector<HTMLButtonElement>("#music-stop")!;
const progress = document.querySelector<HTMLProgressElement>("#music-progress")!;
const clock = document.querySelector<HTMLElement>("#music-clock")!;
const error = document.querySelector<HTMLElement>("#music-error")!;
const title = document.querySelector<HTMLElement>("#music-title")!;
const label = document.querySelector<HTMLElement>("#music-label")!;
let socket: WebSocket | null = null;
let action: MusicAction = "PLAY";

function time(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function send(command: MusicAction): void {
    error.textContent = "";
    if (socket) sendCommand(socket, { type: "MUSIC", action: command });
}

toggle.onclick = () => send(action);
stop.onclick = () => send("STOP");

function render(state: MusicState): void {
    renderQueue(state.queue ?? []);
    renderLyrics(state);
    paint(cover, state.songId ?? "", state.title, state.coverUrl);
    title.title = title.textContent = state.title;
    label.textContent = state.artist && state.artist !== "Unknown artist" ? state.artist : state.title === "Night Tram" ? "Instrumental demo" : "Unknown artist";
    document.body.dataset.playback = state.status;
    progress.max = state.durationMs;
    progress.value = state.positionMs;
    clock.textContent = time(state.positionMs);
    document.getElementById("duration")!.textContent = time(state.durationMs);
    action = state.status === "playing" ? "PAUSE" : state.status === "paused" ? "RESUME" : "PLAY";
    toggle.disabled = !socket || state.status === "buffering";
    const name = state.status === "buffering" ? "Loading" : action[0] + action.slice(1).toLowerCase();
    if (toggle.title !== name) {
        toggle.title = name;
        toggle.setAttribute("aria-label", name);
        toggle.replaceChildren(icon(name === "Loading" ? "loading" : action === "PAUSE" ? "pause" : "play"));
    }
    stop.disabled = state.status === "idle";
    if (state.error) error.textContent = state.error;
}

export const musicPanel = {
    waitForHost() {
        render({type:"MUSIC_STATE",title:"Waiting for host",artist:"Karaoke Party",
            durationMs:1,positionMs:0,status:"idle",queue:[]});
    },
    enqueue(songId: string) { queueCommand({ type: "QUEUE_ADD", songId }); },
    get connected() { return socket !== null; },
    playSong(songId: string) {
        if (!socket) return;
        error.textContent = "";
        sendCommand(socket, { type: "PLAY_SONG", songId });
    },
    connect(connection: WebSocket | null) {
        if (socket === connection) return;
        socket = connection;

        document.querySelectorAll<HTMLButtonElement>(".song-play").forEach(button => {
            button.disabled = !connection;
        });
        error.textContent = "";
        render({type: "MUSIC_STATE", title: "Night Tram", durationMs: 32000, positionMs: 0, status: "idle"});
    },
    render,
    error(message: string) { error.textContent = message; }
};

const skip = document.querySelector<HTMLButtonElement>("#skip")!;
const list = document.querySelector<HTMLOListElement>("#queue")!;
const heading = document.querySelector<HTMLElement>("#queue-title")!;
let lastIds = "";

function queueCommand(command: QueueCommand): void {
    error.textContent = "";
    if (socket) sendCommand(socket, command);
}

skip.onclick = () => queueCommand({ type: "QUEUE_SKIP" });

function renderQueue(items: QueueEntry[]): void {
    skip.disabled = items.length === 0;
    heading.textContent = String(items.length);
    // Preserve keyboard focus when only playback time changes.
    const ids = items.map(item => item.entryId).join(",");
    if (ids === lastIds) return;
    lastIds = ids;
    list.replaceChildren(...items.map((item, index) => {
        const row = document.createElement("li");
        const info = document.createElement("div");
        const by = document.createElement("small");
        const remove = document.createElement("button");
        info.textContent = (index + 1) + ". " + item.title;
        by.textContent = item.artist + " · Added by " + item.addedBy;
        info.append(by);
        remove.type = "button";
        remove.append(icon("close"));
        remove.setAttribute("aria-label", "Remove " + item.title);
        remove.onclick = () => queueCommand({ type: "QUEUE_REMOVE", entryId: item.entryId });
        const art = document.createElement("span");
        art.className = "cover";
        paint(art,item.songId,item.title,item.coverUrl);
        row.append(art, info, remove);
        return row;
    }));
}

const lyrics = document.querySelector<HTMLElement>("#lyrics")!;
const rows = Array.from(lyrics.querySelectorAll<HTMLElement>("#verses > div"));
const mode = document.getElementById("mode")!;

function renderLyrics(state: MusicState) {
    const frame = state.lyrics;
    const synced = frame?.status === "synced" && state.status !== "buffering";
    mode.textContent = state.status === "paused" ? "Paused" : synced ? "Live lyrics" : "Lyrics";
    const fallback = state.status === "idle" ? socket ? "Pick a song" : "Ready to sing?"
        : state.status === "buffering" ? "Loading track…"
        : frame?.status === "loading" ? "Looking for lyrics…"
        : frame?.status === "error" ? "Lyrics unavailable" : "No synced lyrics";
    const hint = state.status !== "idle" ? "" : socket ? "Press play or choose a song from Search." : "Connect to voice to start.";
    const waiting = document.body.classList.contains("viewer") && state.status === "idle";
    const values = synced ? [frame.earlier, frame.previous, frame.current || "♫", frame.next, frame.later]
        : ["", "", waiting ? "Waiting for host" : fallback, waiting ? "Lyrics will appear when playback starts." : hint, ""];
    lyrics.classList.toggle("synced", synced);
    const changed = rows[2].textContent !== values[2];
    rows.forEach((row,i) => {
        if (row.textContent !== (values[i] ?? "")) row.textContent = values[i] ?? "";
    });
    if (changed && synced && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        document.getElementById("verses")!.animate(
            [{transform:"translateY(22px)",opacity:.65},{transform:"translateY(0)",opacity:1}],
            {duration:320,easing:"ease-out"});
    }
}

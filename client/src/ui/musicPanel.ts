import type { MusicAction, MusicState, QueueEntry, QueueCommand } from "@karaoke/shared";
import { sendCommand } from "../websocket/websocket";

const panel = document.querySelector<HTMLElement>("#music")!;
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
    if (!socket) return;
    renderQueue(state.queue ?? []);
    renderLyrics(state);
    title.textContent = state.title;
    label.textContent = (state.artist ?? "Instrumental demo") + " · " + state.status;
    progress.max = state.durationMs;
    progress.value = state.positionMs;
    clock.textContent = time(state.positionMs) + " / " + time(state.durationMs);
    action = state.status === "playing" ? "PAUSE" : state.status === "paused" ? "RESUME" : "PLAY";
    toggle.disabled = state.status === "buffering";
    toggle.textContent = toggle.disabled ? "Loading…" : action[0] + action.slice(1).toLowerCase();
    stop.disabled = state.status === "idle";
    if (state.error) error.textContent = state.error;
}

export const musicPanel = {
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
        panel.hidden = !connection;
        document.querySelector<HTMLElement>("#voice-hint")!.hidden = !!connection;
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
    heading.textContent = "Up next · " + items.length + "/20";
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
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", "Remove " + item.title);
        remove.onclick = () => queueCommand({ type: "QUEUE_REMOVE", entryId: item.entryId });
        row.append(info, remove);
        return row;
    }));
}

const lyrics = document.querySelector<HTMLElement>("#lyrics")!;
const before = document.querySelector<HTMLElement>("#lyric-before")!;
const current = document.querySelector<HTMLElement>("#lyric-current")!;
const after = document.querySelector<HTMLElement>("#lyric-after")!;

function renderLyrics(state: MusicState) {
    const frame = state.lyrics;
    lyrics.hidden = !frame || state.status === "buffering";
    if (!frame || lyrics.hidden) return;
    const text = frame.status === "synced" ? frame.current || "♫"
        : frame.status === "missing" ? "No synced lyrics"
        : frame.status === "loading" ? "Looking for lyrics…" : "Lyrics unavailable";
    if (before.textContent !== frame.previous) before.textContent = frame.previous;
    if (after.textContent !== frame.next) after.textContent = frame.next;
    if (current.textContent !== text) {
        current.textContent = text;
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
            current.animate([{opacity: .45, transform: "translateY(6px)"}, {opacity: 1, transform: "translateY(0)"}],
                { duration: 230, easing: "ease-out" });
        }
    }
}

import type { MusicAction, MusicState } from "@karaoke/shared";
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
        document.querySelectorAll<HTMLButtonElement>(".song-play").forEach(button => {
            button.disabled = !connection;
        });
        error.textContent = "";
        render({type: "MUSIC_STATE", title: "Night Tram", durationMs: 32000, positionMs: 0, status: "idle"});
    },
    render,
    error(message: string) { error.textContent = message; }
};

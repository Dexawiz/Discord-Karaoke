import { sendCommand } from "../websocket/websocket";

const panel = document.querySelector<HTMLElement>("#voice-panel")!;
const button = document.querySelector<HTMLButtonElement>("#voice-toggle")!;
const label = document.querySelector<HTMLElement>("#voice-status")!;

export const voicePanel = {
    update(socket: WebSocket, status: "idle" | "connecting" | "ready") {
        panel.hidden = false;
        label.textContent = "";
        panel.dataset.status = status;
        const hint = document.getElementById("lyric-current")!;
        if (status !== "ready") {
            hint.textContent = status === "connecting" ? "Connecting…" : "Ready to sing?";
            hint.nextElementSibling!.textContent = "Connect to voice, then choose a song.";
        }
        button.disabled = status === "connecting";
        button.querySelector("span")!.textContent = status === "ready" ? "Disconnect" : status === "connecting" ? "Connecting…" : "Connect to voice";
        button.onclick = () => {
            button.disabled = sendCommand(socket, {
                type: status === "ready" ? "VOICE_LEAVE" : "VOICE_JOIN"
            });
        };
    },
    error(message: string) {
        label.textContent = message;
        button.disabled = false;
    },
    hide() {
        panel.hidden = true;
        label.textContent = "";
        button.onclick = null;
    }
};

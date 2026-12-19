import { sendCommand } from "../websocket/websocket";

const panel = document.querySelector<HTMLElement>("#voice-panel")!;
const button = document.querySelector<HTMLButtonElement>("#voice-toggle")!;
const label = document.querySelector<HTMLElement>("#voice-status")!;

export const voicePanel = {
    update(socket: WebSocket, status: "idle" | "connecting" | "ready") {
        panel.hidden = false;
        label.textContent = "Voice: " + status;
        button.disabled = status === "connecting";
        button.textContent = status === "ready" ? "Disconnect" : "Connect to voice";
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
        button.onclick = null;
    }
};

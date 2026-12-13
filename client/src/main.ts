import { connectWebSocket } from "./websocket";
import "./style.css";

// Types

interface HealthResponse {
    status: string;
    service: string;
}

interface AppInfo {
    name: string;
    version: string;
    description: string;
}

// API

async function fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`HTTP error: ${response.status}`);
    }

    return await response.json() as T;
}

async function checkServer(): Promise<HealthResponse> {
    return fetchJson<HealthResponse>("/api/health");
}

async function fetchInfo(): Promise<AppInfo> {
    return fetchJson<AppInfo>("/api/info");
}

// UI

function renderAppInfo(info: AppInfo): void {
    const nameElement = document.getElementById("app-name");
    const versionElement = document.getElementById("app-version");
    const descriptionElement = document.getElementById("app-description");

    if (nameElement) {
        nameElement.textContent = info.name;
    }

    if (versionElement) {
        versionElement.textContent = `Version: ${info.version}`;
    }

    if (descriptionElement) {
        descriptionElement.textContent = info.description;
    }
}

function renderServerStatus(isOnline: boolean): void {
    const element = document.getElementById("server-status");

    if (!element) {
        return;
    }

    element.textContent = isOnline
        ? "Server online"
        : "Server offline";

    element.style.color = isOnline
        ? "#23a559"
        : "#ed4245";
}

// Initialization

async function initialize(): Promise<void> {
    try {
        const health = await checkServer();
        const isOnline = health.status === "ok";

        renderServerStatus(isOnline);

        if (!isOnline) {
            return;
        }

        console.log("Server response:", health);

    } catch (error) {
        renderServerStatus(false);
        console.error("Server connection failed:", error);
        return;
    }

    try {
        const info = await fetchInfo();
        renderAppInfo(info);

    } catch (error) {
        console.error("Failed to fetch application info:", error);
    }
}

void initialize();

const socket = connectWebSocket();

socket.addEventListener("open", () => {
    socket.send("Hello from client!");
});

const button = document.querySelector<HTMLButtonElement>("#send-button");
const input = document.querySelector<HTMLInputElement>("#message-input");

button?.addEventListener("click", () => {
    if (socket.readyState !== WebSocket.OPEN) {
        console.warn("WebSocket is not connected");
        return;
    }

    const message = input?.value.trim();

    if (message && input) {
        socket.send(message);
        input.value = "";
    }
});

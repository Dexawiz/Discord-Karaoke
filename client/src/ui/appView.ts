import type { AppInfo } from "../types/api";

export function renderAppInfo(info: AppInfo): void {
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

export function renderServerStatus(isOnline: boolean): void {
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

export function renderOnlineCount(count: number): void {
    const element = document.getElementById("online-count");

    if (element) {
        element.textContent = `Online: ${count}`;
    }
}
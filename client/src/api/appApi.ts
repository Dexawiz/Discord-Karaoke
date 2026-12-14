import { fetchJson } from "./http";
import type { HealthResponse, AppInfo } from "../types/api";

export async function checkServer(): Promise<HealthResponse> {
    return fetchJson<HealthResponse>("/api/health");
}

export async function fetchInfo(): Promise<AppInfo> {
    return fetchJson<AppInfo>("/api/info");
}
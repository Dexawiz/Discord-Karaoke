import { nodeName } from "./engine.js";
// Print diagnostics locally only. Never log the entire event, stream URL or request.
export function explainException(value: unknown): string {
    if (!value || typeof value !== "object") return "No exception details";
    const { message, cause } = value as Record<string, unknown>;
    const parts = [message, cause].filter((part): part is string => typeof part === "string" && !!part);
    return [...new Set(parts)].join(" | ")
        .replace(/https?:\/\/\S+/gi, "[URL]")
        .replace(/\b(authorization|cookie|password|token|signature|secret)\s*[:=].*/gi, "[redacted]")
        .replace(/[\x00-\x1f\x7f-\x9f]/g, " ")
        .slice(0, 550) || "No exception details";
}

export function debugLavalink(message: string) {
    if (process.env.MUSIC_DEBUG === "1") console.error("[" + nodeName() + "] " + message);
}

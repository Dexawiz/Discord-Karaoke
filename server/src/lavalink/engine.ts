import { fileURLToPath } from "node:url";

export const isRezalet = () => process.env.AUDIO_ENGINE === "rezaletlink";
export const usesAudioNode = () => isRezalet() || process.env.AUDIO_ENGINE === "lavalink";
export const nodeName = () => isRezalet() ? "RezaletLink" : "Lavalink";
export const musicFolder = () => fileURLToPath(new URL("../../assets/music/", import.meta.url)).replaceAll("\\", "/");

export function nodeConfig() {
    const env = process.env;
    const password = isRezalet() ? env.REZALET_PASSWORD : env.LAVALINK_PASSWORD;
    if (!password) throw new Error("Missing " + (isRezalet() ? "REZALET_PASSWORD" : "LAVALINK_PASSWORD"));
    const url = new URL(isRezalet() ? env.REZALET_URL || "http://127.0.0.1:2334"
        : env.LAVALINK_URL || "http://127.0.0.1:2333");
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid audio server URL");
    return { origin: url.origin, headers: { Authorization: password } };
}

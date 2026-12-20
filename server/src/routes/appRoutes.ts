import { Router } from "express";

export const appRoutes = Router();

appRoutes.get("/health", (req, res) => {
    res.json({
        status: "ok",
        service: "discord-karaoke"
    });
});

appRoutes.get("/info", (req, res) => {
    res.json({
        name: "discord-karaoke",
        version: "2.0.0",
        description: "A multiplayer karaoke activity for Discord"
    });
});
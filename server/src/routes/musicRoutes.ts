import { Router } from "express";
import type { MusicProvider } from "../music/MusicProvider.js";

export function createMusicRoutes(provider: Pick<MusicProvider, "search">): Router {
    const router = Router();

    router.get("/search", async (req, res) => {
        const query = req.query.q ?? "";
        if (typeof query !== "string" || query.length > 100) {
            res.status(400).json({ error: "Expected one query of up to 100 characters" });
            return;
        }

        try {
            const matches = await provider.search(query.trim());
            res.json(matches.slice(0, 20));
        } catch (error) {
            console.error("Music search failed", error);
            res.status(500).json({ error: "Music search failed" });
        }
    });

    return router;
}

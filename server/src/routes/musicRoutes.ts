import { Router } from "express";
import type { MusicProvider } from "../music/MusicProvider.js";

export function createMusicRoutes(provider: Pick<MusicProvider, "search">): Router {
    const router = Router();

    router.get("/search", async (req, res) => {
        const query = req.query.q ?? "";
        if (typeof query !== "string" || query.length > (/^(yt:\s*)?https?:/i.test(query.trim()) ? 1024 : 100)) {
            res.status(400).json({ error: "Use one title (100 characters) or video URL (1024 characters)" });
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

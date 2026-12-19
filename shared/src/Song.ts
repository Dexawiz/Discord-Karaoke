import { z } from "zod";

export const SongSchema = z.object({
    id: z.string().min(1),

    title: z.string().min(1),

    artist: z.string().min(1),

    album: z.string().nullable(),

    durationMs: z.number().int().positive(),

    coverUrl: z.string().nullable(),

    provider: z.string().min(1)
});

export type Song = z.infer<typeof SongSchema>;
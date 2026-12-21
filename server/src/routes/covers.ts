import { Router } from "express";

export const covers = Router();
const limit = 512 * 1024;
const pending = new Map<string,Promise<Buffer | null>>();

async function thumbnail(id: string) {
    const response = await fetch("https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", {
        redirect: "error", signal: AbortSignal.timeout(6000)
    });
    if (!response.ok || !response.body ||
        response.headers.get("content-type")?.split(";")[0] !== "image/jpeg" ||
        Number(response.headers.get("content-length")) > limit) {
        await response.body?.cancel();
        return null;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response.body) {
        size += chunk.length;
        if (size > limit) return null;
        chunks.push(Buffer.from(chunk));
    }
    const data = Buffer.concat(chunks);
    return data[0] === 255 && data[1] === 216 && data[2] === 255 ? data : null;
}

covers.get("/:id", async (req,res) => {
    const id = req.params.id;
    if (!/^[\w-]{11}$/.test(id)) return res.sendStatus(400);
    let task = pending.get(id);
    if (!task) {
        if (pending.size >= 24) return res.sendStatus(429);
        task = thumbnail(id).finally(() => pending.delete(id));
        pending.set(id,task);
    }
    try {
        const image = await task;
        if (!image) return res.sendStatus(404);
        res.set("Cache-Control","public, max-age=86400")
            .set("X-Content-Type-Options","nosniff").type("image/jpeg").send(image);
    } catch { res.sendStatus(502); }
});

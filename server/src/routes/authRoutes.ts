import { issueTicket } from "../websocket/tickets.js";
import { Router } from "express";

export const authRoutes = Router();

authRoutes.post("/discord", async (req, res) => {
    res.set("Cache-Control", "no-store");

    const code = req.body?.code;

    if (typeof code !== "string" || !code.trim()) {
        res.status(400).json({
            error: "Missing authorization code"
        });

        return;
    }

    const instanceId = req.body?.instanceId;
    if (typeof instanceId !== "string" || !/^[a-zA-Z0-9_-]{1,256}$/.test(instanceId)) {
        res.status(400).json({ error: "Invalid Activity instance" });
        return;
    }

    const clientId = process.env.DISCORD_CLIENT_ID;
    const clientSecret = process.env.DISCORD_CLIENT_SECRET;

    if (!clientId || !clientSecret || !process.env.DISCORD_BOT_TOKEN) {
        res.status(500).json({
            error: "Discord OAuth is not configured"
        });

        return;
    }

    try {
        const response = await fetch(
            "https://discord.com/api/oauth2/token",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded"
                },
                body: new URLSearchParams({
                    client_id: clientId,
                    client_secret: clientSecret,
                    grant_type: "authorization_code",
                    code
                }),
                signal: AbortSignal.timeout(10000)
            }
        );

        if (!response.ok) {
            console.error("Discord OAuth failed:", response.status);

            res.status(response.status === 400 ? 400 : 502).json({
                error: "Discord authorization failed"
            });

            return;
        }

        const data = await response.json();

        if (typeof data?.access_token !== "string") {
            res.status(502).json({
                error: "Invalid Discord response"
            });

            return;
        }

        const profile = await fetch("https://discord.com/api/v10/users/@me", {
            headers: { Authorization: `Bearer ${data.access_token}` },
            signal: AbortSignal.timeout(8000)
        });
        if (!profile.ok) {
            console.warn("Profile lookup failed", profile.status);
            res.status(502).json({ error: "Discord profile unavailable" });
            return;
        }
        const user = await profile.json();
        if (typeof user?.id !== "string" || typeof user.username !== "string") {
            res.status(502).json({ error: "Invalid Discord profile" });
            return;
        }
        const ticket = issueTicket({ userId: user.id, username: user.username, instanceId });
        res.json({ access_token: data.access_token, ticket });

    } catch (error) {
        console.error("Discord OAuth request failed:", error);

        res.status(502).json({
            error: "Failed to communicate with Discord"
        });
    }
});

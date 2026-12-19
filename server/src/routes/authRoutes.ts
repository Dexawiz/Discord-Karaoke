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

    const clientId = process.env.DISCORD_CLIENT_ID;
    const clientSecret = process.env.DISCORD_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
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

        res.json({
            access_token: data.access_token
        });

    } catch (error) {
        console.error("Discord OAuth request failed:", error);

        res.status(502).json({
            error: "Failed to communicate with Discord"
        });
    }
});
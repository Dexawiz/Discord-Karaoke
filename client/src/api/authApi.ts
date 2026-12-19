export async function exchangeDiscordCode(
    code: string, instanceId: string
): Promise<{ access_token: string; ticket: string }> {
    const response = await fetch("/api/auth/discord", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ code, instanceId })
    });

    if (!response.ok) {
        throw new Error(
            `Discord authorization failed: ${response.status}`
        );
    }

    const data = await response.json();

    if (typeof data?.access_token !== "string" || typeof data.ticket !== "string") {
        throw new Error("Invalid access token response");
    }

    return data;
}

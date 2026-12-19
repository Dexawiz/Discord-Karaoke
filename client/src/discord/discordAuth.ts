import type { DiscordSDK } from "@discord/embedded-app-sdk";
import { exchangeDiscordCode } from "../api/authApi";

export async function authenticateDiscord(sdk: DiscordSDK) {
    const { code } = await sdk.commands.authorize({
        client_id: import.meta.env.VITE_DISCORD_CLIENT_ID,
        response_type: "code",
        state: "",
        prompt: "none",
        scope: ["identify"]
    });

    const { access_token, ticket } = await exchangeDiscordCode(code, sdk.instanceId);

    const auth = await sdk.commands.authenticate({
        access_token
    });

    if (!auth) {
        throw new Error("Discord authentication failed");
    }

    return { user: auth.user, ticket };
}

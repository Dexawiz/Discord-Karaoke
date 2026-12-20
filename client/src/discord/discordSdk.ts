import { DiscordSDK } from "@discord/embedded-app-sdk";

let discordSdk: DiscordSDK | null = null;

export function isDiscordEnvironment(): boolean {
    return window.location.hostname.endsWith(".discordsays.com");
}

export async function initializeDiscordSdk(): Promise<DiscordSDK | null> {
    if (!isDiscordEnvironment()) {
        console.log("Running in browser mode");
        return null;
    }

    if (discordSdk) {
        return discordSdk;
    }

    const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;

    if (!clientId) {
        throw new Error("Missing VITE_DISCORD_CLIENT_ID");
    }

    const sdk = new DiscordSDK(clientId);

    await sdk.ready();

    discordSdk = sdk;

    console.log("Discord SDK initialized");
    console.log("Instance ID:", sdk.instanceId);
    console.log("Channel ID:", sdk.channelId);
    console.log("Guild ID:", sdk.guildId);

    return sdk;
}
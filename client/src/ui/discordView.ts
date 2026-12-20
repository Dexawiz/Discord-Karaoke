export function renderDiscordStatus(status: string): void {
    const element = document.getElementById("discord-status");

    if (element) {
        element.hidden = status === "Discord authenticated";
        element.textContent = status;
    }
}

export function renderDiscordInfo(
    instanceId: string,
    channelId: string | null,
    guildId: string | null
): void {
    const instanceElement =
        document.getElementById("discord-instance");

    const channelElement =
        document.getElementById("discord-channel");

    const guildElement =
        document.getElementById("discord-guild");

    if (instanceElement) {
        instanceElement.textContent = `Instance ID: ${instanceId}`;
    }

    if (channelElement) {
        channelElement.textContent = `Channel ID: ${channelId ?? "N/A"}`;
    }

    if (guildElement) {
        guildElement.textContent = `Guild ID: ${guildId ?? "N/A"}`;
    }
}

export function renderDiscordUser(
    username: string,
    userId: string
): void {
    const usernameElement =
        document.getElementById("discord-username");

    const userIdElement =
        document.getElementById("discord-user-id");

    if (usernameElement) {
        usernameElement.textContent = `Username: ${username}`;
    }

    if (userIdElement) {
        userIdElement.textContent = `User ID: ${userId}`;
    }
}
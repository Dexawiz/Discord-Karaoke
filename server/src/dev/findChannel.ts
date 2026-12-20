import { randomUUID } from "node:crypto";
import type { Client } from "discord.js";

export function findChannel(client: Client, userId: string, guildId?: string) {
    const matches = client.guilds.cache.filter(guild =>
        (!guildId || guild.id === guildId) && !!guild.voiceStates.cache.get(userId)?.channelId
    );
    const guild = matches.first();
    if (!guild) throw new Error("Join a voice channel on a server with this bot. Check DEV_USER_ID and DEV_GUILD_ID.");
    if (matches.size !== 1) throw new Error("Multiple voice channels found. Set DEV_GUILD_ID.");
    if (guild.members.me?.voice.channelId) throw new Error("Bot already in voice. Disconnect it before testing.");

    const channelId = guild.voiceStates.cache.get(userId)!.channelId!;
    const instanceId = "dev:" + randomUUID();
    const target = { instanceId, guildId: guild.id, channelId, userId };
    return { target, guild, channelId, instanceId };
}

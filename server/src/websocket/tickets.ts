import { randomUUID } from "node:crypto";

export interface Identity {
    userId: string;
    username: string;
    instanceId: string | null;
}

// HTTP and WebSocket run in one Node process. Never put OAuth tokens in this map.
const tickets = new Map<string, { identity: Identity; expires: number }>();
const lifetime = 60_000;

export function issueTicket(identity: Identity): string {
    const ticket = randomUUID();
    tickets.set(ticket, { identity, expires: Date.now() + lifetime });
    setTimeout(() => tickets.delete(ticket), lifetime).unref();
    return ticket;
}

export function consumeTicket(ticket: string): Identity | undefined {
    const entry = tickets.get(ticket);
    tickets.delete(ticket);
    if (entry && entry.expires > Date.now()) return entry.identity;
}

// Check after SDK authentication, immediately before admitting the socket.
export async function getActivity(identity: Identity): Promise<{
    guildId?: string;
    channelId?: string;
} | null> {
    const app = process.env.DISCORD_CLIENT_ID;
    const token = process.env.DISCORD_BOT_TOKEN;
    const instance = identity.instanceId;
    if (!app || !token || !instance) return null;

    const response = await fetch(
        `https://discord.com/api/v10/applications/${app}/activity-instances/${encodeURIComponent(instance)}`,
        { headers: { Authorization: `Bot ${token}` }, signal: AbortSignal.timeout(8000) }
    );
    if (!response.ok) {
        console.warn("Activity lookup failed", response.status);
        return null;
    }
    const data = await response.json();
    if (data?.application_id !== app || data.instance_id !== instance ||
        !Array.isArray(data.users) || !data.users.includes(identity.userId)) return null;
    return { guildId: data.location?.guild_id, channelId: data.location?.channel_id };
}

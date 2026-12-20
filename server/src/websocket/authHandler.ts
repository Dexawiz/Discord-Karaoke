import type { ClientMessage } from "@karaoke/shared";
import { consumeTicket, getActivity, type Identity } from "./tickets.js";

// Only the first validated command can establish an identity.
export async function authenticate(
    clientId: string,
    data: ClientMessage
): Promise<Identity | null> {
    if (data.type === "GUEST" && process.env.NODE_ENV !== "production") {
        return {
            userId: clientId,
            username: "Guest-" + clientId.slice(0, 8),
            instanceId: null
        };
    }

    if (data.type !== "AUTH") return null;
    const identity = consumeTicket(data.ticket);
    if (!identity || !await getActivity(identity)) return null;
    return identity;
}

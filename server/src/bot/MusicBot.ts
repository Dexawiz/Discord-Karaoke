import {
    Client,
    Events,
    GatewayIntentBits
} from "discord.js";

import { VoiceManager } from "./VoiceManager.js";

export class MusicBot {
    private readonly client = new Client({
        intents: [
            GatewayIntentBits.Guilds,
            GatewayIntentBits.GuildVoiceStates
        ]
    });

    readonly voice = new VoiceManager(this.client);

    constructor() {
        this.client.once(Events.ClientReady, (client) => {
            console.log("Bot online:", client.user.tag);
            console.log("Guilds:", client.guilds.cache.size);
        });

        this.client.on(Events.Error, (error) => {
            console.error("Discord client error:", error.message);
        });
    }

    async start(token: string): Promise<void> {
        await this.client.login(token);
    }
}
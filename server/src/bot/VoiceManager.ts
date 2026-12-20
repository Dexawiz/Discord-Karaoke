import { usesAudioNode } from "../lavalink/engine.js";
import { LavalinkVoice } from "../lavalink/LavalinkVoice.js";
import { MusicPlayer } from "../music/MusicPlayer.js";
import type { MusicAction, MusicState, QueueCommand } from "@karaoke/shared";
import {
    ChannelType,
    PermissionFlagsBits,
    type Client
} from "discord.js";

import {
    entersState,
    joinVoiceChannel,
    VoiceConnectionStatus,
    type VoiceConnection
} from "@discordjs/voice";

// Types

export type VoiceStatus = "idle" | "connecting" | "ready";

export interface VoiceTarget {
    guildId: string;
    channelId: string;
    instanceId: string;
    userId: string;
}

interface Session {
    music?: MusicPlayer | LavalinkVoice["music"];
    target: VoiceTarget;
    connection: VoiceConnection | LavalinkVoice;
    status: VoiceStatus;
}

// Voice Manager

export class VoiceManager {
    private readonly sessions = new Map<string, Session>();

    onChange: (
        instanceId: string,
        status: VoiceStatus
    ) => void = () => {};

    constructor(
        private readonly client: Client,
        private readonly join = joinVoiceChannel
    ) {}

    onMusic: (instance: string, state: MusicState) => void = () => {};

    musicState(instance: string): MusicState | undefined {
        for (const session of this.sessions.values()) {
            if (session.target.instanceId === instance) return session.music?.snapshot();
        }
    }

    async controlMusic(target: VoiceTarget, action: MusicAction | QueueCommand, songId?: string, username = "Guest"): Promise<void> {
        const { guildId, channelId, instanceId, userId } = target;
        const session = this.sessions.get(guildId);
        const guild = this.client.guilds.cache.get(guildId);
        if (!this.client.isReady() || !session || session.status !== "ready" ||
            (session.connection instanceof LavalinkVoice ? !session.connection.ready :
                session.connection.state.status !== VoiceConnectionStatus.Ready) ||
            session.target.instanceId !== instanceId || session.target.channelId !== channelId ||
            guild?.voiceStates.cache.get(userId)?.channelId !== channelId ||
            guild.members.me?.voice.channelId !== channelId) {
            throw new Error("Join the same voice channel as the bot");
        }
        if (session.connection instanceof LavalinkVoice) session.music = session.connection.music;
        else session.music ??= new MusicPlayer(session.connection, state => {
            if (this.sessions.get(guildId) === session) this.onMusic(instanceId, state);
        });
        if (typeof action === "object") return session.music.updateQueue(action, username);
        await session.music.command(action, songId);
    }

    // Get current voice status

    status(instanceId: string): VoiceStatus {
        for (const session of this.sessions.values()) {
            if (session.target.instanceId === instanceId) {
                return session.status;
            }
        }

        return "idle";
    }

    // Release voice connection when Activity closes

    release(instanceId: string): void {
        for (const session of this.sessions.values()) {
            if (session.target.instanceId === instanceId) {
                this.close(session);
            }
        }
    }

    // Close voice connection

    private close(session: Session): void {
        const { guildId, instanceId } = session.target;

        if (this.sessions.get(guildId) !== session) {
            return;
        }

        this.sessions.delete(guildId);
        session.music?.destroy();

        if (
            session.connection instanceof LavalinkVoice ||
            session.connection.state.status !==
            VoiceConnectionStatus.Destroyed
        ) {
            session.connection.destroy();
        }

        this.onChange(instanceId, "idle");
    }

    // Handle voice commands

    async command(
            target: VoiceTarget,
            action: "VOICE_JOIN" | "VOICE_LEAVE"
        ): Promise<void> {
        if (!this.client.isReady()) {
            throw new Error("Bot is offline");
        }

        const {
            guildId,
            channelId,
            instanceId,
            userId
        } = target;

        // Validate guild

        const guild = this.client.guilds.cache.get(guildId);

        if (!guild) {
            throw new Error(
                "Install the bot on this Discord server"
            );
        }

        // Validate user voice channel

        if (
            guild.voiceStates.cache.get(userId)?.channelId
            !== channelId
        ) {
            throw new Error(
                "Join the Activity voice channel first"
            );
        }

        // Check existing session

        const active = this.sessions.get(guildId);

        if (
            active &&
            (
                active.target.instanceId !== instanceId ||
                active.target.channelId !== channelId
            )
        ) {
            throw new Error(
                "Bot is busy in another Activity"
            );
        }

        // Leave voice channel

        if (action === "VOICE_LEAVE") {
            if (active) {
                this.close(active);
            }

            return;
        }

        // Already connected or connecting

        if (active) {
            return;
        }

        // Validate voice channel

        const channel = guild.channels.cache.get(channelId);
        const me = guild.members.me;

        if (
            channel?.type !== ChannelType.GuildVoice ||
            !me
        ) {
            throw new Error(
                "Use a regular server voice channel"
            );
        }

        if (
            me.voice.channelId &&
            me.voice.channelId !== channelId
        ) {
            throw new Error(
                "Bot is already in another voice channel"
            );
        }

        // Validate permissions

        const flags = PermissionFlagsBits;

        if (!channel.permissionsFor(me).has([
            flags.ViewChannel,
            flags.Connect,
            flags.Speak
        ])) {
            throw new Error(
                "Bot needs View Channel, Connect and Speak"
            );
        }

        if (channel.full && !me.voice.channelId) {
            throw new Error("Voice channel is full");
        }

        if (usesAudioNode()) {
            const connection = new LavalinkVoice(guild, channelId, () => this.close(session), state => {
                if (this.sessions.get(guildId) === session) this.onMusic(instanceId, state);
            });
            const session: Session = { target, connection, music: connection.music, status: "connecting" };
            this.sessions.set(guildId, session);
            this.onChange(instanceId, "connecting");
            try {
                await connection.join(this.client.user.id);
                if (this.sessions.get(guildId) !== session) return;
                session.status = "ready";
                this.onChange(instanceId, "ready");
            } catch {
                this.close(session);
                throw new Error("Check the audio server, its password and Discord voice connectivity");
            }
            return;
        }

        // Create voice connection

        const connection = this.join({
            guildId,
            channelId,
            adapterCreator: guild.voiceAdapterCreator,
            selfDeaf: true,
            selfMute: false,
            group: this.client.user.id
        });

        // Create session

        const session: Session = {
            target,
            connection,
            status: "connecting"
        };

        this.sessions.set(guildId, session);

        // Connection error handling

        connection.on("error", () => {
            this.close(session);
        });

        // Connection state handling

        connection.on("stateChange", (_, next) => {
            if (
                next.status === VoiceConnectionStatus.Disconnected ||
                next.status === VoiceConnectionStatus.Destroyed ||
                connection.joinConfig.channelId !== channelId
            ) {
                this.close(session);
            }
        });

        this.onChange(instanceId, "connecting");

        // Wait for connection

        try {
            await entersState(
                connection,
                VoiceConnectionStatus.Ready,
                15000
            );

            if (this.sessions.get(guildId) !== session) {
                return;
            }

            session.status = "ready";

            this.onChange(instanceId, "ready");

        } catch {
            if (this.sessions.get(guildId) !== session) {
                return;
            }

            this.close(session);

            throw new Error(
                "Voice connection timed out. Check permissions and UDP."
            );
        }
    }
}
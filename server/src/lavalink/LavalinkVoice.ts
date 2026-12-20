import { debugLavalink, explainException } from "./diagnostics.js";
import type { Guild } from "discord.js";
import type { MusicState } from "@karaoke/shared";
import { connect, request } from "./node.js";
import { LavalinkPlayer } from "./LavalinkPlayer.js";

// Each guild owns its control socket. Closing it also ends the non-resumed session.
export class LavalinkVoice {
    private path?: string;
    private socket?: ReturnType<typeof connect>;
    private adapter?: ReturnType<Guild["voiceAdapterCreator"]>;
    private closed = false;
    private connected = false;
    private cancel?: () => void;
    readonly music: LavalinkPlayer;

    constructor(private readonly guild: Guild, private readonly channelId: string,
        private readonly disconnect: () => void, publish: (state: MusicState) => void) {
        this.music = new LavalinkPlayer(body => this.patch(body), publish);
    }

    private patch(body: object) {
        if (!this.path || this.closed) throw new Error("Lavalink offline");
        return request(this.path, "PATCH", body);
    }

    get ready() { return this.connected && !this.closed; }

    async join(userId: string) {
        const ws = this.socket = connect(userId);
        let token = "", endpoint = "", sessionId = "";
        const update = () => {
            if (token && endpoint && sessionId && !this.closed) {
                void this.patch({ voice: { token, endpoint, sessionId, channelId: this.channelId } })
                    .catch(() => this.disconnect());
            }
        };
        let timeout: NodeJS.Timeout | undefined;
        try {
            await new Promise<void>((resolve, reject) => {
                this.cancel = () => reject(new Error("Lavalink connection closed"));
                timeout = setTimeout(() => reject(new Error("Lavalink voice timeout")), 20000);
                ws.on("error", this.disconnect);
                ws.on("close", this.disconnect);
                ws.on("message", raw => {
                    if (this.closed) return;
                    try {
                        const msg = JSON.parse(raw.toString());
                        if (msg.op === "ready" && !this.path) {
                            this.path = "sessions/" + msg.sessionId + "/players/" + this.guild.id;
                            this.adapter = this.guild.voiceAdapterCreator({
                                onVoiceStateUpdate: data => {
                                    if (data.user_id !== userId) return;
                                    if (data.channel_id !== this.channelId) return this.disconnect();
                                    sessionId = data.session_id;
                                    update();
                                },
                                onVoiceServerUpdate: data => {
                                    token = data.token;
                                    endpoint = data.endpoint ?? "";
                                    update();
                                },
                                destroy: this.disconnect
                            });
                            if (!this.sendVoice(this.channelId)) this.disconnect();
                            return;
                        }
                        if (msg.guildId !== this.guild.id) return;
                        if (msg.op === "playerUpdate") {
                            if (msg.state.connected) {
                                this.connected = true;
                                resolve();
                            } else if (this.connected) return this.disconnect();
                            void this.music.event("playerUpdate", undefined, undefined, msg.state.position);
                        } else if (msg.op === "event") {
                            if (msg.type === "WebSocketClosedEvent") return this.disconnect();
                            if (msg.type === "TrackExceptionEvent") {
                                debugLavalink("TrackExceptionEvent: " + explainException(msg.exception));
                            } else if (msg.type === "TrackStuckEvent") {
                                debugLavalink("TrackStuckEvent");
                            } else if (msg.type === "TrackEndEvent" && msg.reason === "loadFailed") {
                                debugLavalink("TrackEndEvent: loadFailed");
                            }
                            void this.music.event(msg.type, msg.track?.userData?.key, msg.reason);
                        }
                    } catch { this.disconnect(); }
                });
            });
        } finally { clearTimeout(timeout); }
    }

    private sendVoice(channel_id: string | null) {
        return this.adapter?.sendPayload({ op: 4, d: {
            guild_id: this.guild.id, channel_id, self_deaf: true, self_mute: false
        } });
    }

    destroy() {
        if (this.closed) return;
        this.closed = true;
        this.cancel?.();
        this.music.destroy();
        this.sendVoice(null);
        this.adapter?.destroy();
        this.socket?.close();
    }
}

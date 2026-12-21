import { SongSchema } from "./Song.js";
import { z } from "zod";

// Server → Client

export const OnlineCountSchema = z.object({
    type: z.literal("ONLINE_COUNT"),
    count: z.number().int().nonnegative()
});

export const ChatMessageSchema = z.object({
    type: z.literal("MESSAGE"),
    senderId: z.string(),
    username: z.string(),
    message: z.string()
});

export const ConnectedSchema = z.object({
    type: z.literal("CONNECTED"),
    clientId: z.string().uuid(),
    viewer: z.boolean().optional(),
    localBot: z.boolean().optional()
});

export const ErrorMessageSchema = z.object({
    type: z.literal("ERROR"),
    message: z.string()
});

export const RoomStateSchema = z.object({
    type: z.literal("ROOM_STATE"),
    roomId: z.string(),
    members: z.array(z.string())
});

export const RoomLeftSchema = z.object({
    type: z.literal("ROOM_LEFT")
});

const QueueEntrySchema = z.object({
    coverUrl: z.string().nullable().optional(),
    entryId: z.string().uuid(),
    songId: z.string(),
    title: z.string(),
    artist: z.string(),
    addedBy: z.string()
});
export type QueueEntry = z.infer<typeof QueueEntrySchema>;

const MusicStateSchema = z.object({
    coverUrl: z.string().nullable().optional(),
    lyrics: z.object({
        status: z.enum(["loading", "synced", "missing", "error"]),
        index: z.number().int(),
        earlier: z.string().max(400).optional(),
        later: z.string().max(400).optional(),
        previous: z.string().max(400),
        current: z.string().max(400),
        next: z.string().max(400)
    }).optional(),
    type: z.literal("MUSIC_STATE"),
    title: z.string(),
    artist: z.string().optional(),
    songId: z.string().optional(),
    queue: z.array(QueueEntrySchema).max(20).optional(),
    durationMs: z.number().positive(),
    positionMs: z.number().nonnegative(),
    status: z.enum(["idle", "buffering", "playing", "paused"]),
    error: z.string().optional()
});
export type MusicState = z.infer<typeof MusicStateSchema>;

export const ServerMessageSchema = z.discriminatedUnion("type", [
    MusicStateSchema,
    z.object({
        type: z.literal("LOCAL_RESULTS"), requestId: z.number().int(),
        songs: SongSchema.array().max(20), failed: z.boolean()
    }),
    z.object({ type: z.literal("MUSIC_ERROR"), message: z.string() }),
    OnlineCountSchema,
    ChatMessageSchema,
    ConnectedSchema,
    ErrorMessageSchema,
    RoomStateSchema,
    RoomLeftSchema,

    z.object({
        type: z.literal("VOICE_STATE"),
        status: z.enum(["idle", "connecting", "ready"])
    }),

    z.object({
        type: z.literal("VOICE_ERROR"),
        message: z.string()
    })
]);

export type ServerMessage = z.infer<typeof ServerMessageSchema>;


// Client → Server

export const ChatCommandSchema = z.object({
    type: z.literal("CHAT"),
    message: z.string().trim().min(1).max(500)
});

export const JoinRoomSchema = z.object({
    type: z.literal("JOIN_ROOM"),
    roomId: z.string().trim().min(1).max(64)
});

export const LeaveRoomSchema = z.object({
    type: z.literal("LEAVE_ROOM")
});

const MusicActionSchema = z.enum(["PLAY", "PAUSE", "RESUME", "STOP"]);
export type MusicAction = z.infer<typeof MusicActionSchema>;

const addSong = z.object({ type: z.literal("QUEUE_ADD"), songId: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const removeSong = z.object({ type: z.literal("QUEUE_REMOVE"), entryId: z.string().uuid() }).strict();
const skipSong = z.object({ type: z.literal("QUEUE_SKIP") }).strict();
export type QueueCommand = z.infer<typeof addSong | typeof removeSong | typeof skipSong>;

export const ClientMessageSchema = z.discriminatedUnion("type", [
    addSong, removeSong, skipSong,
    z.object({
        type: z.literal("LOCAL_SEARCH"), requestId: z.number().int(),
        query: z.string().trim().max(1024)
    }).strict(),
    z.object({ type: z.literal("PLAY_SONG"), songId: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
    z.object({ type: z.literal("MUSIC"), action: MusicActionSchema }).strict(),
    z.object({
        type: z.literal("AUTH"),
        ticket: z.string().uuid()
    }),

    z.object({
        type: z.literal("GUEST")
    }),

    z.object({
        type: z.literal("VOICE_JOIN")
    }).strict(),

    z.object({
        type: z.literal("VOICE_LEAVE")
    }).strict(),

    ChatCommandSchema,
    JoinRoomSchema,
    LeaveRoomSchema
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

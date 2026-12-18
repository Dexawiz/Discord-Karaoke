# Discord Karaoke

A multiplayer karaoke project for Discord Activities, built with TypeScript, Vite, Express and WebSockets.

**Status · v2 in development** — The browser prototype supports independent rooms and live chat. Use it to test who receives each event before adding synchronized playback. Discord integration is in progress. Audio playback, synchronized lyrics and Discord sign-in are planned.

## Run locally

Use Node.js 24 and npm 11. The development environment uses Node.js 24.14.1 and npm 11.11.0. No Discord credentials, database or tunnel are required for browser testing.

### 1. Install and build the shared protocol

For a fresh checkout of the development branch, run the following in PowerShell.

```powershell
git clone --branch rewrite/v2 https://github.com/Dexawiz/Discord-Karaoke.git
Set-Location Discord-Karaoke
npm install
npm run build -w shared
```

Already working on the rewrite? Skip the clone and run the npm commands from the repository root. The shared workspace exports compiled JavaScript and type declarations from its dist directory. Build it before starting either application.

### 2. Start both processes

Open two terminals in the repository root. Keep both running.

**Terminal 1 · Express and WebSocket server**

```powershell
npm run dev -w server
```

**Terminal 2 · Vite client**

```powershell
npm run dev -w client
```

Open [the client](http://localhost:5173). Check [the API through Vite](http://localhost:5173/api/health). The response should include `"status": "ok"`. Stop each process with Ctrl+C.

When editing the shared protocol, run `npm run dev -w shared` in another terminal if the watch script is configured. Otherwise repeat the shared build after each change and restart the consumers.

## Test rooms in three tabs

1. Open the client in tabs A, B and C. With no other connections, each tab should show **Online: 3**.
2. Enter `room-1` in A and B and `room-2` in C. Click **Join room** in each tab.
3. Send a message from A. A and B should see it. C should receive no chat event.
4. Move B to `room-2`. A should show one member and B and C should show two. B's previous chat should clear.
5. Close C. B should show one member. Click **Leave room** in B. Sending a chat command without a room should produce an ERROR visible in the browser console.

The online counter tracks open connections. Each tab gets a new UUID. Room membership is separate from the global connection count.

## Architecture

| Workspace | Responsibility |
| --- | --- |
| client | Vanilla TypeScript UI, HTTP requests, WebSocket events and DOM updates |
| server | Node.js, Express routes, ws connections, command handling and room membership |
| shared | Zod schemas and inferred TypeScript types for both sides of the WebSocket protocol |

Vite serves the browser client on port 5173. It proxies HTTP requests under `/api` and WebSocket upgrades at `/ws` to the same Node.js server on port 3000.

| Entry point | What to change here |
| --- | --- |
| client/src/main.ts | Application startup and button handlers |
| client/src/api/ and client/src/ui/ | HTTP helpers and views for app status, rooms and chat |
| client/src/websocket/ | Connection lifecycle, outgoing commands and validated server events |
| server/src/index.ts and server/src/routes/ | Server startup and HTTP endpoints |
| server/src/websocket/ | Connection IDs, input validation, routing and broadcasting |
| server/src/rooms/Room.ts | Unique member IDs for one room |
| server/src/rooms/RoomManager.ts | Room lookup, switching and cleanup |
| shared/src/protocol.ts | Message schemas and types |

A connection can belong to one room at a time. Joining another room updates both groups. The server deletes empty rooms. Rooms live in memory and disappear on restart. Chat has no persistent history.

## API and WebSocket protocol

| HTTP request | Response |
| --- | --- |
| GET /api/health | Service status and identifier |
| GET /api/info | Application name, version and description |

The client opens `/ws` on the page host using ws for HTTP and wss for HTTPS. WebSocket messages are JSON text. Both sides validate incoming data with Zod.

| Direction | Type | Fields and behavior |
| --- | --- | --- |
| Client → Server | JOIN_ROOM | roomId, trimmed to 1–64 characters. Creates the room if needed |
| Client → Server | LEAVE_ROOM | Leaves the current room |
| Client → Server | CHAT | message, trimmed to 1–500 characters |
| Server → Client | CONNECTED | clientId assigned to this connection |
| Server → All | ONLINE_COUNT | count of open connections |
| Server → Room | ROOM_STATE | roomId and members, an array of connection IDs |
| Server → Room | MESSAGE | senderId assigned by the server and message text |
| Server → Client | ROOM_LEFT | Confirms departure |
| Server → Client | ERROR | message describing a rejected request |

Example commands, sent as separate WebSocket messages in order

```json
{"type":"JOIN_ROOM","roomId":"room-1"}
```

```json
{"type":"CHAT","message":"Can you see this in room-1?"}
```

## Discord development setup

**Integration in progress.** These steps describe the next development milestone. The current browser prototype uses manual room IDs. The SDK handshake must be wired into the client before testing launch inside Discord.

1. Enable **Developer Mode** in Discord under **User Settings → Advanced**.
2. In the [Developer Portal](https://discord.com/developers/applications), select the development app. Enable **User Install** and **Guild Install** under Installation. Add `https://127.0.0.1` to OAuth2 redirects for the embedded authorization flow.
3. For the SDK integration, install `npm install @discord/embedded-app-sdk -w client`. Use the new application's public ID in `client/.env.local` as `VITE_DISCORD_CLIENT_ID`. Initialize DiscordSDK and await ready() only when launched inside Discord. Keep the local browser path available. Never put a client secret or bot token in client code or VITE_ variables.
4. With the local app running, install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) and start a temporary public tunnel.

```powershell
cloudflared tunnel --url http://localhost:5173
```

5. Copy the generated hostname without the scheme. If Vite blocks the host, stop only Vite and restart it in the same PowerShell terminal after setting the exact hostname. Replace the example below.

```powershell
$env:__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = "example.trycloudflare.com"
npm run dev -w client -- --strictPort
```

6. In **Activities → URL Mappings**, set prefix `/` and target to the same hostname without https://. Save, then enable **Activities → Settings → Enable Activities**. Update the mapping and Vite hostname whenever the tunnel address changes.
7. Launch from the App Launcher in a test channel. Check the SDK ready event, HTTP status, WebSocket connection and a two-person chat in a manually selected room.

The tunnel makes the development app publicly reachable. Use test data only and stop the tunnel after testing. Room IDs do not authorize access. Keep the app in development until server-side identity and membership checks are implemented.

See [Discord's Activity tutorial](https://docs.discord.com/developers/activities/building-an-activity) and [Vite server options](https://vite.dev/config/server-options).

## Build and troubleshoot

Run builds from the repository root in dependency order.

```powershell
npm run build -w shared
npm run build -w server
npm run build -w client
```

These commands check the configured builds. Use the three-tab scenario above to verify runtime behavior. A deployed app also needs a server that serves the built client and routes HTTP and WebSocket traffic.

| Symptom | First check |
| --- | --- |
| Missing shared export | Rebuild shared and restart the client and server |
| HTTP fails through Vite | Check [Express directly](http://localhost:3000/api/health), then the /api proxy |
| HTTP works but chat fails | Inspect /ws in DevTools → Network → WS. Look for CONNECTED and ROOM_STATE |
| Client shows no messages | Join the same room in both tabs and check the console for ERROR |
| Room disappears after restart | Reload the page and rejoin. Automatic reconnection is planned |
| Discord shows a blank frame | Verify the tunnel URL, Vite host allowlist, SDK initialization and the new application ID |

## Next milestones

- Verify Discord launch and authenticate participants on the server.
- Bind rooms to verified Activity instances.
- Add a test track and per-room play, pause and seek state.
- Handle late joins, clock differences, playback drift and synchronized LRC lyrics.
- Add reconnection and automated room isolation tests.

## Project history

The rewrite lives on `rewrite/v2`. The original experiment is preserved on `legacy-prototype`.

Maintained by [Nazar Popovych](https://github.com/Dexawiz).

# Discord Karaoke

A Discord Activity for hosting karaoke nights in a voice channel. The goal is to control music from a shared interface, queue songs and follow the lyrics together.

**Development branch** · [rewrite/v2](https://github.com/Dexawiz/Discord-Karaoke/tree/rewrite/v2)  
**Current milestone** · Discord authentication, rooms and real-time chat work. Voice playback, music search, the queue and synced lyrics are planned.

## Try it locally

Use Node.js 24 and npm 11. Browser development works without Discord credentials, a database or a public tunnel.

### First setup

For a fresh checkout, run these commands in PowerShell.

```powershell
git clone --branch rewrite/v2 https://github.com/Dexawiz/Discord-Karaoke.git
Set-Location Discord-Karaoke
npm ci --include=dev --include=optional
npm run build -w shared
```

Already on the branch? Open the repository root in VS Code and run the two npm commands. The workspaces share one root lockfile. The shared package exports compiled files from `shared/dist`, so build it before starting the client or server.

### Daily development

Keep two terminals open at the repository root.

| Terminal | Command | Purpose |
| --- | --- | --- |
| 1 | `npm run dev:server` | Express and WebSocket on port 3000 |
| 2 | `npm run dev:client` | Vite on port 5173 |
| Optional | `npm run dev:shared` | Recompile protocol changes while editing shared types |

Open [localhost:5173](http://localhost:5173). Vite proxies `/api` and `/ws` to port 3000. [Check the server through Vite](http://localhost:5173/api/health) if the UI reports that the server is offline. Stop each process with Ctrl+C.

If you installed the optional local `.vscode/tasks.json`, use **Terminal → Run Build Task → Karaoke: start** instead of the two terminals. It builds shared first, then starts the server and Vite together. Stop them with **Tasks: Terminate Task**. The repository ignores local VS Code settings.

### Test rooms with three browser tabs

1. Open three tabs. Each tab gets a separate guest identity.
2. Join room `blue` in two tabs and room `green` in the third.
3. Send a message in `blue`. Only the two tabs in that room should receive it.
4. Close one of those tabs. The remaining tab should show one room member.

## Browser and Discord modes

| Feature | Local Vite in a browser | Inside Discord |
| --- | --- | --- |
| Identity | Guest per connection | Discord account verified by the backend |
| Room | Enter an ID manually | Automatically assigned by Activity instance |
| Online counter | Guest connections | Unique connected Discord accounts across rooms |
| Room counter | Members of the selected guest room | Unique accounts in the current Activity room |

A production build opened directly in a browser prompts you to open Discord. Use the Vite development server for guest testing. Set `NODE_ENV=production` on any public deployment to disable guest WebSocket access.

## Set up Discord

Use a test server where you have permission to install apps. Open the [Discord Developer Portal](https://discord.com/developers/applications) and select your application.

1. Under **Activities → Settings**, enable Activities and the Web platform.
2. Under **OAuth2 → Redirects**, add `https://127.0.0.1`. The Embedded App SDK handles the redirect.
3. Under **Installation**, enable Guild Install. Keep User Install enabled if you use it for the Activity. Select Discord Provided Link.
4. Under **Default Install Settings → Guild Install**, choose `applications.commands` and `bot`. For future voice playback, grant View Channels, Connect and Speak. Check any channel-specific permission overrides.
5. Save, copy the install link and choose **Add to Server**. Select your test server and authorize. The bot may appear offline. This branch uses its token for REST requests and does not start a Discord Gateway client.
6. After deploying, set **Activities → URL Mappings → Root Mapping** to prefix `/` and the public hostname of your web service. For this project's Render deployment the target is `discord-karaoke.onrender.com`. Use your own hostname for a fork, without a scheme or trailing slash. The same service handles the frontend, API and WebSocket.
7. Launch the Activity from a voice channel. Authorize the profile request and have a second participant join the same session. Both should see the same room and each other's chat messages.

See [Discord's Activity guide](https://docs.discord.com/developers/activities/building-an-activity) and [app installation guide](https://docs.discord.com/developers/quick-start/getting-started).

## Configuration

| Variable | Where | Value |
| --- | --- | --- |
| `VITE_DISCORD_CLIENT_ID` | Client build | Public application ID |
| `DISCORD_CLIENT_ID` | Server | Same application ID |
| `DISCORD_CLIENT_SECRET` | Server | OAuth2 client secret |
| `DISCORD_BOT_TOKEN` | Server | Bot token from the same application |
| `NODE_ENV` | Server | `production` for a public deployment |
| `PORT` | Server | Defaults to 3000. Render supplies its own port |

Keep secrets out of Git, logs and client code. Anything prefixed with `VITE_` can be included in the browser bundle.

For local Discord testing, put the public ID in `client/.env.local` and the three server credentials in `server/.env.local`. The default server script reads process variables. To load the file explicitly, replace the server terminal command with the following from the repository root.

```powershell
Set-Location server
node --env-file=.env.local --watch --import tsx src/index.ts
```

The optional VS Code task loads this file when present. Restart Vite after changing its environment. A Discord Activity mapped to Render continues to use Render while you edit local files. To test local code inside Discord, use a separate development application with a reachable HTTPS tunnel to Vite and allow only that tunnel hostname in the Vite configuration. The existing Vite config includes a project-specific development hostname. Replace it for your own tunnel.

## Build, test and deploy

Run from the root.

```powershell
npm run build
node --test server/test/activity.test.mjs
```

The build compiles shared, server and client in order. The integration test starts a local HTTP/WebSocket server and mocks Discord API responses. It covers duplicate connections, ticket reuse, membership checks, room isolation, sender identity and guest access. Live Discord authorization and voice playback are outside the test.

For Render, create a **Web Service** with these settings.

| Setting | Value |
| --- | --- |
| Branch | `rewrite/v2` |
| Root directory | Leave empty |
| Node | `NODE_VERSION=24.14.1` or a compatible Node 24 release |
| Build command | `npm ci --include=dev --include=optional && npm run build` |
| Start command | `npm start` |
| Health check | `/api/health` |

Set the environment variables above before building. Run one instance while rooms and tickets live in memory. Express serves `client/dist` and the API over the same HTTP server as `/ws`. Restarting clears room state and outstanding tickets.

## How a session works

1. The client requests the Discord `identify` scope and sends the authorization code and Activity instance ID to `POST /api/auth/discord`.
2. The server exchanges the code, retrieves the profile and issues a single-use ticket valid for 60 seconds. The client authenticates the SDK with the returned access token.
3. The client sends the ticket in its first WebSocket message. The backend checks membership with Discord before joining the socket to the Activity room.
4. Messages go only to connections in the same room. Each socket has a UUID, so closing one tab leaves other connections for that account intact.

| Workspace | Main entry points |
| --- | --- |
| `client` | `src/main.ts`, Discord SDK helpers, HTTP requests, views and WebSocket handlers |
| `server` | `src/index.ts`, Express routes, membership checks, room management and messaging |
| `shared` | `src/protocol.ts` defines Zod schemas and inferred TypeScript types |

| Interface | Purpose |
| --- | --- |
| `GET /api/health` | Check service availability |
| `GET /api/info` | Read application metadata |
| `POST /api/auth/discord` | Exchange a Discord code and request a ticket |
| `/ws` | Authenticate, join rooms, exchange chat and receive presence updates |

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Cannot resolve `@karaoke/shared` | Run `npm run build -w shared` and restart both development processes. |
| Vite reports a proxy error | Confirm the API responds at [localhost:3000/api/health](http://localhost:3000/api/health). |
| Browser mode in a normal tab | Expected during Vite development. Launch inside Discord to test OAuth. |
| Discord login fails | Check the response status of `POST /api/auth/discord`, the deployed branch and the four Discord variables. Never post token values. |
| Login succeeds but the socket closes | Check server logs for Activity lookup failures and confirm the bot token belongs to the same application. |
| Bot is installed but silent | Voice connection and playback are the next development milestone. |

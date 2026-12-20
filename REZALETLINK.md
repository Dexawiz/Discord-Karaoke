# RezaletLink for Discord Karaoke

Use Node 24.14.1+ and the project dependencies. In server/.env.local set:

```dotenv
AUDIO_ENGINE=rezaletlink
YOUTUBE_ENABLED=true
```

Keep your existing Discord variables. Turn off YOUTUBE_ENABLED for a local-only catalog.
Run one bot at a time. Stop test-rezalet.mjs before starting this version.

```powershell
npm run build
npm run dev:music -- --check
npm run dev:music
```

The check tests the audio API, demo.ogg and WebSocket without signing into Discord.
For the interactive session join a voice channel with your DEV_USER_ID account.
Try "search Night Tram", "play 1", "now", "queue 1", "skip", "leave".
List and local: searches remain local. Titles of two or more characters are also
sent to the external provider if enabled. Use yt: for external results only.
Paste a supported video URL after search. Use content you have permission to stream.

For the Activity backend run npm run dev:server instead of dev:music.
Use npm run dev:client in another terminal for the local web UI.
The deployed Discord Activity uses its configured remote backend.

## Runtime

On x64 Windows and Linux, managed mode uses curl and tar, checks the SHA-256 of
the official 1.8.0 archive, and reuses a verified archive from the OS temporary
folder. A temporary config binds to 127.0.0.1:2334 with a random password.
Only server/assets/music is configured for local playback. The child process
does not receive the bot token via environment variables. No binary is committed.
For external nodes set REZALET_URL and REZALET_PASSWORD on the server and
REZALET_MUSIC_DIR to the corresponding absolute folder on the audio host.
Use a trusted private network or HTTPS. Do not expose the audio port publicly.

Switch AUDIO_ENGINE to lavalink to use the original LAVALINK_URL and
LAVALINK_PASSWORD. The normal backend defaults to local when the engine is unset.
The interactive music command defaults to Lavalink unless RezaletLink is selected.

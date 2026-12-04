# Bedrock AFK Bot

A Node.js bot that keeps a player connected to a Minecraft **Bedrock Edition** server 24/7.
Built on [bedrock-protocol](https://github.com/PrismarineJS/bedrock-protocol).

## Features
- Auto-reconnect with exponential backoff and connection timeout
- Periodic chat messages
- Periodic arm swing (activity)
- Optional random leave/rejoin cycles
- Web dashboard (`/`, `/health`, `/logs`, `/ping`) and Render keep-alive self-ping

## Quick start
```bash
git clone <your-repo-url>
cd bedrock-afk-bot
npm install
npm start
```

## Configuration (`settings.json`)
| Key | Description |
| --- | --- |
| `server.ip` / `server.port` | Your server (Bedrock default port: 19132, UDP) |
| `server.version` | Closest version supported by bedrock-protocol, e.g. `1.19.80`. Remove it to auto-detect |
| `bot-account.offline` | `true` if the server does not require Xbox login |
| `utils.chat-messages` | Messages and delay (seconds) |
| `utils.swing-arm` | Arm swing interval (ms) |
| `utils.leave-rejoin` | Optional random leave/rejoin (min/max stay in ms) |

## Deploy
Works on any Node.js host. On Render set the start command to `npm start`; `RENDER_EXTERNAL_URL` is detected automatically for keep-alive.

## Notes
- Bedrock uses UDP. Make sure your host allows outbound UDP.
- Only use it on servers where bots are allowed.
- Commit the generated `package-lock.json` after your first `npm install`.

## License
MIT

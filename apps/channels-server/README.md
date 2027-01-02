# channels-server

Bun runtime wrapper for the `ChannelServer` from `@convoform/channels`. Receives webhooks from external channels (Telegram, WhatsApp, etc.) and routes them through the channel adapter → conversation handler pipeline.

> **Note:** All business logic lives in `@convoform/channels`. This app is a thin Bun bootstrap (~50 lines) that adds in-memory session management and periodic cleanup.

## Routes

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/healthcheck` | Health check |
| `POST` | `/webhook/telegram/:botId` | Receive Telegram updates (keyed by bot ID) |
| `POST` | `/setup/telegram` | Register webhook URL with Telegram (web app only) |
| `POST` | `/teardown/telegram` | Deregister webhook URL from Telegram (web app only) |

`/setup/telegram` and `/teardown/telegram` answer `401` unless the request has an `Authorization: Bearer <secret>` header. The secret is derived from `INTERNAL_EMAIL_API_SECRET`, see the command below.

## Architecture

```
Telegram → POST /webhook/telegram/:botId
            │
            ▼
     ChannelServer.handleRequest()  ← from @convoform/channels
            │
            ├── getTelegramAdapter()  (DB lookup + decrypt + cache)
            ├── TelegramAdapter.verifyWebhook()
            ├── TelegramAdapter.parseIncoming()
            ├── ChannelConversationHandler.handleMessage()
            │   ├── SessionManager (InMemorySessionManager for Bun)
            │   ├── CoreService (AI conversation engine)
            │   └── Database (create/update conversation)
            └── TelegramAdapter.sendMessage() → Telegram Bot API
```

## Running

```bash
# Development (with hot reload)
bun run dev

# Or from the monorepo root
bun run --filter channels-server dev:turbo
```

Default port: `4001` (configurable via `CHANNELS_SERVER_PORT` env var).

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `CHANNELS_SERVER_PORT` | No | Server port (default: `4001`) |
| `ENCRYPTION_KEY` | Yes | Key for decrypting stored bot tokens |
| `INTERNAL_EMAIL_API_SECRET` | Yes | Lets the web app set up and tear down bots. Must match the web app, or bots can't be connected or switched |
| `BETTER_AUTH_SECRET` | Yes | Same value as the web app. The server doesn't start without it |
| `NEXT_PUBLIC_APP_URL` | Yes | Public address of the web app, used in links sent to respondents |
| `INTERNAL_APP_URL` | No | Where this server reaches the web app, if not at `NEXT_PUBLIC_APP_URL` (`http://web:3000` in Docker) |
| `AI_API_KEY` | Yes | API key for the default AI model |
| `CONVERSATION_MODEL` | Yes | Default AI model as `provider:model`, same as the web app |
| `AI_CREDENTIALS_MASTER_KEY` | No | Decrypts organization AI keys (BYOK). Must match the web app |
| `AI_CREDENTIALS_MASTER_KEY_VERSION` | No | Current master key version (default: `1`) |
| `AI_CREDENTIALS_MASTER_KEY_V<n>` | No | Older master keys, kept until every record is re-wrapped |
| `DATABASE_URL` | Yes | PostgreSQL connection string (inherited from `@convoform/db`) |

## Deploying on Other Runtimes

This app uses `InMemorySessionManager` with `Bun.serve()`. To deploy on a different runtime (e.g., Vercel serverless), create a new app that uses `DbSessionManager` instead:

```ts
import { ChannelServer, DbSessionManager, buildChannelServerOperations } from "@convoform/channels";

const server = new ChannelServer({
  sessionManager: new DbSessionManager(),
  encryptionKey: process.env.ENCRYPTION_KEY ?? "",
  operations: buildChannelServerOperations(),
  controlSecret: process.env.INTERNAL_EMAIL_API_SECRET,
});

// Vercel / Next.js API route
export async function POST(req: Request) {
  return server.handleRequest(req);
}
```

See `packages/channels/README.md` for more details on the runtime-agnostic architecture.

## Local Development with ngrok

```bash
# Terminal 1: Start the server
bun run dev

# Terminal 2: Expose to the internet
ngrok http 4001

# Terminal 3: Register the webhook
CONTROL_SECRET=$(printf 'convoform:channel-control' | openssl dgst -sha256 -hmac "$INTERNAL_EMAIL_API_SECRET" | awk '{print $NF}')
curl -X POST http://localhost:4001/setup/telegram \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $CONTROL_SECRET" \
  -d '{"channelIdentifier": "YOUR_BOT_ID", "webhookBaseUrl": "https://xxxx.ngrok.io"}'
```

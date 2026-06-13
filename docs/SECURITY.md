# Security

## Secrets

| Variable | Purpose |
|----------|---------|
| `KAJABI_WEBHOOK_SECRET` | Shared secret header verification (v1 testing / some setups) |
| `KAJABI_SIGNATURE_SECRET` | HMAC signature verification if Kajabi provides signed payloads |
| `REDACTION_SALT` | Salt for SHA-256 email hashing — **required** |

Rules:

- Store secrets in `.env` / host env — never git, never Dropbox public docs
- Rotate webhook secrets if exposed
- Production **must** configure at least one verification strategy

Development bypass: if `NODE_ENV=development` and no secrets are set, webhooks are accepted with a logged warning. **Disable this in production.**

## Raw payload policy

| Location | Contents | Git |
|----------|----------|-----|
| `raw_events/private/` | Full webhook JSON + headers | Ignored |
| `processed_events/` | Canonical mapped events (redacted) | Ignored |
| `connector_sync/kajabi/` | Sanitized status summaries | Ignored by default |

Never commit raw contact data. Never paste raw payloads into AI prompts or CANONICAL exports.

## Redaction

- Emails → salted SHA-256 hash + domain only in canonical/sync output
- Sensitive keys (`email`, `phone`, `address`, `token`, etc.) → `[redacted]` in debug redaction helper
- Connector recent-events list excludes raw PII

## Idempotency

Key = `sha256(event_type + event_id + occurred_at)`

Duplicate deliveries return `200` with `{ duplicate: true }` and do not double-count events.

## Verification strategies

Pluggable verifier supports:

1. **HMAC** — `x-kajabi-signature` (or alias headers) when `KAJABI_SIGNATURE_SECRET` is set
2. **Shared secret** — `x-kajabi-webhook-secret`, `x-webhook-secret`, or `Authorization: Bearer`
3. **None** — rejected in production

## AI / MCP lane

Kajabi MCP may have write capabilities depending on permissions. Keep MCP **separate** from this webhook service. Do not give autonomous agents access to raw webhook storage.

## Drain / log forwarding (future)

If forwarding logs to external observability:

- Verify `x-vercel-signature` (or provider equivalent) against **raw body**
- Store drain signing secrets in env (e.g. `DRAIN_SECRET`)
- Do not forward raw webhook bodies to third parties without contract review

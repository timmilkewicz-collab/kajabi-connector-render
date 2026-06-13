# Architecture

## Purpose

`kajabi-connector` is a **boundary service**. It receives Kajabi webhook events, verifies them, stores raw payloads privately, normalizes supported events into a canonical schema, and publishes **sanitized** connector snapshots for downstream visibility.

It is **not** the system of record for commerce or content — Kajabi remains authoritative for offers, courses, and payments.

## Two lanes (do not merge)

### Lane 1 — Durable automation (this repo)

```text
Kajabi → webhook → kajabi-connector → normalize → connector_sync/kajabi/*
```

Stable, auditable, read-only in v1.

### Lane 2 — AI operator (separate)

```text
Cursor / ChatGPT / Claude → Kajabi MCP → inspect / draft Kajabi objects
```

Use MCP for operator workflows. Do **not** route MCP writes through this connector in v1.

## Boundaries

### Owns

- Webhook receiver and verification
- Raw event storage (local, private, gitignored)
- Event normalization and redaction
- Connector status snapshots

### Does not own

- FieldPulse / Goliath runtime
- CANONICAL governance docs
- Base44 UI logic
- Firebase `connector_sync` publishing (future integration)
- Secrets, raw payloads in git or public Dropbox paths

## Data flow

```text
POST /webhooks/kajabi
  ├─ verify (shared secret or HMAC)
  ├─ idempotency check (event_type + event_id + occurred_at)
  ├─ write raw_events/private/*.json
  ├─ map → CanonicalEvent (redacted contact, commerce summary)
  ├─ write processed_events/*.json
  └─ update connector_sync/kajabi/{status,health,recent-events}.json
```

## Migration phases

| Phase | Scope |
|-------|--------|
| 0 | Project card in CANONICAL — no deploy |
| 1 | Read-only webhook capture (this v1) |
| 2 | Mapping layer + tests |
| 3 | Connector sync snapshots |
| 4 | AI council read access to docs + sanitized status only |
| 5 | Kajabi MCP operator lane (separate) |
| 6 | Controlled write-back (API/MCP/Zapier fallback) |

## Output contracts

### Canonical event (processed store)

Redacted normalized event — see `docs/EVENT_MAP.md`.

### Connector status (public-safe snapshot)

```json
{
  "connector_id": "kajabi",
  "status": "healthy",
  "last_event_at": "2026-06-11T00:00:00Z",
  "last_event_type": "payment_succeeded",
  "event_counts": { "payment_succeeded": 3 },
  "warnings": [],
  "updated_at": "2026-06-11T00:00:01Z"
}
```

## Future extraction

When patterns repeat across connectors, consider shared packages:

- `@canonical/types`
- `@canonical/redaction`
- `@canonical/connector-sync`
- `@canonical/idempotency`

Do not extract on day one.

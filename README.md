# kajabi-connector

Read-only boundary service between **Kajabi webhooks** and the CANONICAL / FieldPulse / Base44 connector layer.

## What it does (v1)

- Accepts Kajabi webhook POSTs at `POST /webhooks/kajabi`
- Verifies requests via shared secret or HMAC signature headers
- Stores **raw** payloads locally in a gitignored private folder
- Maps supported events into a **canonical, redacted** schema
- Writes **sanitized** connector snapshots to `connector_sync/kajabi/`
- Exposes `GET /health` and `GET /status`

## What it does not do (v1)

- No writes back to Kajabi (API or MCP)
- No Zapier/Make automation
- No direct writes into Dropbox CANONICAL spine, Git repos, or live app databases
- No raw contact payloads in connector sync output

## Quick start

```bash
cd kajabi-connector
cp .env.example .env
# Edit .env — set REDACTION_SALT and KAJABI_WEBHOOK_SECRET

npm install
npm run dev
```

Service listens on `http://localhost:8787` by default.

### Test a webhook locally

```bash
curl -X POST http://localhost:8787/webhooks/kajabi \
  -H "Content-Type: application/json" \
  -H "x-kajabi-webhook-secret: YOUR_SECRET" \
  --data @tests/fixtures/purchase.json
```

Then check:

```bash
curl http://localhost:8787/status
curl http://localhost:8787/health
```

Sanitized snapshots land in `connector_sync/kajabi/status.json` (gitignored until you choose to publish summaries elsewhere).

## Supported events

| Kajabi event | Mapped canonical type |
|--------------|----------------------|
| `purchase` | `purchase` |
| `payment_succeeded` | `payment_succeeded` |
| `order_created` | `order_created` |
| `form_submission` | `form_submission` |
| `tag_added` | `tag_added` |
| `tag_removed` | `tag_removed` |

Unknown events are logged safely, counted as warnings, and do not crash the service.

## Project layout

See `docs/ARCHITECTURE.md` for boundaries, lanes (automation vs Kajabi MCP operator), and migration phases.

## Tests

```bash
npm test
```

## Production deploy (Render — no Firebase Blaze)

See [`docs/DEPLOY.md`](docs/DEPLOY.md). Summary:

1. Deploy to Render (`render.yaml` included)
2. Set `FIRESTORE_SYNC_ENABLED=true` + `FIREBASE_SERVICE_ACCOUNT_JSON`
3. Kajabi webhook → `https://<service>.onrender.com/webhooks/kajabi`
4. Osiris reads `connector_sync/kajabi-connector` from Firestore (Spark OK)

## Deployment notes

- Bind `0.0.0.0` and use Render's `PORT` in production
- Never commit `.env`, service account JSON, `raw_events/`, or private payloads

## Related systems

| System | Relationship |
|--------|----------------|
| CANONICAL | Receives sanitized connector snapshots only |
| FieldPulse / Osiris | Reads connector status via sync layer |
| Base44 | UI visibility — not webhook ingress |
| Kajabi MCP | Separate AI operator lane — not this service |

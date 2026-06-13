# Runbook

## Local smoke test

1. Copy env:

   ```bash
   cp .env.example .env
   ```

2. Set in `.env`:

   ```env
   REDACTION_SALT=local-dev-salt-change-me
   KAJABI_WEBHOOK_SECRET=dev-secret
   PORT=8787
   ```

3. Start service:

   ```bash
   npm install
   npm run dev
   ```

4. Send sample purchase webhook:

   ```bash
   curl -s -X POST http://localhost:8787/webhooks/kajabi \
     -H "Content-Type: application/json" \
     -H "x-kajabi-webhook-secret: dev-secret" \
     --data @tests/fixtures/purchase.json | jq
   ```

5. Verify outputs:

   ```bash
   curl -s http://localhost:8787/status | jq
   curl -s http://localhost:8787/health | jq
   ls raw_events/private
   ls processed_events
   cat connector_sync/kajabi/status.json
   ```

Expected:

- HTTP 200 from webhook
- `status.json` shows `last_event_type: "purchase"`
- Raw file exists under `raw_events/private/`
- Processed file contains hashed email, not plaintext

## Duplicate delivery test

Run the same `curl` twice. Second response should include `"duplicate": true` and event counts should not increment twice.

## Unknown event test

```bash
curl -s -X POST http://localhost:8787/webhooks/kajabi \
  -H "Content-Type: application/json" \
  -H "x-kajabi-webhook-secret: dev-secret" \
  -d '{"event":"assessment_completed","id":"x1"}' | jq
```

Service stays healthy; `status.json` warnings may list unhandled type.

## Kajabi dashboard setup (when ready)

1. Kajabi → Settings → Webhooks
2. URL: `https://<your-host>/webhooks/kajabi`
3. Select events: purchase, payment_succeeded, order_created, form_submission, tag_added, tag_removed
4. Configure shared secret to match `KAJABI_WEBHOOK_SECRET`
5. Send test webhook from Kajabi UI
6. Confirm `/health` shows `verification_configured: true`

## Troubleshooting

| Symptom | Check |
|---------|--------|
| 401 Unauthorized | Secret header mismatch; verify env and Kajabi webhook config |
| No raw files | Filesystem permissions on `raw_events/private` |
| Empty status | Webhook returned duplicate or failed before flush |
| Wrong amount_cents | Source field uses dollars vs cents — adjust mapper or fixture |

## Production checklist

- [ ] HTTPS termination in front of service
- [ ] `NODE_ENV=production`
- [ ] `KAJABI_WEBHOOK_SECRET` or `KAJABI_SIGNATURE_SECRET` set
- [ ] Strong `REDACTION_SALT`
- [ ] `raw_events/`, `processed_events/`, `connector_sync/` not synced to public storage
- [ ] Log aggregation configured (no raw PII in logs)

## Rollback

v1 is read-only. Rollback = stop service or revert deploy. Raw and processed files remain local for audit; no downstream writes to undo.

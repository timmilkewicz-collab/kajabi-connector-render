# Deploy — Kajabi Connector on Render (no Blaze)

Production webhook runs on **Render**, not Firebase Cloud Functions. Osiris still reads `connector_sync/kajabi-connector` in Firestore (Spark plan is fine for Firestore + Auth).

## Architecture

```text
Kajabi → https://kajabi-connector.onrender.com/webhooks/kajabi
       → kajabi-connector (Render)
       → Firestore Admin SDK
           ├─ _connector_internal/kajabi/{raw,processed,seen}  (functions/client deny)
           └─ connector_sync/kajabi-connector                  (Osiris card)
```

## 1. Firebase service account (Firestore only — not Cloud Functions)

1. Google Cloud Console → IAM → Service Accounts → create `kajabi-connector-render`
2. Role: **Cloud Datastore User** (or Firebase Admin SDK Administrator Service Agent)
3. Create JSON key → keep private
4. Paste full JSON into Render env `FIREBASE_SERVICE_ACCOUNT_JSON` (single line is fine)

You do **not** need Blaze for this. Firestore client writes use the Admin SDK from Render.

## 2. Render deploy

### Option A — Blueprint

1. Push `kajabi-connector` to a private GitHub repo
2. Render Dashboard → **New** → **Blueprint** → connect repo
3. Uses [`render.yaml`](../render.yaml) in repo root

### Option B — Manual web service

| Setting | Value |
|---------|--------|
| Runtime | Node |
| Build | `npm install && npm run build` |
| Start | `npm start` |
| Health check | `/health` |

### Required environment variables

| Variable | Notes |
|----------|--------|
| `REDACTION_SALT` | Long random string (8+ chars) |
| `KAJABI_WEBHOOK_SECRET` | Matches Kajabi webhook config |
| `FIRESTORE_SYNC_ENABLED` | `true` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Full service account JSON |
| `FIREBASE_PROJECT_ID` | `osiris-rising` |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` (Render sets `PORT` automatically) |

## 3. Kajabi dashboard

Webhook URL:

```text
https://<your-service>.onrender.com/webhooks/kajabi
```

Events: `purchase`, `payment_succeeded`, `order_created`, `form_submission`, `tag_added`, `tag_removed`

Shared secret header must match `KAJABI_WEBHOOK_SECRET`.

## 4. Verify

```bash
curl https://<your-service>.onrender.com/health
curl https://<your-service>.onrender.com/status
```

Send Kajabi test webhook → open Osiris → HOQS → **Kajabi Connector** (updates via Firestore stream).

## Local dev (filesystem mode)

```bash
cp .env.example .env
# FIRESTORE_SYNC_ENABLED=false (default)
npm run dev
```

## Firebase Functions path (optional / deferred)

`osirisKajabiWebhook` in osiris-rising-app exists but **requires Blaze**. Do not deploy unless you upgrade. Render is the recommended production ingress.

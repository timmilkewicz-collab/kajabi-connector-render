import express from "express";
import { join } from "node:path";
import { loadEnv } from "../config/env.js";
import { ConnectorSyncWriter } from "../integrations/connectorSync.js";
import { RawEventStore } from "../storage/rawEventStore.js";
import { ProcessedEventStore } from "../storage/processedEventStore.js";
import { IdempotencyStore } from "../security/idempotency.js";
import { createKajabiWebhookRouter } from "./routes/kajabi-webhooks.js";
import { createHealthRouter } from "./routes/health.js";
import { isFirestoreSyncConfigured } from "../adapters/firestore/client.js";

export function createApp() {
  const env = loadEnv();
  const projectRoot = process.cwd();

  const verificationConfigured = Boolean(
    env.KAJABI_WEBHOOK_SECRET || env.KAJABI_SIGNATURE_SECRET,
  );

  const connectorSync = new ConnectorSyncWriter(
    join(projectRoot, env.CONNECTOR_SYNC_DIR),
    verificationConfigured,
  );

  const idempotency = new IdempotencyStore();
  const rawStore = new RawEventStore(join(projectRoot, env.RAW_EVENTS_DIR));
  const processedStore = new ProcessedEventStore(
    join(projectRoot, env.PROCESSED_EVENTS_DIR),
  );

  const app = express();

  app.use(
    "/webhooks",
    express.raw({ type: "*/*", limit: "1mb" }),
    createKajabiWebhookRouter({
      env,
      rawStore,
      processedStore,
      connectorSync,
      idempotency,
    }),
  );

  app.use(express.json({ limit: "1mb" }));

  app.use(
    createHealthRouter({
      env,
      connectorSync,
      idempotency,
    }),
  );

  app.get("/", (_req, res) => {
    res.json({
      service: "kajabi-connector",
      version: "0.1.0",
      mode: "read-only",
      endpoints: ["/health", "/status", "POST /webhooks/kajabi"],
    });
  });

  return { app, env, connectorSync, idempotency };
}

const isDirectRun = process.argv[1]?.includes("app.ts") ||
  process.argv[1]?.includes("app.js");

if (isDirectRun) {
  const { app, env } = createApp();
  const host = process.env.HOST ?? "0.0.0.0";
  app.listen(env.PORT, host, () => {
    console.log(
      JSON.stringify({
        level: "info",
        msg: "kajabi-connector listening",
        port: env.PORT,
        host,
        nodeEnv: env.NODE_ENV,
        firestoreSync: isFirestoreSyncConfigured(env),
      }),
    );
  });
}

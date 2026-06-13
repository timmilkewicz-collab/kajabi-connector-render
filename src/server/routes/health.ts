import type { Request, Response, Router } from "express";
import { Router as createRouter } from "express";
import type { Env } from "../../config/env.js";
import {
  getFirestoreClient,
  isFirestoreSyncConfigured,
} from "../../adapters/firestore/client.js";
import { readConnectorSyncHealth } from "../../adapters/firestore/webhookProcessor.js";
import type { ConnectorSyncWriter } from "../../integrations/connectorSync.js";
import type { IdempotencyStore } from "../../security/idempotency.js";

export interface HealthDeps {
  env: Env;
  connectorSync: ConnectorSyncWriter;
  idempotency: IdempotencyStore;
}

export function createHealthRouter(deps: HealthDeps): Router {
  const router = createRouter();

  router.get("/health", async (_req: Request, res: Response) => {
    if (isFirestoreSyncConfigured(deps.env)) {
      try {
        const db = getFirestoreClient(deps.env);
        const health = await readConnectorSyncHealth(db);
        res.status(health.ok ? 200 : 503).json({
          ...health,
          firestore_sync: true,
          uptime_seconds: Math.floor(process.uptime()),
        });
        return;
      } catch (error) {
        res.status(503).json({
          ok: false,
          error:
            error instanceof Error ? error.message : "Firestore health read failed",
        });
        return;
      }
    }

    const health = deps.connectorSync.getHealth(deps.idempotency.size);
    res.status(health.ok ? 200 : 503).json(health);
  });

  router.get("/status", async (_req: Request, res: Response) => {
    if (isFirestoreSyncConfigured(deps.env)) {
      try {
        const db = getFirestoreClient(deps.env);
        const snap = await db.collection("connector_sync").doc("kajabi-connector").get();
        res.status(200).json(snap.data() ?? { status: "not-configured" });
        return;
      } catch (error) {
        res.status(503).json({
          ok: false,
          error:
            error instanceof Error ? error.message : "Firestore status read failed",
        });
        return;
      }
    }

    res.status(200).json(deps.connectorSync.getStatus());
  });

  return router;
}

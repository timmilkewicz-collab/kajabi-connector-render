import type { Request, Response, Router } from "express";
import { Router as createRouter } from "express";
import type { Env } from "../../config/env.js";
import {
  getFirestoreClient,
  isFirestoreSyncConfigured,
} from "../../adapters/firestore/client.js";
import { processKajabiWebhookForFirestore } from "../../adapters/firestore/webhookProcessor.js";
import { processKajabiWebhook } from "../../handlers/processKajabiWebhook.js";
import type { ConnectorSyncWriter } from "../../integrations/connectorSync.js";
import type { ProcessedEventStore } from "../../storage/processedEventStore.js";
import type { RawEventStore } from "../../storage/rawEventStore.js";
import type { IdempotencyStore } from "../../security/idempotency.js";

export interface WebhookDeps {
  env: Env;
  rawStore: RawEventStore;
  processedStore: ProcessedEventStore;
  connectorSync: ConnectorSyncWriter;
  idempotency: IdempotencyStore;
}

function firstString(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.find((candidate): candidate is string => typeof candidate === "string");
  }

  return undefined;
}

export function headersWithQuerySecret(
  headers: Request["headers"],
  query: Request["query"],
): Request["headers"] {
  const querySecret =
    firstString(query.secret) ?? firstString(query.webhook_secret);

  if (!querySecret) {
    return headers;
  }

  return {
    ...headers,
    "x-webhook-secret": querySecret,
  };
}

export function createKajabiWebhookRouter(deps: WebhookDeps): Router {
  const router = createRouter();
  const useFirestore = isFirestoreSyncConfigured(deps.env);

  router.post("/kajabi", async (req: Request, res: Response) => {
    const webhookHeaders = headersWithQuerySecret(req.headers, req.query);
    const rawBody =
      typeof req.body === "string"
        ? req.body
        : Buffer.isBuffer(req.body)
          ? req.body.toString("utf8")
          : JSON.stringify(req.body ?? {});

    if (useFirestore) {
      try {
        const db = getFirestoreClient(deps.env);
        const result = await processKajabiWebhookForFirestore(db, {
          rawBody,
          headers: webhookHeaders,
          env: deps.env,
        });
        res.status(result.status).json(result.body);
      } catch (error) {
        res.status(500).json({
          ok: false,
          error:
            error instanceof Error
              ? error.message
              : "Firestore webhook processing failed",
        });
      }
      return;
    }

    const result = await processKajabiWebhook({
      rawBody,
      headers: webhookHeaders,
      env: deps.env,
      rawStore: deps.rawStore,
      processedStore: deps.processedStore,
      connectorSync: deps.connectorSync,
      idempotency: deps.idempotency,
    });

    res.status(result.status).json(result.body);
  });

  return router;
}

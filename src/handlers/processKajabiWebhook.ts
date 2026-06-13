import type { Env } from "../config/env.js";
import {
  extractEventId,
  extractEventType,
  extractOccurredAt,
  type KajabiWebhookPayload,
} from "../kajabi/eventTypes.js";
import { verifyKajabiWebhookOrDevBypass } from "../kajabi/verifyKajabiWebhook.js";
import { mapKajabiEvent } from "../mapping/mapPurchase.js";
import { buildIdempotencyKey } from "../security/idempotency.js";
import type {
  IConnectorSyncWriter,
  IIdempotencyStore,
  IProcessedEventStore,
  IRawEventStore,
} from "../storage/types.js";

export interface ProcessKajabiWebhookInput {
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
  env: Env;
  rawStore: IRawEventStore;
  processedStore: IProcessedEventStore;
  connectorSync: IConnectorSyncWriter;
  idempotency: IIdempotencyStore;
}

export type ProcessKajabiWebhookResult =
  | {
      ok: true;
      status: 200;
      body: {
        ok: true;
        duplicate?: true;
        event_type: string;
        mapped: string | null;
        idempotency_key: string;
      };
    }
  | {
      ok: false;
      status: 400 | 401;
      body: { ok: false; error: string };
    };

function normalizeHeaders(
  headers: Record<string, string | string[] | undefined>,
): Record<string, string> {
  const output: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === "string") {
      output[key] = value;
    } else if (Array.isArray(value) && value[0]) {
      output[key] = value[0];
    }
  }
  return output;
}

export async function processKajabiWebhook(
  input: ProcessKajabiWebhookInput,
): Promise<ProcessKajabiWebhookResult> {
  const { rawBody, headers, env, rawStore, processedStore, connectorSync, idempotency } =
    input;

  let payload: KajabiWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as KajabiWebhookPayload;
  } catch {
    return {
      ok: false,
      status: 400,
      body: { ok: false, error: "Invalid JSON payload" },
    };
  }

  const verification = verifyKajabiWebhookOrDevBypass({
    rawBody,
    headers,
    sharedSecret: env.KAJABI_WEBHOOK_SECRET,
    signatureSecret: env.KAJABI_SIGNATURE_SECRET,
    allowUnverifiedInDev: true,
    nodeEnv: env.NODE_ENV,
  });

  if (!verification.ok) {
    return {
      ok: false,
      status: 401,
      body: {
        ok: false,
        error: verification.reason ?? "Webhook verification failed",
      },
    };
  }

  const eventType = extractEventType(payload);
  const eventId = extractEventId(payload);
  const occurredAt = extractOccurredAt(payload);
  const idempotencyKey = buildIdempotencyKey(eventType, eventId, occurredAt);

  const isDuplicate = await Promise.resolve(idempotency.has(idempotencyKey));
  if (isDuplicate) {
    return {
      ok: true,
      status: 200,
      body: {
        ok: true,
        duplicate: true,
        event_type: eventType,
        mapped: null,
        idempotency_key: idempotencyKey,
      },
    };
  }

  await rawStore.save(
    {
      received_at: new Date().toISOString(),
      headers: normalizeHeaders(headers),
      payload,
    },
    idempotencyKey,
  );

  const mapped = mapKajabiEvent(payload, {
    redactionSalt: env.REDACTION_SALT,
    omitNames: true,
  });

  if (mapped) {
    await processedStore.save(mapped, idempotencyKey);
    connectorSync.recordEvent(mapped.event_type, mapped.occurred_at, {
      event_type: mapped.event_type,
      source_event_id: mapped.source_event_id,
      occurred_at: mapped.occurred_at,
      commerce: mapped.commerce.offer_title
        ? {
            offer_title: mapped.commerce.offer_title,
            amount_cents: mapped.commerce.amount_cents,
            currency: mapped.commerce.currency,
          }
        : undefined,
    });
  } else {
    connectorSync.addWarning(`Unhandled Kajabi event type: ${eventType}`);
    connectorSync.recordEvent(`unhandled:${eventType}`, occurredAt);
  }

  await Promise.resolve(idempotency.add(idempotencyKey));
  await connectorSync.flush(
    typeof idempotency.size === "number" ? idempotency.size : 0,
  );

  return {
    ok: true,
    status: 200,
    body: {
      ok: true,
      event_type: eventType,
      mapped: mapped?.event_type ?? null,
      idempotency_key: idempotencyKey,
    },
  };
}

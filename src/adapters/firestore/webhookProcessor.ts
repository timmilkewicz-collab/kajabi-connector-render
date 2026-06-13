import {
  FieldValue,
  type DocumentData,
  type Firestore,
} from "firebase-admin/firestore";
import type { Env } from "../../config/env.js";
import {
  extractEventId,
  extractEventType,
  extractOccurredAt,
  type KajabiWebhookPayload,
} from "../../kajabi/eventTypes.js";
import { verifyKajabiWebhook } from "../../kajabi/verifyKajabiWebhook.js";
import { mapKajabiEvent } from "../../mapping/mapPurchase.js";
import { mapStatusToOsiris } from "../../integrations/firestoreSyncShape.js";
import { buildIdempotencyKey } from "../../security/idempotency.js";
import type { ConnectorStatusSnapshot } from "../../storage/types.js";

const SYNC_DOC_ID = "kajabi-connector";

function internalCollection(db: Firestore, name: string) {
  return db.collection("_connector_internal").doc("kajabi").collection(name);
}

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

function readSnapshotFromSyncDoc(
  data: DocumentData | undefined,
): ConnectorStatusSnapshot {
  const countsRaw = data?.counts;
  const counts: Record<string, number> = {};
  if (countsRaw && typeof countsRaw === "object") {
    for (const [key, value] of Object.entries(countsRaw)) {
      if (typeof value === "number") {
        counts[key] = value;
      }
    }
  }

  const warningsRaw = data?.warnings;
  const warnings = Array.isArray(warningsRaw)
    ? warningsRaw.filter((item): item is string => typeof item === "string")
    : [];

  return {
    connector_id: "kajabi",
    status:
      data?.status === "degraded"
        ? "degraded"
        : data?.status === "error"
          ? "error"
          : "healthy",
    last_event_at:
      typeof data?.lastEventAt === "string" ? data.lastEventAt : null,
    last_event_type:
      typeof data?.lastEventType === "string" ? data.lastEventType : null,
    event_counts: counts,
    warnings,
    updated_at: new Date().toISOString(),
  };
}

export async function processKajabiWebhookForFirestore(
  db: Firestore,
  input: {
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
    env: Env;
  },
): Promise<{ status: number; body: Record<string, unknown> }> {
  const { rawBody, headers, env } = input;

  let payload: KajabiWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as KajabiWebhookPayload;
  } catch {
    return { status: 400, body: { ok: false, error: "Invalid JSON payload" } };
  }

  const verification = verifyKajabiWebhook({
    rawBody,
    headers,
    sharedSecret: env.KAJABI_WEBHOOK_SECRET,
    signatureSecret: env.KAJABI_SIGNATURE_SECRET,
  });

  if (!verification.ok) {
    return {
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

  const seenRef = internalCollection(db, "seen").doc(idempotencyKey);
  const syncRef = db.collection("connector_sync").doc(SYNC_DOC_ID);

  return db.runTransaction(async (transaction) => {
    const seenSnap = await transaction.get(seenRef);
    if (seenSnap.exists) {
      return {
        status: 200,
        body: {
          ok: true,
          duplicate: true,
          event_type: eventType,
          idempotency_key: idempotencyKey,
        },
      };
    }

    const syncSnap = await transaction.get(syncRef);
    const snapshot = readSnapshotFromSyncDoc(syncSnap.data());

    transaction.set(seenRef, {
      event_type: eventType,
      source_event_id: eventId,
      occurred_at: occurredAt,
      createdAt: FieldValue.serverTimestamp(),
    });

    transaction.set(internalCollection(db, "raw").doc(idempotencyKey), {
      received_at: new Date().toISOString(),
      headers: normalizeHeaders(headers),
      payload,
    });

    const mapped = mapKajabiEvent(payload, {
      redactionSalt: env.REDACTION_SALT,
      omitNames: true,
    });

    if (mapped) {
      transaction.set(
        internalCollection(db, "processed").doc(idempotencyKey),
        mapped,
      );
      snapshot.last_event_at = mapped.occurred_at;
      snapshot.last_event_type = mapped.event_type;
      snapshot.event_counts[mapped.event_type] =
        (snapshot.event_counts[mapped.event_type] ?? 0) + 1;
      snapshot.status = "healthy";
    } else {
      const warning = `Unhandled Kajabi event type: ${eventType}`;
      if (!snapshot.warnings.includes(warning)) {
        snapshot.warnings.push(warning);
      }
      snapshot.last_event_at = occurredAt;
      snapshot.last_event_type = `unhandled:${eventType}`;
      snapshot.event_counts[`unhandled:${eventType}`] =
        (snapshot.event_counts[`unhandled:${eventType}`] ?? 0) + 1;
      if (snapshot.warnings.length > 10) {
        snapshot.status = "degraded";
      }
    }

    const verificationConfigured = Boolean(
      env.KAJABI_WEBHOOK_SECRET || env.KAJABI_SIGNATURE_SECRET,
    );

    transaction.set(
      syncRef,
      {
        ...mapStatusToOsiris(snapshot, verificationConfigured),
        publisher: "kajabi-connector-render",
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );

    return {
      status: 200,
      body: {
        ok: true,
        event_type: eventType,
        mapped: mapped?.event_type ?? null,
        idempotency_key: idempotencyKey,
      },
    };
  });
}

export async function readConnectorSyncHealth(db: Firestore): Promise<{
  ok: boolean;
  connector_id: string;
  last_event_at: string | null;
  verification_configured: boolean;
}> {
  const syncSnap = await db.collection("connector_sync").doc(SYNC_DOC_ID).get();
  const data = syncSnap.data();
  return {
    ok: data?.status !== "error",
    connector_id: "kajabi-connector",
    last_event_at:
      typeof data?.lastEventAt === "string" ? data.lastEventAt : null,
    verification_configured: data?.verificationConfigured === true,
  };
}

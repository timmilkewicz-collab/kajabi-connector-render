export const KAJABI_EVENT_TYPES = [
  "purchase",
  "payment_succeeded",
  "order_created",
  "form_submission",
  "tag_added",
  "tag_removed",
] as const;

export type KajabiEventType = (typeof KAJABI_EVENT_TYPES)[number];

export function isKnownKajabiEventType(value: string): value is KajabiEventType {
  return (KAJABI_EVENT_TYPES as readonly string[]).includes(value);
}

export interface KajabiWebhookPayload {
  id?: string;
  event?: string;
  type?: string;
  event_type?: string;
  created_at?: string;
  occurred_at?: string;
  timestamp?: string;
  data?: Record<string, unknown>;
  payload?: Record<string, unknown>;
  [key: string]: unknown;
}

export function extractEventType(payload: KajabiWebhookPayload): string {
  const raw =
    payload.event ??
    payload.type ??
    payload.event_type ??
    (typeof payload.data?.event === "string" ? payload.data.event : undefined) ??
    "unknown";
  return String(raw).toLowerCase().replace(/\s+/g, "_");
}

export function extractEventId(payload: KajabiWebhookPayload): string {
  if (payload.id) {
    return String(payload.id);
  }
  const data = payload.data ?? payload.payload ?? {};
  if (typeof data.id === "string" || typeof data.id === "number") {
    return String(data.id);
  }
  if (typeof data.transaction_id === "string") {
    return data.transaction_id;
  }
  if (typeof data.order_id === "string" || typeof data.order_id === "number") {
    return `order-${data.order_id}`;
  }
  return "unknown";
}

export function extractOccurredAt(payload: KajabiWebhookPayload): string {
  const raw =
    payload.occurred_at ??
    payload.created_at ??
    payload.timestamp ??
    payload.data?.created_at ??
    payload.data?.occurred_at;
  if (typeof raw === "string" && raw.length > 0) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }
  return new Date().toISOString();
}

export function extractPayloadBody(payload: KajabiWebhookPayload): Record<string, unknown> {
  if (payload.data && typeof payload.data === "object") {
    return payload.data as Record<string, unknown>;
  }
  if (payload.payload && typeof payload.payload === "object") {
    return payload.payload as Record<string, unknown>;
  }
  return payload as Record<string, unknown>;
}

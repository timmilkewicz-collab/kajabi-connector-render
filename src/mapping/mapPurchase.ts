import type { CanonicalEvent } from "../types/canonical.js";
import {
  extractEventId,
  extractEventType,
  extractOccurredAt,
  extractPayloadBody,
  type KajabiWebhookPayload,
} from "../kajabi/eventTypes.js";
import { redactContact } from "../security/redact.js";

export interface MapContext {
  redactionSalt: string;
  omitNames?: boolean;
}

function readContact(body: Record<string, unknown>): Record<string, unknown> | undefined {
  if (body.contact && typeof body.contact === "object") {
    return body.contact as Record<string, unknown>;
  }
  if (body.member && typeof body.member === "object") {
    return body.member as Record<string, unknown>;
  }
  if (typeof body.email === "string") {
    return {
      email: body.email,
      first_name: body.first_name,
      last_name: body.last_name,
    };
  }
  return undefined;
}

function readAmountCents(body: Record<string, unknown>): number | undefined {
  const candidates = [body.amount_cents, body.amount, body.total, body.price];
  for (const value of candidates) {
    if (typeof value === "number") {
      return Number.isInteger(value) && value > 1000 ? value : Math.round(value * 100);
    }
    if (typeof value === "string" && value.trim()) {
      const parsed = Number.parseFloat(value.replace(/[^0-9.-]/g, ""));
      if (!Number.isNaN(parsed)) {
        return Math.round(parsed * 100);
      }
    }
  }
  return undefined;
}

function withoutUndefined<T extends object>(record: T): T {
  return Object.fromEntries(
    Object.entries(record).filter(([, value]) => value !== undefined),
  ) as T;
}

function baseEvent(
  payload: KajabiWebhookPayload,
  eventType: string,
  ctx: MapContext,
  commerce: CanonicalEvent["commerce"] = {},
  metadata: Partial<CanonicalEvent["metadata"]> = {},
): CanonicalEvent {
  const body = extractPayloadBody(payload);
  return {
    source: "kajabi",
    event_type: eventType,
    source_event_id: extractEventId(payload),
    occurred_at: extractOccurredAt(payload),
    contact: withoutUndefined(redactContact(readContact(body), {
      salt: ctx.redactionSalt,
      omitNames: ctx.omitNames,
    })),
    commerce: withoutUndefined(commerce),
    metadata: withoutUndefined({
      raw_type: extractEventType(payload),
      mapper_version: "v1",
      ...metadata,
    }),
  };
}

export function mapPurchase(
  payload: KajabiWebhookPayload,
  ctx: MapContext,
): CanonicalEvent {
  const body = extractPayloadBody(payload);
  return baseEvent(payload, "purchase", ctx, {
    offer_id: body.offer_id ? String(body.offer_id) : undefined,
    offer_title:
      typeof body.offer_title === "string"
        ? body.offer_title
        : typeof body.offer_name === "string"
          ? body.offer_name
          : undefined,
    order_id: body.order_id ? String(body.order_id) : undefined,
    transaction_id:
      typeof body.transaction_id === "string" ? body.transaction_id : undefined,
    amount_cents: readAmountCents(body),
    currency: typeof body.currency === "string" ? body.currency : "USD",
    status: "succeeded",
  });
}

export function mapPaymentSucceeded(
  payload: KajabiWebhookPayload,
  ctx: MapContext,
): CanonicalEvent {
  const body = extractPayloadBody(payload);
  return baseEvent(payload, "payment_succeeded", ctx, {
    offer_id: body.offer_id ? String(body.offer_id) : undefined,
    offer_title:
      typeof body.offer_title === "string" ? body.offer_title : undefined,
    order_id: body.order_id ? String(body.order_id) : undefined,
    transaction_id:
      typeof body.transaction_id === "string" ? body.transaction_id : undefined,
    amount_cents: readAmountCents(body),
    currency: typeof body.currency === "string" ? body.currency : "USD",
    status: "succeeded",
  });
}

export function mapOrderCreated(
  payload: KajabiWebhookPayload,
  ctx: MapContext,
): CanonicalEvent {
  const body = extractPayloadBody(payload);
  return baseEvent(payload, "order_created", ctx, {
    order_id: body.order_id ? String(body.order_id) : undefined,
    offer_id: body.offer_id ? String(body.offer_id) : undefined,
    offer_title:
      typeof body.offer_title === "string" ? body.offer_title : undefined,
    amount_cents: readAmountCents(body),
    currency: typeof body.currency === "string" ? body.currency : "USD",
    status: typeof body.status === "string" ? body.status : "created",
  });
}

export function mapFormSubmission(
  payload: KajabiWebhookPayload,
  ctx: MapContext,
): CanonicalEvent {
  const body = extractPayloadBody(payload);
  return baseEvent(
    payload,
    "form_submission",
    ctx,
    {},
    {
      form_id: body.form_id ? String(body.form_id) : undefined,
      form_title:
        typeof body.form_title === "string" ? body.form_title : undefined,
    },
  );
}

export function mapTagEvent(
  payload: KajabiWebhookPayload,
  ctx: MapContext,
  direction: "tag_added" | "tag_removed",
): CanonicalEvent {
  const body = extractPayloadBody(payload);
  return baseEvent(
    payload,
    direction,
    ctx,
    {},
    {
      tag_name:
        typeof body.tag === "string"
          ? body.tag
          : typeof body.tag_name === "string"
            ? body.tag_name
            : undefined,
    },
  );
}

export function mapKajabiEvent(
  payload: KajabiWebhookPayload,
  ctx: MapContext,
): CanonicalEvent | null {
  const eventType = extractEventType(payload);

  switch (eventType) {
    case "purchase":
      return mapPurchase(payload, ctx);
    case "payment_succeeded":
      return mapPaymentSucceeded(payload, ctx);
    case "order_created":
      return mapOrderCreated(payload, ctx);
    case "form_submission":
      return mapFormSubmission(payload, ctx);
    case "tag_added":
      return mapTagEvent(payload, ctx, "tag_added");
    case "tag_removed":
      return mapTagEvent(payload, ctx, "tag_removed");
    default:
      return null;
  }
}

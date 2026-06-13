import type { KajabiWebhookPayload } from "../kajabi/eventTypes.js";

export interface RawEventRecord {
  received_at: string;
  headers: Record<string, string>;
  payload: KajabiWebhookPayload;
}

export interface IRawEventStore {
  save(record: RawEventRecord, idempotencyKey: string): Promise<string>;
}

export interface IProcessedEventStore {
  save(event: unknown, idempotencyKey: string): Promise<string>;
  read?(idempotencyKey: string): Promise<unknown | null>;
}

export interface IIdempotencyStore {
  has(key: string): boolean | Promise<boolean>;
  add(key: string): boolean | Promise<boolean>;
  size: number;
}

export interface ConnectorRecentEventSummary {
  event_type: string;
  source_event_id: string;
  occurred_at: string;
  commerce?: {
    offer_title?: string;
    amount_cents?: number;
    currency?: string;
  };
}

export interface ConnectorStatusSnapshot {
  connector_id: "kajabi";
  status: "healthy" | "degraded" | "error";
  last_event_at: string | null;
  last_event_type: string | null;
  event_counts: Record<string, number>;
  warnings: string[];
  updated_at: string;
}

export interface IConnectorSyncWriter {
  recordEvent(
    eventType: string,
    occurredAt: string,
    summary?: ConnectorRecentEventSummary,
  ): void;
  addWarning(message: string): void;
  getStatus(): ConnectorStatusSnapshot;
  flush(idempotencyCacheSize: number): Promise<void>;
}

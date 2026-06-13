export interface CanonicalContact {
  email_hash?: string;
  email_domain?: string;
  first_name?: string;
  last_name?: string;
}

export interface CanonicalCommerce {
  offer_id?: string;
  offer_title?: string;
  order_id?: string;
  transaction_id?: string;
  amount_cents?: number;
  currency?: string;
  status?: string;
}

export interface CanonicalEvent {
  source: "kajabi";
  event_type: string;
  source_event_id: string;
  occurred_at: string;
  contact: CanonicalContact;
  commerce: CanonicalCommerce;
  metadata: {
    raw_type: string;
    mapper_version: "v1";
    tag_name?: string;
    form_id?: string;
    form_title?: string;
  };
}

export interface ConnectorStatus {
  connector_id: "kajabi";
  status: "healthy" | "degraded" | "error";
  last_event_at: string | null;
  last_event_type: string | null;
  event_counts: Record<string, number>;
  warnings: string[];
  updated_at: string;
}

export interface ConnectorRecentEventSummary {
  event_type: string;
  source_event_id: string;
  occurred_at: string;
  commerce?: Pick<CanonicalCommerce, "offer_title" | "amount_cents" | "currency">;
}

export interface ConnectorHealth {
  connector_id: "kajabi";
  ok: boolean;
  uptime_seconds: number;
  idempotency_cache_size: number;
  last_event_at: string | null;
  verification_configured: boolean;
}

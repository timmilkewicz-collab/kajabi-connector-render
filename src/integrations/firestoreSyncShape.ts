import type { ConnectorStatusSnapshot } from "../storage/types.js";

export interface OsirisConnectorSyncDoc {
  connector: "kajabi-connector";
  status: "connected" | "degraded" | "error" | "not-configured";
  message: string;
  counts: Record<string, number>;
  lastEventAt: string | null;
  lastEventType: string | null;
  warnings: string[];
  verificationConfigured: boolean;
  updatedAt?: unknown;
}

export function mapStatusToOsiris(
  snapshot: ConnectorStatusSnapshot,
  verificationConfigured: boolean,
): OsirisConnectorSyncDoc {
  const statusMap: Record<
    ConnectorStatusSnapshot["status"],
    OsirisConnectorSyncDoc["status"]
  > = {
    healthy: "connected",
    degraded: "degraded",
    error: "error",
  };

  const lastType = snapshot.last_event_type;
  const message =
    snapshot.warnings.length > 0
      ? snapshot.warnings.slice(0, 3).join("; ")
      : lastType
        ? `Last Kajabi event: ${lastType}`
        : "Awaiting first Kajabi webhook event.";

  return {
    connector: "kajabi-connector",
    status: statusMap[snapshot.status],
    message,
    counts: { ...snapshot.event_counts },
    lastEventAt: snapshot.last_event_at,
    lastEventType: snapshot.last_event_type,
    warnings: [...snapshot.warnings],
    verificationConfigured,
  };
}

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
  ConnectorHealth,
  ConnectorRecentEventSummary,
  ConnectorStatus,
} from "../types/canonical.js";
import type { ConnectorStatusSnapshot, IConnectorSyncWriter } from "../storage/types.js";

export class ConnectorSyncWriter implements IConnectorSyncWriter {
  private status: ConnectorStatus;
  private recentEvents: ConnectorRecentEventSummary[] = [];
  private readonly startedAt = Date.now();
  private verificationConfigured: boolean;

  constructor(
    private readonly baseDir: string,
    verificationConfigured: boolean,
  ) {
    this.verificationConfigured = verificationConfigured;
    this.status = {
      connector_id: "kajabi",
      status: "healthy",
      last_event_at: null,
      last_event_type: null,
      event_counts: {},
      warnings: [],
      updated_at: new Date().toISOString(),
    };
  }

  setVerificationConfigured(value: boolean): void {
    this.verificationConfigured = value;
  }

  recordEvent(
    eventType: string,
    occurredAt: string,
    summary?: ConnectorRecentEventSummary,
  ): void {
    this.status.last_event_at = occurredAt;
    this.status.last_event_type = eventType;
    this.status.event_counts[eventType] = (this.status.event_counts[eventType] ?? 0) + 1;
    this.status.updated_at = new Date().toISOString();
    this.status.status = "healthy";

    if (summary) {
      this.recentEvents.unshift(summary);
      this.recentEvents = this.recentEvents.slice(0, 25);
    }
  }

  addWarning(message: string): void {
    if (!this.status.warnings.includes(message)) {
      this.status.warnings.push(message);
    }
    if (this.status.warnings.length > 10) {
      this.status.status = "degraded";
    }
  }

  getStatus(): ConnectorStatusSnapshot {
    return { ...this.status, event_counts: { ...this.status.event_counts } };
  }

  getHealth(idempotencyCacheSize: number): ConnectorHealth {
    return {
      connector_id: "kajabi",
      ok: this.status.status !== "error",
      uptime_seconds: Math.floor((Date.now() - this.startedAt) / 1000),
      idempotency_cache_size: idempotencyCacheSize,
      last_event_at: this.status.last_event_at,
      verification_configured: this.verificationConfigured,
    };
  }

  async flushWithHealth(idempotencyCacheSize: number): Promise<void> {
    await this.flush(idempotencyCacheSize);
  }

  async flush(idempotencyCacheSize: number): Promise<void> {
    await mkdir(this.baseDir, { recursive: true });
    await writeFile(
      join(this.baseDir, "status.json"),
      JSON.stringify(this.getStatus(), null, 2),
      "utf8",
    );
    await writeFile(
      join(this.baseDir, "health.json"),
      JSON.stringify(this.getHealth(idempotencyCacheSize), null, 2),
      "utf8",
    );
    await writeFile(
      join(this.baseDir, "recent-events.json"),
      JSON.stringify(
        {
          connector_id: "kajabi",
          updated_at: new Date().toISOString(),
          events: this.recentEvents,
        },
        null,
        2,
      ),
      "utf8",
    );
  }
}

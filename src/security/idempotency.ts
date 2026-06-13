import { createHash } from "node:crypto";

export function buildIdempotencyKey(
  eventType: string,
  eventId: string,
  occurredAt: string,
): string {
  return createHash("sha256")
    .update(`${eventType}:${eventId}:${occurredAt}`)
    .digest("hex");
}

export class IdempotencyStore {
  private readonly seen = new Set<string>();
  private readonly maxEntries: number;

  constructor(maxEntries = 10_000) {
    this.maxEntries = maxEntries;
  }

  has(key: string): boolean {
    return this.seen.has(key);
  }

  add(key: string): boolean {
    if (this.seen.has(key)) {
      return false;
    }

    if (this.seen.size >= this.maxEntries) {
      const first = this.seen.values().next().value;
      if (first) {
        this.seen.delete(first);
      }
    }

    this.seen.add(key);
    return true;
  }

  clear(): void {
    this.seen.clear();
  }

  get size(): number {
    return this.seen.size;
  }
}

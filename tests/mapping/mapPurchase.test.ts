import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mapKajabiEvent } from "../../src/mapping/mapPurchase.js";
import type { KajabiWebhookPayload } from "../../src/kajabi/eventTypes.js";

const salt = "test-redaction-salt";

function loadFixture(name: string): KajabiWebhookPayload {
  const raw = readFileSync(join(import.meta.dirname, "../fixtures", name), "utf8");
  return JSON.parse(raw) as KajabiWebhookPayload;
}

function expectNoUndefined(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      expectNoUndefined(item);
    }
    return;
  }

  if (value && typeof value === "object") {
    for (const nested of Object.values(value)) {
      expect(nested).not.toBeUndefined();
      expectNoUndefined(nested);
    }
  }
}

describe("mapKajabiEvent", () => {
  it("maps purchase events with commerce fields", () => {
    const mapped = mapKajabiEvent(loadFixture("purchase.json"), { redactionSalt: salt, omitNames: true });
    expect(mapped).not.toBeNull();
    expect(mapped?.event_type).toBe("purchase");
    expect(mapped?.commerce.offer_title).toBe("Foundations Cohort");
    expect(mapped?.commerce.amount_cents).toBe(99700);
    expect(mapped?.contact.email_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(mapped?.contact.email_domain).toBe("example.com");
    expect(mapped?.contact.first_name).toBeUndefined();
    expectNoUndefined(mapped);
  });

  it("maps payment_succeeded events", () => {
    const mapped = mapKajabiEvent(loadFixture("payment_succeeded.json"), { redactionSalt: salt });
    expect(mapped?.event_type).toBe("payment_succeeded");
    expect(mapped?.commerce.amount_cents).toBe(4900);
    expect(mapped?.contact.email_domain).toBe("acme.org");
  });

  it("returns null for unknown events", () => {
    const mapped = mapKajabiEvent({ event: "assessment_completed" }, { redactionSalt: salt });
    expect(mapped).toBeNull();
  });
});

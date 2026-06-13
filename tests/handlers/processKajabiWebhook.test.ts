import { describe, expect, it } from "vitest";
import type { KajabiWebhookPayload } from "../../src/kajabi/eventTypes.js";
import { mapKajabiEvent } from "../../src/mapping/mapPurchase.js";

describe("processKajabiWebhook mapper integration", () => {
  it("maps purchase events through shared mapper", () => {
    const payload: KajabiWebhookPayload = {
      event: "purchase",
      data: { email: "a@example.com", amount: 10 },
    };
    const mapped = mapKajabiEvent(payload, {
      redactionSalt: "test-salt-123",
      omitNames: true,
    });
    expect(mapped?.event_type).toBe("purchase");
    expect(mapped?.contact.email_hash).toBeDefined();
  });
});

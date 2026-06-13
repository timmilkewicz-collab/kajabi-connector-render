import { describe, expect, it } from "vitest";
import { verifyKajabiWebhook } from "../../src/kajabi/verifyKajabiWebhook.js";
import { buildIdempotencyKey, IdempotencyStore } from "../../src/security/idempotency.js";
import { headersWithQuerySecret } from "../../src/server/routes/kajabi-webhooks.js";

describe("verifyKajabiWebhook", () => {
  it("accepts matching shared secret header", () => {
    const result = verifyKajabiWebhook({
      rawBody: "{}",
      headers: { "x-kajabi-webhook-secret": "test-secret" },
      sharedSecret: "test-secret",
    });
    expect(result.ok).toBe(true);
    expect(result.strategy).toBe("shared_secret");
  });

  it("rejects invalid shared secret", () => {
    const result = verifyKajabiWebhook({
      rawBody: "{}",
      headers: { "x-kajabi-webhook-secret": "wrong" },
      sharedSecret: "test-secret",
    });
    expect(result.ok).toBe(false);
  });

  it("accepts query string shared secret through the webhook route adapter", () => {
    const headers = headersWithQuerySecret({}, { secret: "test-secret" });
    const result = verifyKajabiWebhook({
      rawBody: "{}",
      headers,
      sharedSecret: "test-secret",
    });
    expect(result.ok).toBe(true);
    expect(result.strategy).toBe("shared_secret");
  });
});

describe("idempotency", () => {
  it("builds stable keys", () => {
    const key = buildIdempotencyKey("purchase", "123", "2026-06-11T00:00:00.000Z");
    expect(key).toHaveLength(64);
  });

  it("deduplicates repeated keys", () => {
    const store = new IdempotencyStore();
    const key = "abc";
    expect(store.add(key)).toBe(true);
    expect(store.add(key)).toBe(false);
  });
});

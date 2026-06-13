import { describe, expect, it } from "vitest";
import { hashEmail, redactContact, redactObject } from "../../src/security/redact.js";

describe("redact", () => {
  it("hashes emails with salt", () => {
    const a = hashEmail("User@Example.com", "salt");
    const b = hashEmail("user@example.com", "salt");
    expect(a).toBe(b);
    expect(a).not.toBe(hashEmail("user@example.com", "other-salt"));
  });

  it("redacts contact emails but keeps optional names when allowed", () => {
    const contact = redactContact(
      { email: "a@b.com", first_name: "A", last_name: "B" },
      { salt: "salt", omitNames: false },
    );
    expect(contact.email_hash).toBeDefined();
    expect(contact.email_domain).toBe("b.com");
    expect(contact.first_name).toBe("A");
  });

  it("omits names when configured", () => {
    const contact = redactContact(
      { email: "a@b.com", first_name: "A" },
      { salt: "salt", omitNames: true },
    );
    expect(contact.first_name).toBeUndefined();
  });

  it("redacts sensitive keys in nested objects", () => {
    const output = redactObject({
      contact: { email: "secret@x.com", phone: "555" },
      meta: { ok: true },
    }) as Record<string, unknown>;
    const contact = output.contact as Record<string, unknown>;
    expect(contact.email).toBe("[redacted]");
    expect(contact.phone).toBe("[redacted]");
  });
});

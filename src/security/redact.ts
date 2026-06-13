import { createHash } from "node:crypto";

export interface RedactOptions {
  salt: string;
  omitNames?: boolean;
}

export function hashEmail(email: string, salt: string): string {
  const normalized = email.trim().toLowerCase();
  return createHash("sha256")
    .update(`${salt}:${normalized}`)
    .digest("hex");
}

export function extractEmailDomain(email: string): string | undefined {
  const parts = email.trim().toLowerCase().split("@");
  if (parts.length !== 2 || parts[1].length === 0) {
    return undefined;
  }
  return parts[1];
}

export interface RedactedContact {
  email_hash?: string;
  email_domain?: string;
  first_name?: string;
  last_name?: string;
}

export function redactContact(
  contact: Record<string, unknown> | undefined,
  options: RedactOptions,
): RedactedContact {
  if (!contact) {
    return {};
  }

  const result: RedactedContact = {};
  const email =
    (typeof contact.email === "string" && contact.email) ||
    (typeof contact.member_email === "string" && contact.member_email) ||
    undefined;

  if (email) {
    result.email_hash = hashEmail(email, options.salt);
    result.email_domain = extractEmailDomain(email);
  }

  if (!options.omitNames) {
    if (typeof contact.first_name === "string" && contact.first_name) {
      result.first_name = contact.first_name;
    }
    if (typeof contact.last_name === "string" && contact.last_name) {
      result.last_name = contact.last_name;
    }
  }

  return result;
}

const SENSITIVE_KEYS = new Set([
  "email",
  "member_email",
  "phone",
  "address",
  "street",
  "ip_address",
  "password",
  "token",
  "api_key",
]);

export function redactObject(value: unknown, depth = 0): unknown {
  if (depth > 8) {
    return "[truncated]";
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactObject(item, depth + 1));
  }

  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        output[key] = "[redacted]";
        continue;
      }
      output[key] = redactObject(nested, depth + 1);
    }
    return output;
  }

  return value;
}

import { createHmac, timingSafeEqual } from "node:crypto";

export type WebhookVerifyStrategy = "shared_secret" | "hmac_signature" | "none";

export interface WebhookVerifyInput {
  rawBody: string;
  headers: Record<string, string | string[] | undefined>;
  sharedSecret?: string;
  signatureSecret?: string;
}

export interface WebhookVerifyResult {
  ok: boolean;
  strategy: WebhookVerifyStrategy;
  reason?: string;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function verifySharedSecret(
  headers: Record<string, string | string[] | undefined>,
  secret: string,
): boolean {
  const candidates = [
    headerValue(headers, "x-kajabi-webhook-secret"),
    headerValue(headers, "x-webhook-secret"),
    headerValue(headers, "authorization"),
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    const token = candidate.startsWith("Bearer ")
      ? candidate.slice("Bearer ".length)
      : candidate;
    if (token.length === secret.length) {
      try {
        if (timingSafeEqual(Buffer.from(token), Buffer.from(secret))) {
          return true;
        }
      } catch {
        // length mismatch — try next candidate
      }
    }
    if (token === secret) {
      return true;
    }
  }
  return false;
}

function verifyHmacSignature(
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  secret: string,
): boolean {
  const signature =
    headerValue(headers, "x-kajabi-signature") ??
    headerValue(headers, "x-hub-signature-256") ??
    headerValue(headers, "x-signature");

  if (!signature) {
    return false;
  }

  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const normalized = signature.replace(/^sha256=/, "");

  if (expected.length !== normalized.length) {
    return false;
  }

  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(normalized));
  } catch {
    return false;
  }
}

export function verifyKajabiWebhook(input: WebhookVerifyInput): WebhookVerifyResult {
  const { rawBody, headers, sharedSecret, signatureSecret } = input;

  if (signatureSecret) {
    const ok = verifyHmacSignature(rawBody, headers, signatureSecret);
    return ok
      ? { ok: true, strategy: "hmac_signature" }
      : {
          ok: false,
          strategy: "hmac_signature",
          reason: "HMAC signature mismatch",
        };
  }

  if (sharedSecret) {
    const ok = verifySharedSecret(headers, sharedSecret);
    return ok
      ? { ok: true, strategy: "shared_secret" }
      : {
          ok: false,
          strategy: "shared_secret",
          reason: "Shared secret header mismatch",
        };
  }

  return {
    ok: false,
    strategy: "none",
    reason: "No webhook verification secret configured",
  };
}

export function verifyKajabiWebhookOrDevBypass(
  input: WebhookVerifyInput & { allowUnverifiedInDev?: boolean; nodeEnv?: string },
): WebhookVerifyResult {
  const result = verifyKajabiWebhook(input);
  if (result.ok) {
    return result;
  }

  if (
    input.allowUnverifiedInDev &&
    input.nodeEnv === "development" &&
    !input.sharedSecret &&
    !input.signatureSecret
  ) {
    return {
      ok: true,
      strategy: "none",
      reason: "Development bypass — configure secrets before production",
    };
  }

  return result;
}

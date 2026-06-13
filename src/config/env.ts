import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(8787),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  KAJABI_WEBHOOK_SECRET: z.string().optional(),
  KAJABI_SIGNATURE_SECRET: z.string().optional(),
  RAW_EVENTS_DIR: z.string().default("raw_events/private"),
  PROCESSED_EVENTS_DIR: z.string().default("processed_events"),
  CONNECTOR_SYNC_DIR: z.string().default("connector_sync/kajabi"),
  REDACTION_SALT: z.string().min(8, "REDACTION_SALT must be at least 8 characters"),
  FIRESTORE_SYNC_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function loadEnv(overrides: Partial<Record<keyof Env, string>> = {}): Env {
  if (cached && Object.keys(overrides).length === 0) {
    return cached;
  }

  const parsed = envSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    const message = parsed.error.errors.map((e) => e.message).join("; ");
    throw new Error(`Invalid environment: ${message}`);
  }

  if (Object.keys(overrides).length === 0) {
    cached = parsed.data;
  }
  return parsed.data;
}

export function resetEnvCache(): void {
  cached = null;
}

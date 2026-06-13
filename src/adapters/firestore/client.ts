import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import type { Env } from "../../config/env.js";

let firestore: Firestore | null = null;

export function isFirestoreSyncConfigured(env: Env): boolean {
  return env.FIRESTORE_SYNC_ENABLED && Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim());
}

export function getFirestoreClient(env: Env): Firestore {
  if (firestore) {
    return firestore;
  }

  const json = env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!json) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is required when FIRESTORE_SYNC_ENABLED=true");
  }

  let serviceAccount: Record<string, unknown>;
  try {
    serviceAccount = JSON.parse(json) as Record<string, unknown>;
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must be valid JSON");
  }

  let app: App;
  if (getApps().length > 0) {
    app = getApps()[0]!;
  } else {
    app = initializeApp({
      credential: cert(serviceAccount as Parameters<typeof cert>[0]),
      projectId:
        env.FIREBASE_PROJECT_ID?.trim() ||
        (typeof serviceAccount.project_id === "string"
          ? serviceAccount.project_id
          : undefined),
    });
  }

  firestore = getFirestore(app);
  return firestore;
}

export function resetFirestoreClientForTests(): void {
  firestore = null;
}

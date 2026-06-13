/**
 * Firebase-side contract for kajabi-connector production adapter.
 * Implemented in osiris-rising-app/functions/src/kajabiConnector/.
 *
 * Internal Firestore paths (client rules deny all access):
 * - _connector_internal/kajabi/raw/{idempotencyKey}
 * - _connector_internal/kajabi/processed/{idempotencyKey}
 * - _connector_internal/kajabi/seen/{idempotencyKey}
 *
 * Public operator snapshot:
 * - connector_sync/kajabi-connector
 */

export const FIRESTORE_PATHS = {
  internalCollection: "_connector_internal",
  internalDocId: "kajabi",
  rawCollection: "raw",
  processedCollection: "processed",
  seenCollection: "seen",
  syncDocId: "kajabi-connector",
} as const;

export interface FirestoreAdapterContract {
  onWebhookProcessed: "writes internal raw/processed + connector_sync snapshot";
  idempotency: "Firestore seen docs survive cold starts";
}

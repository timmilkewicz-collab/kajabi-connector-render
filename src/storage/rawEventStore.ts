import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { IProcessedEventStore, IRawEventStore, RawEventRecord } from "./types.js";

export type { RawEventRecord } from "./types.js";

export class RawEventStore implements IRawEventStore {
  constructor(private readonly baseDir: string) {}

  async save(record: RawEventRecord, idempotencyKey: string): Promise<string> {
    await mkdir(this.baseDir, { recursive: true });
    const filename = `${record.received_at.replace(/[:.]/g, "-")}_${idempotencyKey.slice(0, 12)}.json`;
    const filepath = join(this.baseDir, filename);
    await writeFile(filepath, JSON.stringify(record, null, 2), "utf8");
    return filepath;
  }
}

export class ProcessedEventStore implements IProcessedEventStore {
  constructor(private readonly baseDir: string) {}

  async save(event: unknown, idempotencyKey: string): Promise<string> {
    await mkdir(this.baseDir, { recursive: true });
    const filename = `${idempotencyKey}.json`;
    const filepath = join(this.baseDir, filename);
    await writeFile(filepath, JSON.stringify(event, null, 2), "utf8");
    return filepath;
  }

  async read(idempotencyKey: string): Promise<unknown | null> {
    try {
      const filepath = join(this.baseDir, `${idempotencyKey}.json`);
      const raw = await readFile(filepath, "utf8");
      return JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }
}

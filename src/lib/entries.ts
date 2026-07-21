import { db } from "./db";
import type { Entry } from "./types";

export async function addEntry(entry: Omit<Entry, "id">): Promise<string> {
  const id = crypto.randomUUID();
  await db.entries.add({ ...entry, id });
  return id;
}

export async function getAllEntries(): Promise<Entry[]> {
  return db.entries.orderBy("date").reverse().toArray();
}

export async function getEntryById(id: string): Promise<Entry | undefined> {
  return db.entries.get(id);
}

export async function updateEntry(
  id: string,
  changes: Partial<Omit<Entry, "id">>,
): Promise<void> {
  await db.entries.update(id, changes);
}

export async function deleteEntry(id: string): Promise<void> {
  await db.entries.delete(id);
}

export async function bulkUpsertEntries(entries: Entry[]): Promise<void> {
  await db.entries.bulkPut(entries);
}

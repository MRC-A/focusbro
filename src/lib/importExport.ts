import type { Entry, Sport } from "./types";

const VALID_SPORTS: Sport[] = ["padel", "musculation", "futsal"];

function isValidEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.sport === "string" &&
    VALID_SPORTS.includes(candidate.sport as Sport) &&
    typeof candidate.date === "string" &&
    typeof candidate.metrics === "object" &&
    candidate.metrics !== null
  );
}

export function serializeEntries(entries: Entry[]): string {
  return JSON.stringify(entries, null, 2);
}

export function parseEntriesJson(raw: string): {
  entries: Entry[];
  skipped: number;
} {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Fichier JSON invalide.");
  }
  if (!Array.isArray(data)) {
    throw new Error("Format invalide : un tableau d'entrées est attendu.");
  }
  const entries: Entry[] = [];
  let skipped = 0;
  for (const item of data) {
    if (isValidEntry(item)) {
      entries.push(item);
    } else {
      skipped += 1;
    }
  }
  return { entries, skipped };
}

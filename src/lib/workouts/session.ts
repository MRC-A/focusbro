import { parseDecimal, toLocalInput } from "@/lib/datetime";
import { normalizeExerciseName } from "./names";
import { guessLoadType, platesPerSide, type Equipment, type LoadType } from "./loads";
import type { ExerciseRow, SetRow } from "./types";

/** Séance de muscu en cours, gardée sur l'appareil jusqu'à l'enregistrement. */
export type DraftSet = { kg: string; reps: string; done: boolean; doneAt?: number };
export type DraftExercise = {
  key: string;
  name: string;
  sets: DraftSet[];
  hint?: string;
  loadType: LoadType;
  skipped?: boolean;
  /** Repos après chaque série, en secondes. */
  rest?: number;
};
export type Draft = {
  /** Identifiant de la séance : un nouvel envoi met à jour la même séance au lieu d'en créer une deuxième. */
  id: string;
  title: string;
  startedAt: number;
  exercises: DraftExercise[];
  /** Exercice affiché. */
  current: number;
  planId?: string;
  notes?: string;
  rpe?: number | null;
  /** Repos en cours : heure de fin, pour rester juste même si l'app passe en arrière-plan. */
  resting?: { end: number; total: number } | null;
};

export const DRAFT_KEY = "focusbro:brouillon-muscu";
export const DEFAULT_REST = 90;
/** Sans série cochée depuis ce délai, la séance n'est plus « en cours » : elle attend d'être enregistrée. */
const STALE_AFTER = 12 * 3_600_000;

export type Template = { title: string; exercises: (ExerciseRow & { notes?: string })[] };

const uid = () => globalThis.crypto.randomUUID();
export const fmtInput = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export const toDraftSets = (sets: SetRow[]): DraftSet[] => sets.map((s) => ({ kg: fmtInput(s.weight_kg), reps: String(s.reps), done: false }));

/** « repos 2 min », « repos 90 s », « repos 1 min 30 » dans la consigne d'un exercice. */
export function restFromNote(note: string | undefined): number | undefined {
  const m = note?.match(/repos\s*:?\s*(?:de\s*)?(\d+)\s*(min|mn|s|sec|')\s*(\d{1,2})?/i);
  if (!m) return undefined;
  const s = /^(min|mn|')$/i.test(m[2]) ? Number(m[1]) * 60 + Number(m[3] ?? 0) : Number(m[1]);
  return s >= 10 && s <= 600 ? s : undefined;
}

export function newExercise(name: string, known: { sets?: SetRow[]; loadType?: LoadType }): DraftExercise {
  const loadType = known.loadType ?? guessLoadType(name);
  return {
    key: uid(),
    name,
    loadType,
    sets: known.sets?.length ? toDraftSets(known.sets) : Array.from({ length: 3 }, () => ({ kg: "", reps: loadType === "temps" ? "30" : "10", done: false })),
  };
}

export function newDraft(loadTypes: Record<string, LoadType>, template?: Template, planId?: string): Draft {
  return {
    id: uid(),
    title: template?.title ?? "",
    startedAt: Date.now(),
    current: 0,
    planId,
    exercises: (template?.exercises ?? []).map((e) => ({
      key: uid(),
      name: e.name,
      loadType: e.load_type ?? loadTypes[normalizeExerciseName(e.name)] ?? guessLoadType(e.name),
      sets: toDraftSets(e.sets),
      ...(e.notes ? { hint: e.notes } : {}),
      ...(restFromNote(e.notes) ? { rest: restFromNote(e.notes) } : {}),
    })),
  };
}

const lastTouched = (d: Pick<Draft, "startedAt" | "exercises">) => Math.max(d.startedAt, ...d.exercises.flatMap((e) => e.sets.map((s) => s.doneAt ?? 0)));

/** Séance commencée il y a longtemps et jamais enregistrée (on a oublié d'appuyer sur Enregistrer). */
export const isStale = (d: Draft, now = Date.now()) => now - lastTouched(d) > STALE_AFTER;

/**
 * Relit un brouillon enregistré (y compris par l'ancienne version de l'app), ou null s'il est illisible.
 * Un vieux brouillon n'est oublié que s'il ne contient aucune série faite : des séries faites ne disparaissent jamais toutes seules.
 */
export function parseDraft(raw: string | null, now = Date.now()): Draft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<Draft>;
    if (!Array.isArray(d.exercises)) return null;
    const touched = lastTouched({ startedAt: d.startedAt ?? 0, exercises: d.exercises });
    if (now - touched > STALE_AFTER && !d.exercises.some((e) => e.sets.some((s) => s.done))) return null;
    return {
      id: d.id ?? uid(),
      title: d.title ?? "",
      startedAt: d.startedAt ?? now,
      planId: d.planId,
      notes: d.notes,
      rpe: d.rpe,
      resting: d.resting ?? null,
      exercises: d.exercises.map((e) => ({ ...e, key: String(e.key ?? uid()), loadType: e.loadType ?? guessLoadType(e.name) })),
      current: Math.max(0, Math.min(d.current ?? 0, d.exercises.length - 1)),
    };
  } catch {
    return null;
  }
}

export const activeExercises = (d: Draft) => d.exercises.filter((e) => !e.skipped);

export function progressOf(d: Draft) {
  const sets = activeExercises(d).flatMap((e) => e.sets);
  return { done: sets.filter((s) => s.done).length, total: sets.length };
}

/** Prochain exercice qui a encore des séries à faire, en repartant du début si besoin ; -1 si tout est fait. */
export function nextExercise(d: Draft, from: number): number {
  for (let k = 0; k < d.exercises.length; k++) {
    const i = (from + k) % d.exercises.length;
    const e = d.exercises[i];
    if (!e.skipped && e.sets.some((s) => !s.done)) return i;
  }
  return -1;
}

/**
 * Durée réelle : de la première à la dernière série cochée, plus la première série elle-même.
 * Un téléphone oublié ouvert après la séance n'allonge donc plus la durée.
 */
export function measuredMinutes(d: Draft): number | null {
  const at = d.exercises.flatMap((e) => e.sets.map((s) => (s.done ? s.doneAt : undefined))).filter((t): t is number => !!t);
  if (at.length < 2) return null;
  const first = Math.min(...at);
  const start = d.startedAt < first && first - d.startedAt < 10 * 60_000 ? d.startedAt : first - 60_000;
  const min = Math.round((Math.max(...at) - start) / 60_000);
  return min >= 3 && min <= 300 ? min : null;
}

/** Séries cochées, prêtes à enregistrer. */
export function completedExercises(d: Draft): ExerciseRow[] {
  return activeExercises(d)
    .map((e) => ({
      name: e.name.trim(),
      load_type: e.loadType,
      sets: e.sets
        .filter((s) => s.done)
        .map((s) => ({ reps: Number.parseInt(s.reps, 10), weight_kg: parseDecimal(s.kg) }))
        .filter((s) => Number.isFinite(s.reps) && s.reps > 0),
    }))
    .filter((e) => e.name && e.sets.length > 0);
}

/** Heure de début proposée : première série cochée, sinon ouverture de la séance. */
export function startInput(d: Draft): string {
  const at = d.exercises.flatMap((e) => e.sets.map((s) => (s.done ? s.doneAt : undefined))).filter((t): t is number => !!t);
  return toLocalInput(new Date(Math.min(d.startedAt, ...at)));
}

/** Dernier chargement monté sur le même matériel (barre ou haltères), pour dire quoi ajouter ou enlever. */
export function mountedPlates(d: Draft, eq: Equipment | null, exIndex: number, setIndex: number): number[] | null {
  const type = d.exercises[exIndex]?.loadType;
  if (type !== "barre" && type !== "halteres") return null;
  let last: { at: number; plates: number[] } | null = null;
  d.exercises.forEach((e, i) =>
    e.sets.forEach((s, j) => {
      if (e.loadType !== type || !s.done || !s.doneAt || (i === exIndex && j === setIndex)) return;
      const kg = parseDecimal(s.kg);
      const plates = kg === null ? null : platesPerSide(eq, type, kg);
      if (plates && (!last || s.doneAt > last.at)) last = { at: s.doneAt, plates };
    }),
  );
  return (last as { at: number; plates: number[] } | null)?.plates ?? null;
}

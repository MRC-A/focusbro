import type { ExerciseRow, SetRow } from "./types";

/** Volume = somme charge × reps. Les séries au poids du corps comptent 0 kg. */
export function volume(exercises: ExerciseRow[]): number {
  return exercises.reduce((t, e) => t + e.sets.reduce((s, x) => s + (x.weight_kg ?? 0) * x.reps, 0), 0);
}

export function setCount(exercises: ExerciseRow[]): number {
  return exercises.reduce((t, e) => t + e.sets.length, 0);
}

/** 1RM estimé (Epley). Null pour le poids du corps. */
export function estimated1RM(set: SetRow): number | null {
  if (!set.weight_kg || set.reps <= 0) return null;
  return set.reps === 1 ? set.weight_kg : set.weight_kg * (1 + set.reps / 30);
}

/** Meilleure série : charge max, puis reps max à cette charge. */
export function bestSet(sets: SetRow[]): SetRow | null {
  let best: SetRow | null = null;
  for (const s of sets) {
    const w = s.weight_kg ?? 0;
    const bw = best?.weight_kg ?? 0;
    if (!best || w > bw || (w === bw && s.reps > best.reps)) best = s;
  }
  return best;
}

export type Verdict = "progres" | "stagne" | "recul" | "nouveau";

export type ExerciseComparison = {
  name: string;
  verdict: Verdict;
  current: SetRow | null;
  previous: SetRow | null;
  detail: string;
};

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Compare chaque exercice à sa dernière occurrence.
 * Règle : meilleure série d'abord (charge, puis reps), puis total de reps à charge égale.
 */
export function compareExercise(name: string, current: SetRow[], previous: SetRow[] | undefined): ExerciseComparison {
  const cur = bestSet(current);
  if (!previous || previous.length === 0) {
    return { name, verdict: "nouveau", current: cur, previous: null, detail: "Première fois enregistrée." };
  }
  const prev = bestSet(previous);
  const cw = cur?.weight_kg ?? 0;
  const pw = prev?.weight_kg ?? 0;
  const totalReps = (sets: SetRow[]) => sets.reduce((t, s) => t + s.reps, 0);

  let verdict: Verdict;
  let detail: string;
  if (cw > pw) {
    verdict = "progres";
    detail = `+${fmt(cw - pw)} kg sur la meilleure série`;
  } else if (cw < pw) {
    verdict = "recul";
    detail = `−${fmt(pw - cw)} kg sur la meilleure série`;
  } else {
    const dr = totalReps(current) - totalReps(previous);
    const dTop = (cur?.reps ?? 0) - (prev?.reps ?? 0);
    if (dTop > 0 || (dTop === 0 && dr > 0)) {
      verdict = "progres";
      detail = dTop > 0 ? `+${dTop} rep${dTop > 1 ? "s" : ""} à ${fmt(cw)} kg` : `+${dr} reps au total`;
    } else if (dTop < 0 || dr < 0) {
      verdict = "recul";
      detail = dTop < 0 ? `${dTop} rep${dTop < -1 ? "s" : ""} à ${fmt(cw)} kg` : `${dr} reps au total`;
    } else {
      verdict = "stagne";
      detail = "Identique à la dernière fois";
    }
  }
  return { name, verdict, current: cur, previous: prev, detail };
}

export function compareWorkout(
  current: ExerciseRow[],
  history: Map<string, SetRow[]>,
): ExerciseComparison[] {
  return current.map((e) => compareExercise(e.name, e.sets, history.get(norm(e.name))));
}

export function fmt(n: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n);
}

export function formatSet(s: SetRow | null, loadType?: string | null): string {
  if (!s) return "—";
  if (loadType === "temps") return s.weight_kg ? `${s.reps} s avec ${fmt(s.weight_kg)} kg` : `${s.reps} s`;
  return s.weight_kg ? `${fmt(s.weight_kg)} kg × ${s.reps}` : `${s.reps} reps`;
}

export { norm as normalizeExerciseName };

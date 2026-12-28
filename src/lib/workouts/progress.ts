import { isWarmup, normalizeExerciseName } from "./names";
import type { LoadType } from "./loads";
import type { ExerciseRow } from "./types";

/** Ce que suit la courbe : charge max, reps max (poids du corps) ou secondes max (gainage). */
export type ProgressMetric = "kg" | "reps" | "sec";

export type ProgressPoint = { at: string; value: number; detail: string };

export type ExerciseProgress = {
  name: string;
  metric: ProgressMetric;
  sessions: number;
  points: ProgressPoint[];
};

type Session = { performed_at: string; exercises: ExerciseRow[] };

const num = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n);

/** Exercices pratiqués, du plus fréquent au moins fréquent. */
export function practicedExercises(sessions: Session[]): { key: string; name: string; count: number }[] {
  const m = new Map<string, { key: string; name: string; count: number }>();
  for (const w of sessions)
    for (const e of w.exercises) {
      if (isWarmup(e.name)) continue;
      const key = normalizeExerciseName(e.name);
      const cur = m.get(key);
      if (cur) cur.count++;
      else m.set(key, { key, name: e.name, count: 1 });
    }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}

/** Choisit la mesure d'après le dernier type de charge connu, sinon d'après les séries. */
function metricFor(occurrences: ExerciseRow[]): ProgressMetric {
  const type = occurrences.find((e) => e.load_type)?.load_type as LoadType | undefined;
  if (type === "temps") return "sec";
  if (type === "pdc") return "reps";
  const weighted = occurrences.some((e) => e.sets.some((s) => (s.weight_kg ?? 0) > 0));
  return weighted ? "kg" : "reps";
}

/**
 * Courbe d'un exercice, une valeur par séance (de la plus ancienne à la plus récente) :
 * - kg : charge la plus lourde de la séance ;
 * - reps / sec : meilleure série (le plus de reps ou de secondes).
 */
export function exerciseProgress(sessions: Session[], key: string): ExerciseProgress | null {
  const occ = sessions
    .flatMap((w) => w.exercises.filter((e) => normalizeExerciseName(e.name) === key).map((e) => ({ at: w.performed_at, e })))
    .filter((o) => o.e.sets.length > 0)
    .sort((a, b) => a.at.localeCompare(b.at));
  if (occ.length === 0) return null;
  // Le type le plus récent décide de la mesure.
  const metric = metricFor([...occ].reverse().map((o) => o.e));

  const points = occ.map(({ at, e }) => {
    if (metric === "kg") {
      const top = Math.max(...e.sets.map((s) => s.weight_kg ?? 0));
      const reps = Math.max(...e.sets.filter((s) => (s.weight_kg ?? 0) === top).map((s) => s.reps));
      return { at, value: top, detail: `${num(top)} kg × ${reps}` };
    }
    const best = Math.max(...e.sets.map((s) => s.reps));
    return { at, value: best, detail: metric === "sec" ? `${best} s` : `${best} reps` };
  });
  return { name: occ.at(-1)!.e.name, metric, sessions: occ.length, points };
}

export const METRIC_LABELS: Record<ProgressMetric, string> = {
  kg: "Charge max par séance (kg)",
  reps: "Meilleure série (répétitions)",
  sec: "Meilleur temps (secondes)",
};

const UNITS: Record<ProgressMetric, string> = { kg: " kg", reps: " reps", sec: " s" };
export const unitOf = (m: ProgressMetric) => UNITS[m];

/** Écart entre la première et la dernière séance, prêt à afficher (« +4 kg »). */
export function trendLabel(p: ExerciseProgress): { delta: number; label: string } {
  if (p.points.length < 2) return { delta: 0, label: "" };
  const delta = Math.round((p.points.at(-1)!.value - p.points[0].value) * 100) / 100;
  if (delta === 0) return { delta, label: "=" };
  return { delta, label: `${delta > 0 ? "+" : "−"}${num(Math.abs(delta))}${p.metric === "reps" && Math.abs(delta) === 1 ? " rep" : UNITS[p.metric]}` };
}

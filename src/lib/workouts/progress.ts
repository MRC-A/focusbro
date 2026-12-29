import { bestByLevel, estimated1RM } from "./compare";
import { isWarmup, normalizeExerciseName } from "./names";
import type { LoadType } from "./loads";
import type { ExerciseRow } from "./types";

/** Ce que suit la courbe : force estimée (1RM), reps max (poids du corps) ou secondes max (gainage). */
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
 * - kg : force estimée (1RM) de la meilleure série, pour que des reps en plus à la même charge comptent ;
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

  const points = occ.flatMap(({ at, e }): ProgressPoint[] => {
    if (metric === "kg") {
      // Une séance sans charge n'a pas de force estimée : elle ne fait pas tomber la courbe à zéro.
      const top = bestByLevel(e.sets.filter((s) => estimated1RM(s) !== null));
      return top ? [{ at, value: Math.round(estimated1RM(top)! * 10) / 10, detail: `${num(top.weight_kg!)} kg × ${top.reps}` }] : [];
    }
    const best = Math.max(...e.sets.map((s) => s.reps));
    return [{ at, value: best, detail: metric === "sec" ? `${best} s` : `${best} reps` }];
  });
  if (points.length === 0) return null;
  return { name: occ.at(-1)!.e.name, metric, sessions: occ.length, points };
}

export const METRIC_LABELS: Record<ProgressMetric, string> = {
  kg: "Force estimée sur une répétition (kg)",
  reps: "Meilleure série (répétitions)",
  sec: "Meilleur temps (secondes)",
};

/** Écart entre la première et la dernière séance, prêt à afficher : « +12 % » de force, « +4 reps », « +15 s ». */
export function trendLabel(p: ExerciseProgress): { delta: number; label: string } {
  if (p.points.length < 2) return { delta: 0, label: "" };
  const [first, last] = [p.points[0].value, p.points.at(-1)!.value];
  const delta = p.metric === "kg" ? Math.round((last / first - 1) * 100) : last - first;
  if (delta === 0) return { delta, label: "=" };
  return { delta, label: `${delta > 0 ? "+" : "−"}${num(Math.abs(delta))}${p.metric === "kg" ? " %" : p.metric === "sec" ? " s" : Math.abs(delta) === 1 ? " rep" : " reps"}` };
}

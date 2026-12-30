import type { WorkoutSummary } from "./types";

/** En dessous, la course est trop courte pour dire quelque chose d'un 10 km. */
export const SCORE_MIN_KM = 3;

type Run = Pick<WorkoutSummary, "cardio_type" | "duration_min" | "distance_km" | "elevation_m">;

/** Course assez longue pour être notée, qu'on connaisse son dénivelé ou non. */
export const isScorable = (w: Run) => w.cardio_type === "course" && Boolean(w.duration_min) && (w.distance_km ?? 0) >= SCORE_MIN_KM;

/**
 * Temps équivalent sur 10 km plat, en minutes : 100 m de D+ comptent comme 1 km, puis Riegel ramène à 10 km.
 * Plus c'est bas, mieux c'est. Sans dénivelé connu, pas de score : le supposer nul fausserait les comparaisons.
 */
export function runScore(w: Run): number | null {
  if (!isScorable(w) || w.elevation_m === null) return null;
  return w.duration_min! * (10 / (w.distance_km! + w.elevation_m / 100)) ** 1.06;
}

/** Courses notées, la meilleure d'abord. */
export function rankRuns<T extends Run>(workouts: T[]): (T & { score: number })[] {
  return workouts
    .flatMap((w) => {
      const score = runScore(w);
      return score === null ? [] : [{ ...w, score }];
    })
    .sort((a, b) => a.score - b.score);
}

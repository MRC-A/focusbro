import type { WorkoutSummary } from "./types";

/** En dessous, la course est trop courte pour dire quelque chose de l'endurance. */
export const SCORE_MIN_KM = 3;

type Run = Pick<WorkoutSummary, "cardio_type" | "duration_min" | "distance_km" | "elevation_m">;

/** Course assez longue pour être notée, qu'on connaisse son dénivelé ou non. */
export const isScorable = (w: Run) => w.cardio_type === "course" && Boolean(w.duration_min) && (w.distance_km ?? 0) >= SCORE_MIN_KM;

/**
 * Réglages choisis pour que le classement colle aux souvenirs d'un coureur sur 14 courses, pas une formule scientifique.
 * Distance : à 1, seule la vitesse compterait ; à 1,2, une longue est valorisée sans dépasser une belle perf.
 */
const DISTANCE_POWER = 1.2;
/** 100 m de D+ comptent comme 0,5 km de plat : sur une boucle, la descente rend une partie de l'effort. */
const KM_PER_100M_UP = 0.5;

/**
 * Score d'une course, plus haut = mieux. 100 points = 10 km plat en 50 min.
 * C'est une note pour comparer ses courses, pas une prédiction de chrono.
 * Sans dénivelé connu, pas de score : le supposer nul fausserait les comparaisons.
 */
export function runScore(w: Run): number | null {
  if (!isScorable(w) || w.elevation_m === null) return null;
  const km = w.distance_km! + (w.elevation_m / 100) * KM_PER_100M_UP;
  return (100 * 50 * (km / 10) ** DISTANCE_POWER) / w.duration_min!;
}

/** Courses notées, la meilleure d'abord. */
export function rankRuns<T extends Run>(workouts: T[]): (T & { score: number })[] {
  return workouts
    .flatMap((w) => {
      const score = runScore(w);
      return score === null ? [] : [{ ...w, score }];
    })
    .sort((a, b) => b.score - a.score);
}

/** Une course au milieu de ses voisines au classement : `size` courses, elle comprise, ou moins s'il n'y en a pas assez. */
export function neighbours<T extends { id: string }>(ranked: T[], id: string, size = 5): (T & { rank: number })[] {
  const at = ranked.findIndex((r) => r.id === id);
  if (at < 0) return [];
  const from = Math.max(0, Math.min(at - Math.floor(size / 2), ranked.length - size));
  return ranked.map((r, i) => ({ ...r, rank: i + 1 })).slice(from, from + size);
}

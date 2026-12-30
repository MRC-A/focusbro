import type { WorkoutSummary } from "./types";

/** En dessous, la course est trop courte pour dire quelque chose de l'endurance. */
export const SCORE_MIN_KM = 3;

type Run = Pick<WorkoutSummary, "cardio_type" | "duration_min" | "distance_km" | "elevation_m">;

/** Course assez longue pour être notée, qu'on connaisse son dénivelé ou non. */
export const isScorable = (w: Run) => w.cardio_type === "course" && Boolean(w.duration_min) && (w.distance_km ?? 0) >= SCORE_MIN_KM;

/**
 * Poids de la distance : à 1, seule la vitesse compterait. Riegel (1,06) prédit un chrono, mais note mieux un 5 km rapide
 * qu'un 15 km tranquille. À 1,25, tenir longtemps rapporte assez pour que la sortie longue passe devant.
 */
const DISTANCE_POWER = 1.25;

/**
 * Score d'une course, plus haut = mieux. 100 points = 10 km plat en 50 min ; 100 m de D+ comptent comme 1 km.
 * C'est une note pour comparer ses courses, pas une prédiction de chrono.
 * Sans dénivelé connu, pas de score : le supposer nul fausserait les comparaisons.
 */
export function runScore(w: Run): number | null {
  if (!isScorable(w) || w.elevation_m === null) return null;
  const km = w.distance_km! + w.elevation_m / 100;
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

import type { WorkoutSummary } from "./types";

/** En dessous, la course est trop courte pour dire quelque chose de l'endurance. */
export const SCORE_MIN_KM = 3;

type Run = Pick<WorkoutSummary, "cardio_type" | "duration_min" | "distance_km" | "elevation_m">;

/** Course assez longue pour être comparée, qu'on connaisse son dénivelé ou non. */
export const isScorable = (w: Run) => w.cardio_type === "course" && Boolean(w.duration_min) && (w.distance_km ?? 0) >= SCORE_MIN_KM;

/**
 * Loi de Riegel : à effort égal, le temps croît comme la distance puissance 1,07.
 * Valeur de Vickers et Vertosick 2016 (coureurs amateurs), bien calibrée sur 10 km et semi : https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509
 */
const DISTANCE_POWER = 1.07;
/**
 * 100 m de D+ comptent comme 0,65 km de plat, descente comprise : ajusté sur les temps de courses en boucle belges,
 * de 8 à 159 km, donc extrapolé pour les sorties plus courtes : https://www.scitepress.org/Papers/2018/69370/69370.pdf
 */
const KM_PER_100M_UP = 0.65;

/**
 * Temps estimé sur 10 km plat, en minutes, pour un effort égal : plus bas = mieux.
 * La durée est enregistrée à la minute : à afficher sans les secondes.
 * Sans dénivelé connu, pas d'estimation : le supposer nul fausserait les comparaisons.
 */
export function flat10kMinutes(w: Run): number | null {
  if (!isScorable(w) || w.elevation_m === null) return null;
  const km = w.distance_km! + (w.elevation_m / 100) * KM_PER_100M_UP;
  return w.duration_min! * (10 / km) ** DISTANCE_POWER;
}

/** Courses comparables, la meilleure d'abord. */
export function rankRuns<T extends Run>(workouts: T[]): (T & { flat10k: number })[] {
  return workouts
    .flatMap((w) => {
      const flat10k = flat10kMinutes(w);
      return flat10k === null ? [] : [{ ...w, flat10k }];
    })
    .sort((a, b) => a.flat10k - b.flat10k);
}

/** Une course au milieu de ses voisines au classement : `size` courses, elle comprise, ou moins s'il n'y en a pas assez. */
export function neighbours<T extends { id: string }>(ranked: T[], id: string, size = 5): (T & { rank: number })[] {
  const at = ranked.findIndex((r) => r.id === id);
  if (at < 0) return [];
  const from = Math.max(0, Math.min(at - Math.floor(size / 2), ranked.length - size));
  return ranked.map((r, i) => ({ ...r, rank: i + 1 })).slice(from, from + size);
}

export type Sport = "padel" | "musculation" | "futsal";

export interface PadelMetrics {
  dureeMinutes: number;
  score?: string;
}

export interface MusculationExercice {
  nom: string;
  series: number;
  repetitions?: number;
  dureeSecondes?: number;
  poids?: number;
}

export interface MusculationMetrics {
  exercices: MusculationExercice[];
}

export interface FutsalMetrics {
  dureeMinutes: number;
}

export type EntryMetrics = PadelMetrics | MusculationMetrics | FutsalMetrics;

export interface Entry {
  id: string;
  sport: Sport;
  date: string;
  ressenti?: string;
  metrics: EntryMetrics;
}

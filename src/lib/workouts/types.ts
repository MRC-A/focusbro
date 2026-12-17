import type { CardioType } from "./schema";

export type SetRow = { reps: number; weight_kg: number | null };
export type ExerciseRow = { name: string; sets: SetRow[] };

export type WorkoutSummary = {
  id: string;
  category: "muscu" | "cardio";
  cardio_type: CardioType | null;
  title: string;
  performed_at: string;
  duration_min: number | null;
  distance_km: number | null;
  rpe: number | null;
};

export type Visibility = "amis" | "prive";

export type WorkoutDetail = WorkoutSummary & {
  user_id: string;
  visibility: Visibility;
  elevation_m: number | null;
  avg_hr: number | null;
  notes: string;
  source: "manuel" | "claude" | "strava";
  exercises: ExerciseRow[];
};

import type { LoadType } from "./loads";
import type { CardioType } from "./schema";

export type SetRow = { reps: number; weight_kg: number | null; rpe?: number | null };
export type ExerciseRow = { name: string; sets: SetRow[]; load_type?: LoadType | null; notes?: string };

export type WorkoutSummary = {
  id: string;
  category: "muscu" | "cardio";
  cardio_type: CardioType | null;
  title: string;
  performed_at: string;
  duration_min: number | null;
  distance_km: number | null;
  elevation_m: number | null;
  rpe: number | null;
};

export type WorkoutDetail = WorkoutSummary & {
  user_id: string;
  avg_hr: number | null;
  notes: string;
  source: "manuel" | "claude" | "strava";
  external_id: string | null;
  exercises: ExerciseRow[];
};

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { bestByExercise, compareWorkout } from "./compare";
import { normalizeExerciseName } from "./names";
import type { LoadType } from "./loads";
import type { ExerciseRow, SetRow, WorkoutDetail, WorkoutSummary } from "./types";

export type Supabase = SupabaseClient<Database>;

const SUMMARY = "id, category, cardio_type, title, performed_at, duration_min, distance_km, rpe";
const DETAIL = `${SUMMARY}, user_id, elevation_m, avg_hr, notes, source, external_id,
  workout_exercises(name, position, load_type, notes, exercise_sets(reps, weight_kg, rpe, position))`;

type RawExercise = { name: string; position: number; load_type: LoadType | null; notes?: string; exercise_sets: (SetRow & { position: number })[] };

function toExercises(raw: RawExercise[] | null | undefined): ExerciseRow[] {
  return [...(raw ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((e) => ({
      name: e.name,
      load_type: e.load_type ?? null,
      ...(e.notes ? { notes: e.notes } : {}),
      sets: [...e.exercise_sets]
        .sort((a, b) => a.position - b.position)
        .map((s) => ({ reps: s.reps, weight_kg: s.weight_kg === null ? null : Number(s.weight_kg), ...(s.rpe ? { rpe: s.rpe } : {}) })),
    }));
}

export async function getWorkout(supabase: Supabase, id: string): Promise<WorkoutDetail | null> {
  const { data } = await supabase.from("workouts").select(DETAIL).eq("id", id).maybeSingle();
  if (!data) return null;
  const { workout_exercises, ...rest } = data as unknown as Omit<WorkoutDetail, "exercises"> & {
    workout_exercises: RawExercise[];
  };
  return { ...rest, distance_km: rest.distance_km === null ? null : Number(rest.distance_km), exercises: toExercises(workout_exercises) };
}

// Tous les inscrits voient les séances de tout le monde (RLS) : on filtre toujours par utilisateur.
export async function listWorkouts(
  supabase: Supabase,
  opts: { userId: string; since?: Date; category?: "muscu" | "cardio"; limit?: number },
): Promise<WorkoutSummary[]> {
  let q = supabase
    .from("workouts")
    .select(SUMMARY)
    .eq("user_id", opts.userId)
    .order("performed_at", { ascending: false })
    .limit(opts.limit ?? 500);
  if (opts.since) q = q.gte("performed_at", opts.since.toISOString());
  if (opts.category) q = q.eq("category", opts.category);
  const { data } = await q;
  return (data ?? []).map((w) => ({ ...w, distance_km: w.distance_km === null ? null : Number(w.distance_km) }));
}

/** Séances muscu récentes avec exercices (pour l'historique par exercice et les volumes). */
export async function recentMuscu(
  supabase: Supabase,
  opts: { userId: string; before?: string; since?: Date; limit?: number },
) {
  let q = supabase
    .from("workouts")
    .select(`id, title, performed_at, duration_min, workout_exercises(name, position, load_type, exercise_sets(reps, weight_kg, position))`)
    .eq("user_id", opts.userId)
    .eq("category", "muscu")
    .order("performed_at", { ascending: false })
    .limit(opts.limit ?? 60);
  if (opts.before) q = q.lt("performed_at", opts.before);
  if (opts.since) q = q.gte("performed_at", opts.since.toISOString());
  const { data } = await q;
  return (data ?? []).map((w) => ({
    id: w.id,
    title: w.title,
    performed_at: w.performed_at,
    duration_min: w.duration_min,
    exercises: toExercises(w.workout_exercises as unknown as RawExercise[]),
  }));
}

/** Dernière occurrence de chaque exercice (nom normalisé → séries). */
export function lastSetsByExercise(workouts: { exercises: ExerciseRow[] }[]): Map<string, SetRow[]> {
  const map = new Map<string, SetRow[]>();
  for (const w of workouts) {
    for (const e of w.exercises) {
      const key = normalizeExerciseName(e.name);
      if (!map.has(key) && e.sets.length > 0) map.set(key, e.sets);
    }
  }
  return map;
}

/** Comparaison exercice par exercice avec les séances précédentes (bilan de séance). */
export async function workoutReport(supabase: Supabase, w: WorkoutDetail) {
  if (w.category !== "muscu") return [];
  const previous = await recentMuscu(supabase, { userId: w.user_id, before: w.performed_at, limit: 200 });
  return compareWorkout(w.exercises, lastSetsByExercise(previous), bestByExercise(previous));
}

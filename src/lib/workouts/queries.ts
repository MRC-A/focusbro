import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { assertRead } from "@/lib/supabase/read";
import { bestByExercise, compareWorkout } from "./compare";
import { normalizeExerciseName } from "./names";
import type { LoadType } from "./loads";
import type { ExerciseRow, SetRow, WorkoutDetail, WorkoutSummary } from "./types";

export type Supabase = SupabaseClient<Database>;

const SUMMARY = "id, category, cardio_type, title, performed_at, duration_min, distance_km, elevation_m, rpe";
const DETAIL = `${SUMMARY}, user_id, source, external_id,
  workout_exercises(name, position, load_type, exercise_sets(reps, weight_kg, rpe, position))`;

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

type PrivateFields = { notes: string; avg_hr: number | null; exercise_notes: Record<string, string> };

/**
 * Notes et fréquence cardiaque, que la base ne donne qu'à l'auteur de la séance.
 * En cas d'erreur on s'arrête : corriger une séance affichée sans ses notes les effacerait.
 */
async function privateFields(supabase: Supabase, id: string): Promise<PrivateFields | null> {
  const { data, error } = await supabase.rpc("private_fields", { w: id });
  if (!error) return (data?.[0] as PrivateFields | undefined) ?? null;
  if (error.code !== "PGRST202") throw new Error(`private_fields ${error.code} ${error.message}`);

  // La migration 20261229010000 n'est pas encore passée : les colonnes sont toujours lisibles.
  const old = await supabase.from("workouts").select("user_id, notes, avg_hr, workout_exercises(position, notes)").eq("id", id).maybeSingle();
  if (old.error) throw new Error(`champs privés ${old.error.code} ${old.error.message}`);
  const { data: auth } = await supabase.auth.getClaims();
  if (!old.data || old.data.user_id !== auth?.claims.sub) return null;
  const exercises = old.data.workout_exercises as unknown as { position: number; notes: string }[];
  return { notes: old.data.notes, avg_hr: old.data.avg_hr, exercise_notes: Object.fromEntries(exercises.map((e) => [e.position, e.notes])) };
}

/** Séance complète. Pour la séance de quelqu'un d'autre, notes et fréquence cardiaque sont vides. */
export async function getWorkout(supabase: Supabase, id: string): Promise<WorkoutDetail | null> {
  const [{ data, error }, mine] = await Promise.all([supabase.from("workouts").select(DETAIL).eq("id", id).maybeSingle(), privateFields(supabase, id)]);
  assertRead("séance", error);
  if (!data) return null;
  const { workout_exercises, ...rest } = data as unknown as Omit<WorkoutDetail, "exercises" | "notes" | "avg_hr"> & {
    workout_exercises: RawExercise[];
  };
  return {
    ...rest,
    distance_km: rest.distance_km === null ? null : Number(rest.distance_km),
    notes: mine?.notes ?? "",
    avg_hr: mine?.avg_hr ?? null,
    exercises: toExercises(workout_exercises?.map((e) => ({ ...e, notes: mine?.exercise_notes[e.position] }))),
  };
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
  const { data, error } = await q;
  assertRead("séances", error);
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
  const { data, error } = await q;
  assertRead("séances muscu", error);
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

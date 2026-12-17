import { z } from "zod";
import type { Supabase } from "./queries";
import { LOAD_TYPES, type LoadType } from "./loads";
import { CARDIO_TYPES, type CardioType } from "./schema";

const planSetSchema = z.object({
  reps: z.number().int().min(0).max(500),
  weight_kg: z.number().min(0).max(1000).nullish(),
});

const planExerciseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  notes: z.string().max(1000).optional(),
  load_type: z.enum(LOAD_TYPES).nullish(),
  sets: z.array(planSetSchema).min(1).max(50),
});

/** Séance prévue telle qu'elle est enregistrée (par Claude ou l'app). */
export const planInputSchema = z
  .object({
    category: z.enum(["muscu", "cardio"]),
    cardio_type: z.enum(CARDIO_TYPES).nullish(),
    title: z.string().trim().max(120).optional(),
    planned_for: z.iso.date(),
    duration_min: z.number().int().min(0).max(1440).nullish(),
    distance_km: z.number().min(0).max(1000).nullish(),
    notes: z.string().max(4000).optional(),
    exercises: z.array(planExerciseSchema).max(30).default([]),
  })
  .superRefine((p, ctx) => {
    if (p.category === "cardio" && !p.cardio_type) {
      ctx.addIssue({ code: "custom", path: ["cardio_type"], message: "type_cardio obligatoire pour le cardio" });
    }
    if (p.category === "muscu" && p.exercises.length === 0) {
      ctx.addIssue({ code: "custom", path: ["exercises"], message: "au moins un exercice pour la muscu" });
    }
  });

export type PlanInput = z.infer<typeof planInputSchema>;

export type PlanExercise = { name: string; notes?: string; load_type?: LoadType | null; sets: { reps: number; weight_kg: number | null }[] };

export type Plan = {
  id: string;
  category: "muscu" | "cardio";
  cardio_type: CardioType | null;
  title: string;
  planned_for: string;
  duration_min: number | null;
  distance_km: number | null;
  notes: string;
  exercises: PlanExercise[];
  done_workout_id: string | null;
};

/** Ligne prête pour l'insertion / la mise à jour. */
export function planRow(p: PlanInput) {
  return {
    category: p.category,
    cardio_type: p.category === "cardio" ? (p.cardio_type ?? null) : null,
    title: p.title ?? "",
    planned_for: p.planned_for,
    duration_min: p.duration_min ?? null,
    distance_km: p.distance_km ?? null,
    notes: p.notes ?? "",
    exercises:
      p.category === "muscu"
        ? p.exercises.map((e) => ({
            name: e.name,
            ...(e.notes ? { notes: e.notes } : {}),
            ...(e.load_type ? { load_type: e.load_type } : {}),
            sets: e.sets.map((s) => ({ reps: s.reps, weight_kg: s.weight_kg ?? null })),
          }))
        : [],
  };
}

const PLAN_COLUMNS =
  "id, category, cardio_type, title, planned_for, duration_min, distance_km, notes, exercises, done_workout_id";

function toPlan(row: Record<string, unknown>): Plan {
  return {
    ...(row as Omit<Plan, "distance_km" | "exercises">),
    distance_km: row.distance_km === null ? null : Number(row.distance_km),
    exercises: Array.isArray(row.exercises) ? (row.exercises as PlanExercise[]) : [],
  };
}

/** Date du jour (AAAA-MM-JJ) à l'heure de Paris. */
export function parisToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(now);
}

/** Ajoute des jours à une date AAAA-MM-JJ. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Libellé relatif : « aujourd'hui », « demain », « hier » ou la date courte. */
export function planDayLabel(date: string, today: string = parisToday()): string {
  if (date === today) return "aujourd'hui";
  if (date === addDays(today, 1)) return "demain";
  if (date === addDays(today, -1)) return "hier";
  const label = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00Z`),
  );
  return label;
}

/** Séances prévues encore à faire (jusqu'à 3 jours de retard), les plus proches d'abord. */
export async function upcomingPlans(supabase: Supabase, opts: { userId: string; limit?: number }): Promise<Plan[]> {
  const { data, error } = await supabase
    .from("planned_workouts")
    .select(PLAN_COLUMNS)
    .eq("user_id", opts.userId)
    .is("done_workout_id", null)
    .gte("planned_for", addDays(parisToday(), -3))
    .order("planned_for", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(opts.limit ?? 10);
  if (error) throw error;
  return (data ?? []).map((r) => toPlan(r as Record<string, unknown>));
}

export async function getPlan(supabase: Supabase, id: string): Promise<Plan | null> {
  const { data } = await supabase.from("planned_workouts").select(PLAN_COLUMNS).eq("id", id).maybeSingle();
  return data ? toPlan(data as Record<string, unknown>) : null;
}

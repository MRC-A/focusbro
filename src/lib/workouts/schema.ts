import { z } from "zod";
import { LOAD_TYPES } from "./loads";

export const CARDIO_TYPES = ["course", "padel", "foot", "velo", "natation", "marche", "randonnee", "autre"] as const;
export type CardioType = (typeof CARDIO_TYPES)[number];

export const CARDIO_LABELS: Record<CardioType, string> = {
  course: "Course",
  padel: "Padel",
  foot: "Foot",
  velo: "Vélo",
  natation: "Natation",
  marche: "Marche",
  randonnee: "Randonnée",
  autre: "Autre",
};

const setSchema = z.object({
  reps: z.number().int().min(0).max(500),
  weight_kg: z.number().min(0).max(1000).nullish(),
  rpe: z.number().int().min(1).max(10).nullish(),
});

const exerciseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  notes: z.string().max(1000).optional(),
  load_type: z.enum(LOAD_TYPES).nullish(),
  sets: z.array(setSchema).max(50),
});

const common = {
  title: z.string().trim().max(120).optional(),
  performed_at: z.iso.datetime({ offset: true }).optional(),
  duration_min: z.number().int().min(0).max(1440).nullish(),
  rpe: z.number().int().min(1).max(10).nullish(),
  notes: z.string().max(4000).optional(),
  source: z.enum(["manuel", "claude", "strava"]).optional(),
  external_id: z.string().max(100).nullish(),
};

/** Séance telle qu'elle est envoyée à `save_workout` (formulaire ou Claude). */
export const workoutInputSchema = z.discriminatedUnion("category", [
  z.object({
    category: z.literal("muscu"),
    ...common,
    exercises: z.array(exerciseSchema).max(30),
  }),
  z.object({
    category: z.literal("cardio"),
    ...common,
    cardio_type: z.enum(CARDIO_TYPES),
    distance_km: z.number().min(0).max(1000).nullish(),
    elevation_m: z.number().int().min(0).max(20000).nullish(),
    avg_hr: z.number().int().min(30).max(250).nullish(),
  }),
]);

export type WorkoutInput = z.infer<typeof workoutInputSchema>;

/** Types de cardio, les plus pratiqués d'abord, « Autre » toujours à la fin. */
export function frequentCardio(workouts: { cardio_type: CardioType | null }[]): CardioType[] {
  const count = (t: CardioType) => (t === "autre" ? -1 : workouts.filter((w) => w.cardio_type === t).length);
  return [...CARDIO_TYPES].sort((a, b) => count(b) - count(a));
}

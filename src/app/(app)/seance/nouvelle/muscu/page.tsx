import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient, getUserId } from "@/lib/supabase/server";
import { parseEquipment, type LoadType } from "@/lib/workouts/loads";
import { normalizeExerciseName } from "@/lib/workouts/names";
import { getPlan } from "@/lib/workouts/plans";
import { getWorkout, lastSetsByExercise, recentMuscu } from "@/lib/workouts/queries";
import { SessionPlayer } from "./SessionPlayer";

export const metadata: Metadata = { title: "Séance en cours" };

const isId = (v?: string): v is string => Boolean(v && /^[0-9a-f-]{36}$/i.test(v));

/** `?plan=` lance une séance prévue, `?depuis=` en refait une, `?vide=1` part de zéro ; sans rien, reprend celle en cours. */
export default async function MuscuPage({ searchParams }: { searchParams: Promise<{ depuis?: string; plan?: string; vide?: string }> }) {
  const { depuis, plan: planId, vide } = await searchParams;
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const [recent, plan, from, { data: profile }] = await Promise.all([
    // L'historique n'est qu'une aide : sans lui, on doit quand même pouvoir reprendre et finir sa séance.
    recentMuscu(supabase, { userId, limit: 120 }).catch(() => []),
    isId(planId) ? getPlan(supabase, planId) : null,
    isId(depuis) ? getWorkout(supabase, depuis) : null,
    supabase.from("profiles").select("equipment").eq("id", userId).maybeSingle(),
  ]);
  const planned = plan && plan.category === "muscu" && !plan.done_workout_id ? plan : null;
  if (planId && !planned) redirect("/");

  // Dernier type de charge utilisé pour chaque exercice.
  const loadTypes: Record<string, LoadType> = {};
  for (const w of recent)
    for (const e of w.exercises) {
      const key = normalizeExerciseName(e.name);
      if (e.load_type && !(key in loadTypes)) loadTypes[key] = e.load_type;
    }
  const knownExercises = [...new Map(recent.flatMap((w) => w.exercises).map((e) => [normalizeExerciseName(e.name), e.name]).reverse() as [string, string][]).values()].reverse();
  const source = planned
    ? { title: planned.title, exercises: planned.exercises }
    : from && from.category === "muscu"
      ? { title: from.title, exercises: from.exercises.map(({ name, sets, load_type }) => ({ name, sets, load_type })) }
      : undefined;

  return (
    <SessionPlayer
      template={source}
      planId={planned?.id}
      blank={vide === "1"}
      lastSets={Object.fromEntries(lastSetsByExercise(recent))}
      knownExercises={knownExercises}
      loadTypes={loadTypes}
      equipment={parseEquipment(profile?.equipment)}
    />
  );
}

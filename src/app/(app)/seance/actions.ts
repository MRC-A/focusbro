"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { addDays, parisToday } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";
import { workoutInputSchema, type WorkoutInput } from "@/lib/workouts/schema";

export type SaveResult = { error: string } | { id: string };

function invalid(error: z.ZodError): { error: string } {
  const issue = error.issues[0];
  return { error: `Valeur invalide (${issue?.path.join(".") || "séance"}) : ${issue?.message ?? ""}` };
}

/** `external_id` vient de l'appareil : renvoyer la même séance la met à jour, sans doublon. */
export async function saveWorkout(input: WorkoutInput, planId?: string): Promise<SaveResult> {
  const parsed = workoutInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("save_workout", { payload: { ...parsed.data, source: "manuel" } });
  if (error || !id) {
    console.error("save_workout", error?.code, error?.message);
    return { error: `Enregistrement impossible (${error?.code ?? "inconnu"}). Ta saisie est gardée, réessaie.` };
  }

  // Séance lancée depuis une séance prévue : on la marque comme faite.
  if (planId && z.uuid().safeParse(planId).success) {
    const { error: planError } = await supabase.from("planned_workouts").update({ done_workout_id: id }).eq("id", planId);
    if (planError) console.error("planned_workouts", planError.code, planError.message);
  }

  revalidatePath("/", "layout");
  return { id };
}

/**
 * Corrige une séance déjà enregistrée. `save_workout` remplace une séance entière en une transaction
 * quand (source, external_id) existe : on donne donc un external_id aux séances qui n'en ont pas.
 */
export async function updateWorkout(id: string, input: WorkoutInput): Promise<SaveResult> {
  if (!z.uuid().safeParse(id).success) return { error: "Séance introuvable." };
  const parsed = workoutInputSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return { error: "Session expirée, reconnecte-toi." };
  const { data: w } = await supabase.from("workouts").select("source, external_id").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!w) return { error: "Séance introuvable." };

  const externalId = w.external_id ?? id;
  if (!w.external_id) {
    const { error } = await supabase.from("workouts").update({ external_id: externalId }).eq("id", id).eq("user_id", userId);
    if (error) return { error: `Modification impossible (${error.code}).` };
  }
  const { error } = await supabase.rpc("save_workout", { payload: { ...parsed.data, source: w.source, external_id: externalId } });
  if (error) {
    console.error("update_workout", error.code, error.message);
    return { error: `Modification impossible (${error.code}).` };
  }
  revalidatePath("/", "layout");
  return { id };
}

export async function deleteWorkout(formData: FormData) {
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("workouts").delete().eq("id", id);
  revalidatePath("/", "layout");
  redirect("/historique");
}


export async function deletePlan(formData: FormData) {
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("planned_workouts").delete().eq("id", id);
  revalidatePath("/", "layout");
}

/** Décale une séance prévue au lendemain (d'aujourd'hui si elle est en retard). */
export async function postponePlan(formData: FormData) {
  const id = z.uuid().parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.from("planned_workouts").update({ planned_for: addDays(parisToday(), 1) }).eq("id", id);
  revalidatePath("/", "layout");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { workoutInputSchema, type WorkoutInput } from "@/lib/workouts/schema";

export type SaveResult = { error: string } | undefined;

export async function saveWorkout(input: WorkoutInput, planId?: string): Promise<SaveResult> {
  const parsed = workoutInputSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `Valeur invalide (${issue?.path.join(".") || "séance"}) : ${issue?.message ?? ""}` };
  }

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("save_workout", { payload: { ...parsed.data, source: "manuel" } });
  if (error || !id) {
    console.error("save_workout", error?.code, error?.message);
    return { error: `Enregistrement impossible (${error?.code ?? "inconnu"}). Réessaie.` };
  }

  // Séance lancée depuis une séance prévue : on la marque comme faite.
  if (planId && z.uuid().safeParse(planId).success) {
    const { error: planError } = await supabase.from("planned_workouts").update({ done_workout_id: id }).eq("id", planId);
    if (planError) console.error("planned_workouts", planError.code, planError.message);
  }

  revalidatePath("/", "layout");
  redirect(`/seance/${id}?nouvelle=1`);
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

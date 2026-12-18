"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, getUserId } from "@/lib/supabase/server";

const uuid = z.uuid();

export async function toggleKudos(formData: FormData) {
  const workoutId = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return;
  if (formData.get("on") === "1") {
    await supabase.from("kudos").insert({ workout_id: workoutId });
  } else {
    await supabase.from("kudos").delete().eq("workout_id", workoutId).eq("user_id", userId);
  }
  revalidatePath("/", "layout");
}

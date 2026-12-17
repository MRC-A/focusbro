"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, getUserId } from "@/lib/supabase/server";
import { equipmentSchema } from "@/lib/workouts/loads";

export type ProfileState = { status: "idle" | "saved" | "error"; message?: string };

const optionalNumber = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().min(min).max(max).nullable());

const profileSchema = z.object({
  display_name: z.string().trim().min(1, "Indique un prénom.").max(40),
  username: z.preprocess(
    (v) => (v === "" || v == null ? null : String(v).trim().toLowerCase()),
    z.string().regex(/^[a-z0-9_]{3,24}$/, "Pseudo : 3 à 24 caractères, lettres, chiffres ou _.").nullable(),
  ),
  height_cm: optionalNumber(100, 250),
  weight_kg: optionalNumber(30, 250),
  weekly_goal: z.coerce.number().int().min(1).max(14),
});

export async function saveProfile(_prev: ProfileState, formData: FormData): Promise<ProfileState> {
  const parsed = profileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message ?? "Valeurs invalides." };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { status: "error", message: "Session expirée, reconnecte-toi." };

  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", auth.user.id);
  if (error?.code === "23505") return { status: "error", message: "Ce pseudo est déjà pris." };
  if (error) return { status: "error", message: "Enregistrement impossible." };

  revalidatePath("/", "layout");
  return { status: "saved" };
}

export type EquipmentState = { status: "idle" | "saved" | "error"; message?: string };

export async function saveEquipment(raw: unknown): Promise<EquipmentState> {
  const parsed = equipmentSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Valeurs invalides : vérifie les poids et les quantités." };
  const plates = parsed.data.plates.filter((p) => p.count > 0).sort((a, b) => b.kg - a.kg);

  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) return { status: "error", message: "Session expirée, reconnecte-toi." };

  const equipment = plates.length ? { ...parsed.data, plates } : null;
  const { error } = await supabase.from("profiles").update({ equipment }).eq("id", userId);
  if (error) return { status: "error", message: "Enregistrement impossible." };
  revalidatePath("/", "layout");
  return { status: "saved" };
}

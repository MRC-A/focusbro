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

export type PasswordState = { status: "idle" | "saved" | "error"; message?: string };

/** Définit ou change le mot de passe du compte (connexion sans email ensuite). */
export async function savePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { status: "error", message: "8 caractères minimum." };
  if (password.length > 72) return { status: "error", message: "72 caractères maximum." };
  if (password !== confirm) return { status: "error", message: "Les deux mots de passe ne correspondent pas." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("updateUser password", error.status, error.code, error.message);
    if (error.code === "same_password") return { status: "error", message: "C'est déjà ton mot de passe actuel." };
    if (error.code === "weak_password") return { status: "error", message: "Mot de passe trop faible." };
    if (error.code === "reauthentication_needed") return { status: "error", message: "Supabase demande une reconnexion récente : déconnecte-toi, reconnecte-toi puis réessaie." };
    return { status: "error", message: "Enregistrement impossible. Réessaie." };
  }
  return { status: "saved" };
}

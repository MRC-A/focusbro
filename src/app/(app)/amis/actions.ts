"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type FriendState = { status: "idle" | "ok" | "error"; message?: string };

/** Lien d'invitation : on réutilise le dernier encore valable au moins une semaine. */
export async function createInvite(): Promise<{ code?: string; error?: string }> {
  const supabase = await createClient();
  const inAWeek = new Date(new Date().getTime() + 7 * 86_400_000).toISOString();
  const { data: existing } = await supabase
    .from("invites")
    .select("code")
    .gt("expires_at", inAWeek)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return { code: existing.code };
  const { data, error } = await supabase.from("invites").insert({}).select("code").single();
  if (error || !data) return { error: `Lien impossible à créer (${error?.code ?? "inconnu"}).` };
  return { code: data.code };
}

export async function requestFriend(_prev: FriendState, formData: FormData): Promise<FriendState> {
  const username = String(formData.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return { status: "error", message: "Pseudo invalide." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_friend", { target_username: username });
  if (error?.message.includes("pseudo introuvable")) return { status: "error", message: `Personne avec le pseudo « ${username} ».` };
  if (error?.message.includes("ami invalide")) return { status: "error", message: "C'est ton propre pseudo." };
  if (error) return { status: "error", message: `Demande impossible (${error.code}).` };
  revalidatePath("/amis");
  return {
    status: "ok",
    message: data === "acceptee" ? `Vous êtes amis avec ${username}.` : `Demande envoyée à ${username}.`,
  };
}

const uuid = z.uuid();

export async function respondFriend(formData: FormData) {
  const other = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  await supabase.rpc("respond_friend", { other, accept: formData.get("accept") === "1" });
  revalidatePath("/", "layout");
}

export async function removeFriend(formData: FormData) {
  const other = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  const [a, b] = [auth.user.id, other].sort();
  await supabase.from("friendships").delete().eq("user_a", a).eq("user_b", b);
  revalidatePath("/", "layout");
}

export async function toggleKudos(formData: FormData) {
  const workoutId = uuid.parse(formData.get("id"));
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return;
  if (formData.get("on") === "1") {
    await supabase.from("kudos").insert({ workout_id: workoutId });
  } else {
    await supabase.from("kudos").delete().eq("workout_id", workoutId).eq("user_id", auth.user.id);
  }
  revalidatePath("/", "layout");
}

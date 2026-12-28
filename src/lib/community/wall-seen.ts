import "server-only";
import { cookies } from "next/headers";
import type { Supabase } from "@/lib/workouts/queries";

/** Dernière visite du mur, par compte, retenue sur l'appareil. */
export const wallSeenCookie = (userId: string) => `mur-vu-${userId.slice(0, 8)}`;

/** Bravos reçus depuis ma dernière visite du mur (sur 7 jours si je ne l'ai jamais ouvert ici). */
export async function unseenKudos(supabase: Supabase, userId: string): Promise<number> {
  const seen = Date.parse((await cookies()).get(wallSeenCookie(userId))?.value ?? "");
  const since = new Date(Number.isNaN(seen) ? new Date().getTime() - 7 * 86_400_000 : seen).toISOString();
  const { count, error } = await supabase
    .from("kudos")
    .select("workout_id, workouts!inner(user_id)", { count: "exact", head: true })
    .eq("workouts.user_id", userId)
    .neq("user_id", userId)
    .gt("created_at", since);
  if (error) console.error("unseen_kudos", error.code, error.message);
  return count ?? 0;
}

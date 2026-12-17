import "server-only";
import type { Supabase } from "@/lib/workouts/queries";
import type { WorkoutSummary } from "@/lib/workouts/types";

export type Friend = {
  friend_id: string;
  display_name: string;
  username: string | null;
  status: "en_attente" | "acceptee";
  requested_by_me: boolean;
  since: string;
};

export type FeedItem = WorkoutSummary & {
  user_id: string;
  author: string;
  kudos: number;
  kudoed: boolean;
};

export async function friendsList(supabase: Supabase): Promise<Friend[]> {
  const { data, error } = await supabase.rpc("friends_list");
  if (error) console.error("friends_list", error.code, error.message);
  return data ?? [];
}

export function nameOf(friends: Pick<Friend, "friend_id" | "display_name" | "username">[], id: string) {
  const f = friends.find((x) => x.friend_id === id);
  return f ? f.display_name || f.username || "Ami" : "Ami";
}

/**
 * Séances partagées par mes amis : la RLS ne laisse passer que celles-là, donc pas besoin
 * d'attendre la liste d'amis pour lancer la requête (`friends` sert seulement aux prénoms).
 */
export async function friendsFeed(
  supabase: Supabase,
  opts: { userId: string; friends: Promise<Friend[]> | Friend[]; days?: number; limit?: number },
): Promise<FeedItem[]> {
  const since = new Date(new Date().getTime() - (opts.days ?? 30) * 86_400_000).toISOString();
  const [{ data, error }, friends] = await Promise.all([
    supabase
      .from("workouts")
      .select("id, user_id, category, cardio_type, title, performed_at, duration_min, distance_km, rpe, kudos(user_id)")
      .neq("user_id", opts.userId)
      .gte("performed_at", since)
      .order("performed_at", { ascending: false })
      .limit(opts.limit ?? 40),
    opts.friends,
  ]);
  if (error) console.error("feed", error.code, error.message);
  const accepted = friends.filter((f) => f.status === "acceptee");
  return (data ?? []).map(({ kudos, ...w }) => ({
    ...w,
    distance_km: w.distance_km === null ? null : Number(w.distance_km),
    author: nameOf(accepted, w.user_id),
    kudos: kudos.length,
    kudoed: kudos.some((k) => k.user_id === opts.userId),
  }));
}

export async function weeklyBoard(supabase: Supabase, weekStart: Date) {
  const { data, error } = await supabase.rpc("weekly_board", { week_start: weekStart.toISOString() });
  if (error) console.error("weekly_board", error.code, error.message);
  return (data ?? []).map((r) => ({ ...r, sessions: Number(r.sessions) }));
}

/** Prénoms des amis qui ont dit bravo à une séance. */
export async function kudosFor(supabase: Supabase, workoutId: string) {
  const { data } = await supabase.from("kudos").select("user_id").eq("workout_id", workoutId);
  return (data ?? []).map((k) => k.user_id);
}

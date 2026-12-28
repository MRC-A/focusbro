import "server-only";
import type { Supabase } from "@/lib/workouts/queries";
import type { WorkoutSummary } from "@/lib/workouts/types";

export type Person = { user_id: string; display_name: string; username: string | null };

export type FeedItem = WorkoutSummary & {
  user_id: string;
  author: string;
  kudos: number;
  kudoed: boolean;
  /** Qui a dit bravo, du premier au dernier. */
  kudos_from: string[];
};

export type BoardRow = Person & {
  active_days: number;
  sessions: number;
  minutes: number;
  km: number;
  tonnage_kg: number;
  is_me: boolean;
};

/** Prénom et pseudo de tous les inscrits. */
export async function publicProfiles(supabase: Supabase): Promise<Person[]> {
  const { data, error } = await supabase.rpc("public_profiles");
  if (error) console.error("public_profiles", error.code, error.message);
  return data ?? [];
}

export function nameOf(people: Person[], id: string) {
  const p = people.find((x) => x.user_id === id);
  return p ? p.username || p.display_name || "Anonyme" : "Anonyme";
}

/** Toutes les mesures du classement global depuis `since`. */
export async function leaderboard(supabase: Supabase, since: Date): Promise<BoardRow[]> {
  const { data, error } = await supabase.rpc("leaderboard", { since: since.toISOString() });
  if (error) console.error("leaderboard", error.code, error.message);
  return (data ?? []).map((r) => ({
    ...r,
    active_days: Number(r.active_days),
    sessions: Number(r.sessions),
    minutes: Number(r.minutes),
    km: Number(r.km),
    tonnage_kg: Number(r.tonnage_kg),
  }));
}

/** Dernières séances de tout le monde (sans les miennes, sauf `mine`), ou d'une seule personne avec `of`. */
export async function globalFeed(
  supabase: Supabase,
  opts: { userId: string; people: Promise<Person[]> | Person[]; days?: number; limit?: number; mine?: boolean; of?: string },
): Promise<FeedItem[]> {
  const now = new Date();
  const since = new Date(now.getTime() - (opts.days ?? 30) * 86_400_000).toISOString();
  const query = supabase
    .from("workouts")
    .select("id, user_id, category, cardio_type, title, performed_at, duration_min, distance_km, rpe, kudos(user_id, created_at)")
    .gte("performed_at", since)
    .lte("performed_at", now.toISOString())
    .order("performed_at", { ascending: false })
    .limit(opts.limit ?? 40);
  const [{ data, error }, people] = await Promise.all([opts.of ? query.eq("user_id", opts.of) : opts.mine ? query : query.neq("user_id", opts.userId), opts.people]);
  if (error) console.error("feed", error.code, error.message);
  return (data ?? []).map(({ kudos, ...w }) => ({
    ...w,
    distance_km: w.distance_km === null ? null : Number(w.distance_km),
    author: nameOf(people, w.user_id),
    kudos: kudos.length,
    kudoed: kudos.some((k) => k.user_id === opts.userId),
    kudos_from: kudos.sort((a, b) => a.created_at.localeCompare(b.created_at)).map((k) => k.user_id),
  }));
}

/** Qui a dit bravo à une séance. */
export async function kudosFor(supabase: Supabase, workoutId: string) {
  const { data } = await supabase.from("kudos").select("user_id").eq("workout_id", workoutId);
  return (data ?? []).map((k) => k.user_id);
}

const PAGE = 1000;

/** Jours actifs (muscu / cardio) de tous les inscrits depuis `since`. Supabase renvoie 1000 lignes au plus : on pagine. */
export async function activityDays(supabase: Supabase, since: Date) {
  const out: { user_id: string; day: string; muscu: boolean; cardio: boolean }[] = [];
  for (;;) {
    const { data, error } = await supabase
      .rpc("activity_days", { since: since.toISOString() })
      .order("day")
      .order("user_id")
      .range(out.length, out.length + PAGE - 1);
    if (error) console.error("activity_days", error.code, error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

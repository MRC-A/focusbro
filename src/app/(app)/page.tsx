import { redirect } from "next/navigation";
import { createClient, getUserId } from "@/lib/supabase/server";
import Link from "next/link";
import { WorkoutList } from "@/components/WorkoutList";
import { startOfWeek, weekGrid } from "@/lib/workouts/week";
import { formatDay } from "@/lib/format";
import { streakWeeks } from "@/lib/workouts/stats";
import { FeedList } from "@/components/FeedList";
import { ActivityCalendar } from "@/components/ActivityCalendar";
import { activityCalendar, parsePeriod } from "@/lib/workouts/calendar";
import { friendsFeed, friendsList } from "@/lib/friends/queries";
import { PlannedList } from "@/components/PlannedList";
import { parisToday, upcomingPlans } from "@/lib/workouts/plans";

const DAY_LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

export default async function HomePage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const period = parsePeriod((await searchParams).periode);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  // 12 mois pleins pour le calendrier (et assez de semaines pour la série).
  const since = new Date(new Date().getTime() - 380 * 86_400_000).toISOString();
  const friendsP = friendsList(supabase);
  const [{ data: profile }, { data: workouts }, friends, feed, plans] = await Promise.all([
    supabase.from("profiles").select("display_name, username, weekly_goal").eq("id", userId).single(),
    supabase
      .from("workouts")
      .select("id, category, cardio_type, title, performed_at, duration_min, distance_km, rpe")
      .eq("user_id", userId)
      .gte("performed_at", since)
      .order("performed_at", { ascending: false })
      .limit(800),
    friendsP,
    friendsFeed(supabase, { userId, friends: friendsP, days: 7, limit: 3 }),
    upcomingPlans(supabase, { userId, limit: 3 }),
  ]);
  const pendingRequests = friends.filter((f) => f.status === "en_attente" && !f.requested_by_me).length;

  const list = (workouts ?? []).map((w) => ({ ...w, distance_km: w.distance_km === null ? null : Number(w.distance_km) }));
  const streak = streakWeeks(list, profile?.weekly_goal ?? 4);
  const now = new Date().getTime();
  const daysSince = (cat: "muscu" | "cardio") => {
    const last = list.find((w) => w.category === cat);
    return last ? Math.floor((now - new Date(last.performed_at).getTime()) / 86_400_000) : null;
  };
  const nudges = (
    [
      ["muscu", daysSince("muscu")],
      ["cardio", daysSince("cardio")],
    ] as const
  )
    .filter(([, d]) => d !== null && d >= 5)
    .map(([cat, d]) => `Pas de ${cat} depuis ${d} jours.`);
  const goal = profile?.weekly_goal ?? 4;
  const grid = weekGrid(list);
  const weekStart = startOfWeek(new Date()).getTime();
  const thisWeek = list.filter((w) => new Date(w.performed_at).getTime() >= weekStart).length;
  const ratio = Math.min(thisWeek / goal, 1);
  const circumference = 2 * Math.PI * 38;

  return (
    <div className="flex flex-col gap-4">
      <header>
        <p className="text-sm text-faint">{formatDay(new Date())}</p>
        <h1 className="font-display text-[26px] font-bold tracking-tight">
          Salut {profile?.username || profile?.display_name || "toi"}
        </h1>
      </header>

      <section aria-labelledby="week-title" className="flex items-center gap-5 rounded-[20px] border border-line bg-surface p-[18px]">
        <h2 id="week-title" className="sr-only">
          Ta semaine
        </h2>
        <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={`${thisWeek} séances sur ${goal} cette semaine`}>
          <circle cx="46" cy="46" r="38" fill="none" stroke="var(--color-line)" strokeWidth="10" />
          <circle
            cx="46"
            cy="46"
            r="38"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${ratio * circumference} ${circumference}`}
            transform="rotate(-90 46 46)"
          />
          <text x="46" y="44" textAnchor="middle" fill="var(--color-ink)" fontSize="24" fontWeight="700" className="font-display">
            {thisWeek}/{goal}
          </text>
          <text x="46" y="61" textAnchor="middle" fill="var(--color-faint)" fontSize="11">
            séances
          </text>
        </svg>
        <div className="flex flex-1 flex-col gap-2">
          {streak > 0 && (
            <p className="flex items-baseline gap-1.5">
              <span className="font-display text-[28px] font-bold text-accent">{streak}</span>
              <span className="text-sm text-muted">semaine{streak > 1 ? "s" : ""} d&apos;affilée à l&apos;objectif</span>
            </p>
          )}
          <p className="text-sm text-muted">
            {thisWeek >= goal
              ? "Objectif de la semaine atteint."
              : `Encore ${goal - thisWeek} séance${goal - thisWeek > 1 ? "s" : ""} d'ici dimanche.`}
          </p>
          <ol className="flex gap-[5px]" aria-label="Jours de la semaine">
            {grid.map((cats, i) => (
              <li key={i} className="flex flex-1 flex-col items-center gap-1">
                <span
                  className={`h-1.5 w-full rounded-full ${
                    cats.includes("muscu") ? "bg-accent" : cats.includes("cardio") ? "bg-cardio" : "bg-line"
                  }`}
                />
                <span className="text-[10px] text-faint">{DAY_LETTERS[i]}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {plans.length > 0 && (
        <section aria-labelledby="planned-title" className="flex flex-col gap-2">
          <h2 id="planned-title" className="text-[15px] font-semibold">
            {plans.length > 1 ? "Séances prévues" : "Séance prévue"}
          </h2>
          <PlannedList plans={plans} today={parisToday()} />
        </section>
      )}

      <Link href="/seance/nouvelle" className="flex h-[52px] items-center justify-center rounded-[14px] bg-accent text-base font-bold text-bg">
        Ajouter une séance
      </Link>

      <ActivityCalendar months={activityCalendar(list, period)} period={period} />

      {nudges.length > 0 && (
        <section aria-label="Rappel" className="flex flex-col gap-1 rounded-[20px] border border-line bg-surface p-[18px] text-sm">
          <p className="text-xs text-faint">Rappel</p>
          {nudges.map((n) => (
            <p key={n}>{n}</p>
          ))}
        </section>
      )}

      {(feed.length > 0 || pendingRequests > 0) && (
        <section aria-labelledby="friends-title" className="flex flex-col gap-2">
          <div className="mt-2 flex items-center justify-between">
            <h2 id="friends-title" className="text-[15px] font-semibold">
              Chez tes amis
            </h2>
            <Link href="/amis" className="flex h-11 items-center text-sm text-accent">
              {pendingRequests > 0 ? `${pendingRequests} demande${pendingRequests > 1 ? "s" : ""}` : "Tout voir"}
            </Link>
          </div>
          {feed.length > 0 && <FeedList items={feed} />}
        </section>
      )}

      <section aria-labelledby="recent-title" className="flex flex-col gap-2">
        <div className="mt-2 flex items-center justify-between">
          <h2 id="recent-title" className="text-[15px] font-semibold">
            Dernières séances
          </h2>
          {list.length > 0 && (
            <Link href="/historique" className="flex h-11 items-center text-sm text-accent">
              Tout voir
            </Link>
          )}
        </div>
        {list.length === 0 ? (
          <p className="rounded-[20px] border border-line bg-surface p-[18px] text-sm text-muted">
            Aucune séance pour l&apos;instant. Ajoute ta première avec le bouton +, ou demande à Claude de l&apos;envoyer.
          </p>
        ) : (
          <WorkoutList workouts={list.slice(0, 5)} />
        )}
      </section>
    </div>
  );
}

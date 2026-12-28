import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { Barbell } from "@/components/Barbell";
import { LiveOr } from "@/components/LiveSession";
import { PlanCard, PlanRows } from "@/components/PlanCard";
import { buttonClass, SectionTitle } from "@/components/ui";
import { WorkoutList } from "@/components/WorkoutList";
import { formatDay } from "@/lib/format";
import { mondayOf, parisDay, parisToday } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";
import { upcomingPlans } from "@/lib/workouts/plans";
import { listWorkouts } from "@/lib/workouts/queries";
import { streakWeeks } from "@/lib/workouts/stats";
import { suggestToday, weekHeadline, type Suggestion } from "@/lib/workouts/suggest";
import { weekGrid } from "@/lib/workouts/week";

const DAYS = ["L", "M", "M", "J", "V", "S", "D"];

export default async function TodayPage() {
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const now = new Date();
  const [{ data: profile }, workouts, plans] = await Promise.all([
    supabase.from("profiles").select("display_name, username, weekly_goal").eq("id", userId).maybeSingle(),
    listWorkouts(supabase, { userId, since: new Date(now.getTime() - 380 * 86_400_000), limit: 800 }),
    upcomingPlans(supabase, { userId, limit: 6 }),
  ]);

  const goal = profile?.weekly_goal ?? 4;
  const today = parisToday(now);
  const monday = mondayOf(now);
  const week = workouts.filter((w) => parisDay(w.performed_at) >= monday).reverse();
  const streak = streakWeeks(workouts, goal, now);
  const grid = weekGrid(workouts);
  const todayIndex = Math.round((Date.parse(today) - Date.parse(monday)) / 86_400_000);
  const name = profile?.username || profile?.display_name || "toi";
  const main = plans.find((p) => p.planned_for <= today);
  const others = plans.filter((p) => p !== main).slice(0, 3);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[17px] font-bold leading-tight">Salut {name}</h1>
          <p className="text-[15px] text-faint">{formatDay(now)}</p>
        </div>
        <Link href="/profil" aria-label="Profil et réglages" className="press rounded-full p-1">
          <Avatar person={{ user_id: userId, username: profile?.username ?? null, display_name: profile?.display_name ?? "" }} size={42} />
        </Link>
      </header>

      <section aria-labelledby="week-title">
        <h2 id="week-title" className="font-display text-[31px] font-extrabold leading-[1.06] tracking-[-0.02em] text-balance">
          {weekHeadline(week.length, goal)}
        </h2>
        <div className="mt-5">
          <Barbell sessions={week.map((w) => w.category)} goal={goal} />
        </div>
        <div className="mt-4 flex items-center justify-between gap-4">
          <ol className="flex gap-1" aria-label="Jours de la semaine">
            {grid.map((cats, i) => (
              <li
                key={i}
                aria-current={i === todayIndex ? "date" : undefined}
                className={`flex h-8 w-7 flex-col items-center justify-between text-[13px] ${i === todayIndex ? "font-bold text-ink" : "text-faint"}`}
              >
                {DAYS[i]}
                <span className="flex h-1.5 gap-0.5">
                  {cats.length ? (
                    [...new Set(cats)].map((c) => <i key={c} className={`h-1.5 w-1.5 rounded-full ${c === "muscu" ? "bg-accent" : "bg-cardio"}`} />)
                  ) : (
                    <i className={`h-1.5 w-1.5 rounded-full ${i === todayIndex ? "bg-ink" : "bg-raised"}`} />
                  )}
                </span>
                <span className="sr-only">{cats.join(" et ") || "rien"}</span>
              </li>
            ))}
          </ol>
          {streak > 0 && (
            <p className="text-right text-[15px] leading-tight text-muted">
              <b className="text-ink">
                {streak} semaine{streak > 1 ? "s" : ""}
              </b>{" "}
              d&apos;affilée
            </p>
          )}
        </div>
      </section>

      <LiveOr>{main ? <PlanCard plan={main} today={today} /> : <SuggestionCard s={suggestToday(workouts, now)} />}</LiveOr>

      {others.length > 0 && (
        <section aria-labelledby="next-title">
          <SectionTitle id="next-title">À venir</SectionTitle>
          <PlanRows plans={others} today={today} />
        </section>
      )}

      {workouts.length > 0 && (
        <section aria-labelledby="last-title">
          <SectionTitle id="last-title">Dernière séance</SectionTitle>
          <WorkoutList workouts={workouts.slice(0, 1)} />
        </section>
      )}
    </div>
  );
}

/** Rien de prévu : l'app propose quoi faire et dit pourquoi. */
function SuggestionCard({ s }: { s: Suggestion }) {
  const href = s.kind === "muscu" ? `/seance/nouvelle/muscu?${s.fromId ? `depuis=${s.fromId}` : "vide=1"}` : s.kind === "cardio" ? `/seance/nouvelle/cardio?type=${s.type}` : "/seance/nouvelle";
  return (
    <section aria-label="Suggestion du jour" className="rounded-card bg-surface p-5">
      <p className="text-[15px] text-faint">{s.kind === "repos" ? "Aujourd'hui" : "Suggestion du jour"}</p>
      <h2 className="font-display mt-0.5 text-[24px] font-extrabold leading-tight text-balance">{s.kind === "repos" ? "Repos" : s.title}</h2>
      <p className="mt-1.5 text-muted">{s.reason}</p>
      <Link href={href} className={`${s.kind === "repos" ? buttonClass.secondary : buttonClass.primary} mt-4`}>
        {s.kind === "repos" ? "Ajouter quand même une séance" : s.kind === "cardio" ? "Noter ma sortie" : "Commencer"}
      </Link>
      {s.kind !== "repos" && (
        <Link href="/seance/nouvelle" className={`${buttonClass.quiet} mt-1 -mb-2`}>
          Autre chose
        </Link>
      )}
    </section>
  );
}

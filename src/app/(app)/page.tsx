import Link from "next/link";
import { redirect } from "next/navigation";
import { ActivityCalendar } from "@/components/ActivityCalendar";
import { Avatar } from "@/components/Avatar";
import { Barbell } from "@/components/Barbell";
import { LiveOr } from "@/components/LiveSession";
import { PlanCard, PlanRows } from "@/components/PlanCard";
import { Icon, SectionTitle } from "@/components/ui";
import { WorkoutList } from "@/components/WorkoutList";
import { formatDay } from "@/lib/format";
import { addDays, mondayOf, parisDay, parisToday } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";
import { activityCalendar } from "@/lib/workouts/calendar";
import { upcomingPlans } from "@/lib/workouts/plans";
import { listWorkouts } from "@/lib/workouts/queries";
import { streakWeeks } from "@/lib/workouts/stats";
import { suggestToday, weekHeadline, type Suggestion } from "@/lib/workouts/suggest";
import { weekGrid } from "@/lib/workouts/week";

const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "Europe/Paris" });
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

  // Le mois en cours, comparé au mois dernier arrêté au même jour (sinon le mois entamé a toujours l'air en retard).
  const [month] = activityCalendar(workouts, 1, now);
  const inMonth = (prefix: string) => workouts.filter((w) => parisDay(w.performed_at).startsWith(prefix));
  const muscuCount = inMonth(today.slice(0, 7)).filter((w) => w.category === "muscu").length;
  const lastMonth = addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  const previous = inMonth(lastMonth).filter((w) => parisDay(w.performed_at).slice(8) <= today.slice(8)).length;
  const gap = month.count - previous;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[17px] font-bold leading-tight">Salut {name}</h1>
          <p className="text-[15px] text-faint">{formatDay(now)}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/classement/mur" aria-label="Mur d'activité" className="press flex h-11 w-11 items-center justify-center rounded-full bg-surface text-muted">
            <Icon name="flame" size={22} />
          </Link>
          <Link href="/profil" aria-label="Profil et réglages" className="press rounded-full p-1">
            <Avatar person={{ user_id: userId, username: profile?.username ?? null, display_name: profile?.display_name ?? "" }} size={42} />
          </Link>
        </div>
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
        <section aria-labelledby="month-title">
          <SectionTitle id="month-title" action={<JournalLink />}>
            <span className="inline-block first-letter:uppercase">{monthName.format(now)}</span>
          </SectionTitle>
          <p className="mb-3 text-[15px] text-muted">
            <b className="text-ink">
              {month.count} séance{month.count > 1 ? "s" : ""}
            </b>
            {muscuCount > 0 && `, ${muscuCount} muscu`}
            {month.count - muscuCount > 0 && `, ${month.count - muscuCount} cardio`}
            {previous > 0 && (
              <>
                <br />
                <span className={gap > 0 ? "text-good" : gap < 0 ? "text-warn" : ""}>
                  {gap === 0 ? "Autant que" : `${Math.abs(gap)} de ${gap > 0 ? "plus" : "moins"} que`} le mois dernier à la même date
                </span>
              </>
            )}
          </p>
          <ActivityCalendar months={[month]} compact />
        </section>
      )}

      {workouts.length > 0 && (
        <section aria-labelledby="last-title">
          <SectionTitle id="last-title">Dernières séances</SectionTitle>
          <WorkoutList workouts={workouts.slice(0, 3)} />
        </section>
      )}
    </div>
  );
}

function JournalLink() {
  return (
    <Link href="/historique" className="press -mr-2 flex h-11 items-center px-2 text-[15px] text-muted">
      Tout voir
    </Link>
  );
}

/** Rien de prévu : l'app propose quoi faire et dit pourquoi, sans prendre toute la place. */
function SuggestionCard({ s }: { s: Suggestion }) {
  const href = s.kind === "muscu" ? `/seance/nouvelle/muscu?${s.fromId ? `depuis=${s.fromId}` : "vide=1"}` : s.kind === "cardio" ? `/seance/nouvelle/cardio?type=${s.type}` : null;
  return (
    <section aria-label="Suggestion du jour" className="flex items-center gap-3 rounded-card bg-surface p-4">
      <div className="min-w-0 flex-1">
        <h2 className="text-[17px] font-bold leading-tight">{s.kind === "repos" ? "Repos aujourd'hui" : s.title}</h2>
        <p className="mt-1 text-sm leading-snug text-muted">{s.reason}</p>
      </div>
      {href && (
        <Link href={href} className="press flex h-12 shrink-0 items-center rounded-control bg-accent px-4 text-[15px] font-bold text-on-accent">
          {s.kind === "cardio" ? "Noter" : "Commencer"}
        </Link>
      )}
    </section>
  );
}

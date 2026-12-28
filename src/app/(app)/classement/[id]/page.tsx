import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { SubHeader } from "@/components/BackButton";
import { SectionTitle } from "@/components/ui";
import { WorkoutList } from "@/components/WorkoutList";
import { DuelCalendar } from "@/components/DuelCalendar";
import { activityDays, leaderboard, publicProfiles } from "@/lib/community/queries";
import { buildGrids, formatMetric, gridStart, periodStart, sortBoard } from "@/lib/community/ranking";
import { daysBetween, parisMidnight, parisToday } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";
import { listWorkouts } from "@/lib/workouts/queries";
import { streakWeeks } from "@/lib/workouts/stats";

const DAY = 86_400_000;

/** Résumé d'un utilisateur : quelques chiffres et ses dernières séances, sans le détail des exercices. */
export default async function UserSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const now = new Date();
  const start = gridStart(now);
  const [people, month, workouts, days] = await Promise.all([
    publicProfiles(supabase),
    leaderboard(supabase, periodStart("mois", now)),
    listWorkouts(supabase, { userId: id, since: new Date(now.getTime() - 380 * DAY), limit: 1000 }),
    id === userId ? Promise.resolve([]) : activityDays(supabase, parisMidnight(start)),
  ]);
  const person = people.find((p) => p.user_id === id);
  if (!person) notFound();

  const m = month.find((r) => r.user_id === id);
  const monthRank = sortBoard(month, "regularite").findIndex((r) => r.user_id === id) + 1;
  const activeWeeks = streakWeeks(workouts, 1, now);
  const last30 = workouts.filter((x) => now.getTime() - new Date(x.performed_at).getTime() < 30 * DAY);
  const muscu30 = last30.filter((x) => x.category === "muscu").length;
  const cardio30 = last30.length - muscu30;
  const meP = people.find((p) => p.user_id === userId);
  const grids = buildGrids(days, start);
  const empty = () => Array(28).fill("");
  const todayIndex = daysBetween(start, parisToday(now));
  const name = id === userId ? "Toi" : person.username || person.display_name;

  const stats = [
    { label: `jour${(m?.active_days ?? 0) > 1 ? "s" : ""} actif${(m?.active_days ?? 0) > 1 ? "s" : ""} ce mois${monthRank ? `, ${monthRank}${monthRank === 1 ? "er" : "e"} sur ${month.length}` : ""}`, value: String(m?.active_days ?? 0) },
    { label: "semaines actives d'affilée", value: String(activeWeeks) },
    { label: "d'entraînement ce mois", value: formatMetric(m?.minutes ?? 0, "temps") },
    { label: "soulevés ce mois", value: formatMetric(m?.tonnage_kg ?? 0, "tonnage") },
  ];

  return (
    <div className="flex flex-col gap-7">
      <SubHeader href="/classement" back="Classement" title={name} sub={id !== userId && person.username ? person.display_name : undefined} />

      {id !== userId && meP && (
        <DuelCalendar me={{ person: meP, grid: grids.get(userId) ?? empty() }} other={{ person, grid: grids.get(id) ?? empty() }} todayIndex={todayIndex} />
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm leading-snug text-faint">{s.label}</dt>
            <dd className="font-display text-[26px] font-extrabold leading-tight tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      {last30.length > 0 && (
        <section aria-labelledby="mix-title">
          <SectionTitle id="mix-title">Muscu et cardio, 30 derniers jours</SectionTitle>
          <div className="mt-2 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            <span className="bg-accent" style={{ width: `${(muscu30 / last30.length) * 100}%` }} />
            <span className="flex-1 bg-cardio" />
          </div>
          <p className="mt-2 flex justify-between text-[15px] text-muted">
            <span>{muscu30} muscu</span>
            <span>{cardio30} cardio</span>
          </p>
        </section>
      )}

      <section aria-labelledby="last-title">
        <SectionTitle id="last-title">Dernières séances</SectionTitle>
        {workouts.length === 0 ? <p className="mt-1 text-muted">Pas encore de séance.</p> : <WorkoutList workouts={workouts.slice(0, 5)} />}
      </section>
    </div>
  );
}

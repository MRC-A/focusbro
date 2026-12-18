import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { BackButton } from "@/components/BackButton";
import { workoutLabel } from "@/components/WorkoutList";
import { DuelCalendar } from "@/components/DuelCalendar";
import { activityDays, leaderboard, publicProfiles } from "@/lib/community/queries";
import { buildGrids, formatMetric, gridStart, parisMidnight, periodStart, sortBoard } from "@/lib/community/ranking";
import { parisToday } from "@/lib/workouts/plans";
import { formatNumber, formatShortDay } from "@/lib/format";
import { createClient, getUserId } from "@/lib/supabase/server";
import { listWorkouts } from "@/lib/workouts/queries";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import { streakWeeks } from "@/lib/workouts/stats";

const DAY = 86_400_000;
const card = "flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]";

/** Résumé d'un utilisateur : quelques chiffres et ses dernières séances, sans le détail des exercices. */
export default async function UserSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const now = new Date();
  const start = gridStart(now);
  const [people, week, month, workouts, days] = await Promise.all([
    publicProfiles(supabase),
    leaderboard(supabase, periodStart("semaine", now)),
    leaderboard(supabase, periodStart("mois", now)),
    listWorkouts(supabase, { userId: id, since: new Date(now.getTime() - 380 * DAY), limit: 1000 }),
    id === userId ? Promise.resolve([]) : activityDays(supabase, parisMidnight(start)),
  ]);
  const person = people.find((p) => p.user_id === id);
  if (!person) notFound();

  const w = week.find((r) => r.user_id === id);
  const m = month.find((r) => r.user_id === id);
  const monthRank = sortBoard(month, "regularite").findIndex((r) => r.user_id === id) + 1;
  const activeWeeks = streakWeeks(workouts, 1, now);
  const last30 = workouts.filter((x) => now.getTime() - new Date(x.performed_at).getTime() < 30 * DAY);
  const muscu30 = last30.filter((x) => x.category === "muscu").length;
  const cardio30 = last30.length - muscu30;
  const meP = people.find((p) => p.user_id === userId);
  const grids = buildGrids(days, start);
  const empty = () => Array(28).fill("");
  const todayIndex = Math.round((new Date(`${parisToday(now)}T12:00:00Z`).getTime() - new Date(`${start}T12:00:00Z`).getTime()) / DAY);
  const name = id === userId ? "Toi" : person.username || person.display_name;

  const stats = [
    { label: "Jours actifs cette semaine", value: formatMetric(w?.active_days ?? 0, "regularite") },
    { label: "Jours actifs ce mois", value: formatMetric(m?.active_days ?? 0, "regularite"), note: monthRank ? `${monthRank}${monthRank === 1 ? "er" : "e"} sur ${month.length}` : undefined },
    { label: "Semaines actives d'affilée", value: String(activeWeeks) },
    { label: "Séances ce mois", value: formatMetric(m?.sessions ?? 0, "seances") },
    { label: "Temps ce mois", value: formatMetric(m?.minutes ?? 0, "temps") },
    { label: "Km ce mois", value: formatMetric(m?.km ?? 0, "km") },
    { label: "Tonnage ce mois", value: formatMetric(m?.tonnage_kg ?? 0, "tonnage") },
  ];

  return (
    <div className="flex flex-col gap-4">
      <BackButton href="/classement" label="Classement" />
      <header>
        <h1 className="font-display text-[26px] font-bold tracking-tight">{name}</h1>
        {person.username && person.display_name && id !== userId && <p className="text-sm text-faint">{person.display_name}</p>}
      </header>

      {id !== userId && meP && (
        <DuelCalendar
          me={{ person: meP, grid: grids.get(userId) ?? empty() }}
          other={{ person: person, grid: grids.get(id) ?? empty() }}
          todayIndex={todayIndex}
        />
      )}

      <div className="grid grid-cols-2 gap-2.5">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-3.5">
            <span className="text-xs text-faint">{s.label}</span>
            <span className="font-display text-[22px] font-bold leading-tight">{s.value}</span>
            {s.note && <span className="text-xs text-good">{s.note}</span>}
          </div>
        ))}
      </div>

      <section aria-labelledby="mix-title" className={card}>
        <h2 id="mix-title" className="text-[15px] font-semibold">
          Muscu et cardio (30 derniers jours)
        </h2>
        {last30.length === 0 ? (
          <p className="text-sm text-muted">Aucune séance ces 30 derniers jours.</p>
        ) : (
          <>
            <div className="flex h-3 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span className="bg-accent" style={{ width: `${(muscu30 / last30.length) * 100}%` }} />
              <span className="bg-cardio" style={{ width: `${(cardio30 / last30.length) * 100}%` }} />
            </div>
            <div className="flex gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-[3px] bg-accent" />
                Muscu : {muscu30}
              </span>
              <span className="flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-[3px] bg-cardio" />
                Cardio : {cardio30}
              </span>
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="last-title" className={card}>
        <h2 id="last-title" className="text-[15px] font-semibold">
          Dernières séances
        </h2>
        {workouts.length === 0 ? (
          <p className="text-sm text-muted">Pas encore de séance.</p>
        ) : (
          <ul className="flex flex-col">
            {workouts.slice(0, 5).map((x) => (
              <li key={x.id} className="flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-t-0">
                <span aria-hidden="true" className={`h-8 w-1.5 shrink-0 rounded-full ${x.category === "muscu" ? "bg-accent" : "bg-cardio"}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{workoutLabel(x)}</p>
                  <p className="truncate text-xs text-faint">
                    {formatShortDay(x.performed_at)}
                    {x.category === "cardio" && x.title ? ` · ${CARDIO_LABELS[x.cardio_type ?? "autre"]}` : ""}
                    {x.duration_min ? ` · ${x.duration_min} min` : ""}
                    {x.distance_km ? ` · ${formatNumber(x.distance_km)} km` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

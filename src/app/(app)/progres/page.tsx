import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Legend } from "@/components/ActivityCalendar";
import { MuscleSplit, parseSplitPeriod, SPLIT_PERIODS } from "@/components/MuscleSplit";
import { Sparkline } from "@/components/ProgressChart";
import { buttonClass, PageTitle, SectionTitle, Segmented } from "@/components/ui";
import { formatMinutes, workoutLabel } from "@/components/WorkoutList";
import { WeeklyBars, type WeekBar } from "@/components/WeeklyBars";
import { formatNumber, formatShortDay } from "@/lib/format";
import { addDays, agoLabel, daysBetween, mondayOf, parisDay } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";
import { pace } from "@/lib/workouts/advice";
import { fmt, volume } from "@/lib/workouts/compare";
import { muscleSplit } from "@/lib/workouts/muscles";
import { exerciseProgress, practicedExercises, trendLabel } from "@/lib/workouts/progress";
import { listWorkouts, recentMuscu } from "@/lib/workouts/queries";
import { rankRuns, SCORE_MIN_KM } from "@/lib/workouts/run-score";
import { bestStreak, regularityTrend, streakWeeks, weekIndex, weeklySeries } from "@/lib/workouts/stats";
import type { WorkoutSummary } from "@/lib/workouts/types";

export const metadata: Metadata = { title: "Progrès" };

const WEEKS = 12;
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayNum = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "UTC" });
const dayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "Europe/Paris" });
const at = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
const round1 = (n: number) => Math.round(n * 10) / 10;

const TABS = [
  { id: "regularite", label: "Régularité", href: "/progres" },
  { id: "force", label: "Force", href: "/progres?vue=force" },
  { id: "cardio", label: "Cardio", href: "/progres?vue=cardio" },
] as const;

type Row = WorkoutSummary & { volume: number };

/** Une barre par semaine, avec les séances de la semaine pour le détail. */
function toBars(rows: Row[], series: number[], now: Date, long: (v: number) => string): WeekBar[] {
  const first = addDays(mondayOf(now), -7 * (WEEKS - 1));
  return series.map((v, i) => {
    const from = addDays(first, i * 7);
    return {
      value: v,
      short: fmt(v),
      long: long(v),
      tick: i === series.length - 1 ? "en cours" : i % 4 === 0 ? shortDate.format(at(from)) : "",
      range: `du ${dayNum.format(at(from))} au ${shortDate.format(at(addDays(from, 6)))}`,
      sessions: rows
        .filter((w) => weekIndex(w.performed_at, WEEKS, now) === i)
        .reverse()
        .map((w) => ({
          id: w.id,
          title: workoutLabel(w),
          day: dayShort.format(new Date(w.performed_at)).replace(/^./, (c) => c.toUpperCase()),
          value:
            w.category === "muscu"
              ? w.volume
                ? `${formatNumber(Math.round(w.volume))} kg`
                : ""
              : [w.duration_min && formatMinutes(w.duration_min), w.distance_km && `${fmt(w.distance_km)} km`].filter(Boolean).join(" · "),
          cat: w.category,
        })),
    };
  });
}

function Stats({ items }: { items: [value: string, label: string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
      {items.map(([value, label]) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt className="text-sm leading-snug text-faint">{label}</dt>
          <dd className="font-display text-[26px] font-extrabold leading-tight tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ vue?: string; groupes?: string; unite?: string }> }) {
  const params = await searchParams;
  const tab = TABS.find((t) => t.id === params.vue)?.id ?? "regularite";
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const now = new Date();
  const since = new Date(now.getTime() - 53 * 7 * 86_400_000);

  const [{ data: profile }, workouts, muscu] = await Promise.all([
    supabase.from("profiles").select("weekly_goal").eq("id", userId).maybeSingle(),
    listWorkouts(supabase, { userId, since, limit: 1000 }),
    recentMuscu(supabase, { userId, since, limit: 400 }),
  ]);
  const goal = profile?.weekly_goal ?? 4;
  const volumes = new Map(muscu.map((w) => [w.id, volume(w.exercises)]));
  const rows: Row[] = workouts.map((w) => ({ ...w, volume: volumes.get(w.id) ?? 0 }));

  return (
    <div className="flex flex-col gap-6">
      <PageTitle>Progrès</PageTitle>
      <Segmented label="Vue" items={[...TABS]} active={tab} />
      {rows.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-muted">Enregistre ta première séance : tes courbes démarrent là.</p>
          <Link href="/seance/nouvelle" className={buttonClass.primary}>
            Ajouter une séance
          </Link>
        </div>
      ) : tab === "regularite" ? (
        <Regularity rows={rows} goal={goal} now={now} />
      ) : tab === "force" ? (
        <Strength rows={rows} muscu={muscu} period={params.groupes} now={now} />
      ) : (
        <Cardio rows={rows.filter((w) => w.category === "cardio")} km={params.unite === "km"} now={now} />
      )}
    </div>
  );
}

function Regularity({ rows, goal, now }: { rows: Row[]; goal: number; now: Date }) {
  const series = weeklySeries(rows, "tout", WEEKS, now);
  const bars = toBars(rows, series, now, (v) => `${fmt(v)} séance${v > 1 ? "s" : ""}`).map((b) => ({
    ...b,
    // Muscu en bas, cardio au-dessus : on lit l'équilibre d'une semaine à l'autre.
    blocks: b.sessions.map((x) => x.cat).sort((x, y) => (x === y ? 0 : x === "muscu" ? -1 : 1)),
  }));
  const streak = streakWeeks(rows, goal, now);
  const best = bestStreak(rows, goal, now);
  const { recent, before, tone, text } = regularityTrend(series, goal);
  const month = rows.filter((w) => {
    const i = weekIndex(w.performed_at, WEEKS, now);
    return i >= WEEKS - 5 && i < WEEKS - 1;
  });
  const muscu = month.filter((w) => w.category === "muscu").length;
  const cardio = month.length - muscu;
  const toneClass = { good: "text-good", warn: "text-warn", flat: "text-ink" }[tone];

  return (
    <>
      <section aria-label="Série en cours" className="flex items-center gap-4">
        <span className={`font-display text-[84px] font-extrabold leading-[0.8] tracking-[-0.04em] tabular-nums ${streak > 0 ? "text-accent" : "text-faint"}`}>{streak}</span>
        <div>
          <p className="text-[19px] font-bold leading-tight">
            semaine{streak > 1 ? "s" : ""} d&apos;affilée
            <br />à {goal} séances ou plus
          </p>
          <p className="mt-1 text-[15px] text-muted">
            {streak > 0 && streak >= best ? "C'est ta meilleure série." : best > 0 ? `Ton record : ${best} semaine${best > 1 ? "s" : ""}.` : "Une semaine complète et c'est parti."}
          </p>
        </div>
      </section>

      <section aria-labelledby="trend-title" className="rounded-card bg-surface p-4">
        <h2 id="trend-title" className={`text-[19px] font-bold leading-tight ${toneClass}`}>
          {text}
        </h2>
        <p className="mt-1 text-[15px] text-muted">
          {recent} séance{recent > 1 ? "s" : ""} sur les 4 dernières semaines complètes, contre {before} sur les 4 d&apos;avant.
        </p>
      </section>

      <section aria-labelledby="weeks-title">
        <SectionTitle id="weeks-title" action={<Legend />}>
          Tes 12 semaines
        </SectionTitle>
        <div className="mt-3">
          <WeeklyBars title="Séances par semaine" bars={bars} goal={goal} />
        </div>
        <p className="mt-2 text-sm text-faint">Un bloc = une séance. En pâle, les semaines sous ton objectif de {goal} (pointillés). Touche une barre pour le détail.</p>
      </section>

      {month.length > 0 && (
        <section aria-labelledby="mix-title">
          <SectionTitle id="mix-title">Équilibre sur 4 semaines</SectionTitle>
          <div className="mt-2 flex h-11 gap-1 text-[15px] font-bold text-on-accent">
            {muscu > 0 && (
              <span className="flex items-center rounded-[10px] bg-accent px-3 whitespace-nowrap" style={{ flexGrow: muscu }}>
                {muscu} muscu
              </span>
            )}
            {cardio > 0 && (
              <span className="flex items-center justify-end rounded-[10px] bg-cardio px-3 whitespace-nowrap" style={{ flexGrow: cardio }}>
                {cardio} cardio
              </span>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function Strength({ rows, muscu, period, now }: { rows: Row[]; muscu: Awaited<ReturnType<typeof recentMuscu>>; period?: string; now: Date }) {
  const today = parisDay(now);
  const lifts = practicedExercises(muscu)
    .map((e) => ({ ...e, progress: exerciseProgress(muscu, e.key)! }))
    .map((e) => ({ ...e, last: e.progress.points.at(-1)!, trend: trendLabel(e.progress) }));
  const active = lifts.filter((e) => daysBetween(parisDay(e.last.at), today) <= 60);
  const old = lifts.filter((e) => !active.includes(e));
  const tracked = active.filter((e) => e.progress.sessions > 1);
  const up = tracked.filter((e) => e.trend.delta > 0).length;

  const splitPeriod = parseSplitPeriod(period);
  const days = SPLIT_PERIODS.find((p) => p.id === splitPeriod)!.days;
  const split = muscleSplit(muscu.filter((w) => now.getTime() - new Date(w.performed_at).getTime() < days * 86_400_000));
  const lifted = rows.filter((w) => w.category === "muscu");
  const tonnage = weeklySeries(rows, "muscu", WEEKS, now);

  if (lifts.length === 0) return <p className="text-muted">Pas encore de séance de muscu enregistrée.</p>;
  const list = (items: typeof lifts) => (
    <ul>
      {items.map((e) => (
        <li key={e.key} className="border-t border-surface first:border-t-0">
          <Link href={`/progres/${encodeURIComponent(e.key)}`} className="press grid min-h-[72px] grid-cols-[1fr_72px_64px] items-center gap-3 py-2.5">
            <span className="min-w-0">
              <span className="line-clamp-2 font-semibold leading-snug">{e.name}</span>
              <span className="block truncate text-sm text-faint">
                {e.last.detail}, {agoLabel(e.last.at, now)}
              </span>
            </span>
            <Sparkline values={e.progress.points.map((p) => p.value)} />
            <span className={`text-right text-[15px] font-bold tabular-nums ${e.trend.delta > 0 ? "text-good" : "text-faint"}`}>{e.trend.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      {tracked.length > 0 && (
        <p className="font-display text-[26px] font-extrabold leading-[1.12] tracking-[-0.015em] text-balance">
          {up} exercice{up > 1 ? "s" : ""} sur {tracked.length} en hausse depuis tes débuts
        </p>
      )}
      <section aria-labelledby="lifts-title">
        <SectionTitle id="lifts-title">Exercices</SectionTitle>
        {list(active)}
        {old.length > 0 && (
          <details>
            <summary className={`${buttonClass.quiet} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
              Plus pratiqués depuis 2 mois ({old.length})
            </summary>
            {list(old)}
          </details>
        )}
      </section>
      <MuscleSplit {...split} period={splitPeriod} hrefFor={(p) => `/progres?vue=force${p === "4s" ? "" : `&groupes=${p}`}`} />
      <section aria-labelledby="tonnage-title">
        <SectionTitle id="tonnage-title">Tonnes soulevées par semaine</SectionTitle>
        <div className="mt-3">
          <WeeklyBars title="Tonnes soulevées par semaine" bars={toBars(lifted, tonnage, now, (v) => `${fmt(v)} t`)} goal={null} color="bg-accent" />
        </div>
        <p className="mt-2 text-sm text-faint">Charge × répétitions. Le poids du corps n&apos;est pas compté : une semaine de tractions paraît légère.</p>
      </section>
    </>
  );
}

function Cardio({ rows, km, now }: { rows: Row[]; km: boolean; now: Date }) {
  if (rows.length === 0) return <p className="text-muted">Pas encore de séance de cardio enregistrée.</p>;
  const kmSeries = new Array<number>(WEEKS).fill(0);
  for (const w of rows) {
    const i = weekIndex(w.performed_at, WEEKS, now);
    if (i >= 0) kmSeries[i] += w.distance_km ?? 0;
  }
  const series = km ? kmSeries.map(round1) : weeklySeries(rows, "cardio", WEEKS, now);
  const month = rows.filter((w) => now.getTime() - new Date(w.performed_at).getTime() < 28 * 86_400_000);
  const minutes = month.reduce((t, w) => t + (w.duration_min ?? 0), 0);
  const runs = rows.filter((w) => w.cardio_type === "course" && w.distance_km && w.duration_min);
  const longest = [...runs].sort((a, b) => b.distance_km! - a.distance_km!)[0];
  // Allure : seulement les sorties d'au moins 3 km, un sprint de 500 m ne dit rien de l'endurance.
  const fastest = runs.filter((w) => w.distance_km! >= 3).sort((a, b) => a.duration_min! / a.distance_km! - b.duration_min! / b.distance_km!)[0];
  const padel = month.filter((w) => w.cardio_type === "padel").length;
  const runKm = month.filter((w) => w.cardio_type === "course").reduce((t, w) => t + (w.distance_km ?? 0), 0);
  const items: [string, string][] = [[minutes ? formatMinutes(minutes) : "0 h", "de cardio en 4 semaines"]];
  if (runs.length) items.push([`${fmt(round1(runKm))} km`, "courus en 4 semaines"]);
  if (longest) items.push([`${fmt(longest.distance_km!)} km`, `plus longue course, ${agoLabel(longest.performed_at, now)}`]);
  if (fastest) items.push([pace(fastest.duration_min, fastest.distance_km)!, `meilleure allure sur 3 km et plus, ${agoLabel(fastest.performed_at, now)}`]);
  if (rows.some((w) => w.cardio_type === "padel")) items.push([String(padel), `match${padel > 1 ? "s" : ""} de padel en 4 semaines`]);
  const best = rankRuns(rows).slice(0, 5);
  const title = km ? "Kilomètres par semaine" : "Heures par semaine";
  return (
    <>
      <section aria-labelledby="cardio-title">
        <SectionTitle
          id="cardio-title"
          action={
            <div className="w-[128px]">
              <Segmented
                size="sm"
                label="Unité"
                active={km ? "km" : "h"}
                items={[
                  { id: "h", label: "h", href: "/progres?vue=cardio" },
                  { id: "km", label: "km", href: "/progres?vue=cardio&unite=km" },
                ]}
              />
            </div>
          }
        >
          {title}
        </SectionTitle>
        <div className="mt-3">
          <WeeklyBars title={title} bars={toBars(rows, series, now, (v) => `${fmt(v)} ${km ? "km" : "h"}`)} goal={null} color="bg-cardio" />
        </div>
        <p className="mt-2 text-sm text-faint">Touche une barre pour voir les séances.</p>
      </section>
      <Stats items={items} />
      {best.length > 0 && (
        <section aria-labelledby="best-title">
          <SectionTitle id="best-title">Tes meilleures courses</SectionTitle>
          <ol className="mt-1">
            {best.map((w, i) => (
              <li key={w.id} className="border-t border-surface first:border-t-0">
                <Link href={`/seance/${w.id}`} className="press flex min-h-16 items-center gap-3.5 py-2.5">
                  <span className="font-display w-5 shrink-0 text-center text-[19px] font-extrabold text-faint">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{[`${formatNumber(w.distance_km!)} km`, w.elevation_m! > 0 && `${w.elevation_m} m D+`].filter(Boolean).join(" · ")}</span>
                    <span className="block truncate text-sm text-faint">
                      {formatShortDay(w.performed_at)} · {pace(w.duration_min, w.distance_km)}
                    </span>
                  </span>
                  <span className="font-display text-[22px] font-extrabold tabular-nums text-cardio">{formatMinutes(Math.round(w.score))}</span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-sm text-faint">Temps équivalent sur 10 km plat, à partir de {SCORE_MIN_KM} km. Plus c&apos;est bas, mieux c&apos;est.</p>
        </section>
      )}
    </>
  );
}

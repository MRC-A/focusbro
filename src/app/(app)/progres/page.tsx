import Link from "next/link";
import { CATEGORY_TABS, Tabs, parseCategory } from "@/components/Tabs";
import { ProgressChart } from "@/components/ProgressChart";
import { MuscleSplit, SPLIT_PERIODS, parseSplitPeriod, type SplitPeriod } from "@/components/MuscleSplit";
import { muscleSplit } from "@/lib/workouts/muscles";
import { exerciseProgress, practicedExercises } from "@/lib/workouts/progress";
import { formatNumber } from "@/lib/format";
import { redirect } from "next/navigation";
import { createClient, getUserId } from "@/lib/supabase/server";
import { pace } from "@/lib/workouts/advice";
import { bestSet, estimated1RM, fmt, formatSet, volume } from "@/lib/workouts/compare";
import { listWorkouts, recentMuscu } from "@/lib/workouts/queries";
import { monthCalendar, streakWeeks, weekIndex, weeklySeries } from "@/lib/workouts/stats";
import { WeeklyBars, type WeekBar, type WeekSession } from "@/components/WeeklyBars";
import { startOfWeek } from "@/lib/workouts/week";

const DAY = 86_400_000;
const WEEKS = 12;
const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "Europe/Paris" });
const dayNum = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "Europe/Paris" });
const dayShort = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "Europe/Paris" });
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });

function daysAgo(iso: string | undefined, now: number) {
  if (!iso) return "jamais";
  const d = Math.floor((now - new Date(iso).getTime()) / DAY);
  return d <= 0 ? "aujourd'hui" : d === 1 ? "hier" : `il y a ${d} j`;
}

type Kpi = { label: string; value: string; note: string; tone?: "good" | "warn" };

export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ type?: string; exo?: string; groupes?: string; unite?: string }> }) {
  const params = await searchParams;
  const tab = parseCategory(params.type);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const nowDate = new Date();
  const now = nowDate.getTime();
  const since = new Date(startOfWeek(nowDate).getTime() - 52 * 7 * DAY);

  const [{ data: profile }, workouts, muscu] = await Promise.all([
    supabase.from("profiles").select("weekly_goal").maybeSingle(),
    listWorkouts(supabase, { userId, since, limit: 1000 }),
    recentMuscu(supabase, { userId, since, limit: 400 }),
  ]);
  const goal = profile?.weekly_goal ?? 4;
  const volumeById = new Map(muscu.map((w) => [w.id, volume(w.exercises)]));
  const withVolume = workouts.map((w) => ({ ...w, volume: volumeById.get(w.id) ?? 0 }));

  // --- Graphique 12 semaines
  const cardioUnit: "h" | "km" = params.unite === "km" ? "km" : "h";
  let series = weeklySeries(withVolume, tab, WEEKS, nowDate);
  if (tab === "cardio" && cardioUnit === "km") {
    series = new Array<number>(WEEKS).fill(0);
    for (const w of withVolume) {
      const idx = w.category === "cardio" ? weekIndex(w.performed_at, WEEKS, nowDate) : -1;
      if (idx >= 0) series[idx] += w.distance_km ?? 0;
    }
    series = series.map((v) => Math.round(v * 10) / 10);
  }
  const chart = {
    tout: {
      title: "Séances par semaine",
      unit: "",
      long: (v: number) => `${fmt(v)} séance${v > 1 ? "s" : ""}`,
      help: "Nombre de séances (muscu et cardio) chaque semaine, du lundi au dimanche.",
      color: "bg-muted",
      ref: goal,
    },
    muscu: {
      title: "Tonnage muscu par semaine",
      unit: " t",
      long: (v: number) => `${fmt(v)} t`,
      help: "Poids total soulevé dans la semaine : charge × répétitions, toutes séries confondues (1 t = 1 000 kg).",
      color: "bg-accent",
      ref: null,
    },
    cardio: cardioUnit === "km" ? {
      title: "Kilomètres de cardio par semaine",
      unit: " km",
      long: (v: number) => `${fmt(v)} km`,
      help: "Distance totale de tes séances cardio chaque semaine (le padel sans distance ne compte pas).",
      color: "bg-cardio",
      ref: null,
    } : {
      title: "Heures de cardio par semaine",
      unit: " h",
      long: (v: number) => `${fmt(v)} h`,
      help: "Durée totale de tes séances cardio (course, padel…) chaque semaine, en heures.",
      color: "bg-cardio",
      ref: null,
    },
  }[tab];
  const max = Math.max(...series, chart.ref ?? 0, 1);
  const firstWeek = new Date(startOfWeek(nowDate).getTime() - (WEEKS - 1) * 7 * DAY);
  const sessionsByWeek: WeekSession[][] = Array.from({ length: WEEKS }, () => []);
  for (const w of [...withVolume].reverse()) {
    if (tab !== "tout" && w.category !== tab) continue;
    const idx = weekIndex(w.performed_at, WEEKS, nowDate);
    if (idx < 0) continue;
    const cardioBits = [
      w.duration_min ? (w.duration_min >= 60 ? `${Math.floor(w.duration_min / 60)} h ${String(Math.round(w.duration_min % 60)).padStart(2, "0")}` : `${Math.round(w.duration_min)} min`) : null,
      w.distance_km ? `${fmt(w.distance_km)} km` : null,
    ].filter(Boolean);
    sessionsByWeek[idx].push({
      id: w.id,
      title: w.title || (w.category === "muscu" ? "Muscu" : w.cardio_type ?? "Cardio"),
      day: dayShort.format(new Date(w.performed_at)).replace(/^./, (c) => c.toUpperCase()),
      value: w.category === "muscu" ? (w.volume ? `${formatNumber(Math.round(w.volume))} kg` : "") : cardioBits.join(" · "),
      cat: w.category,
    });
  }
  const bars: WeekBar[] = series.map((v, i) => {
    const from = new Date(firstWeek.getTime() + i * 7 * DAY);
    const to = new Date(from.getTime() + 6 * DAY);
    return {
      value: v,
      short: fmt(v),
      long: chart.long(v),
      tick: i === series.length - 1 ? "en cours" : i % 3 === 0 ? shortDate.format(from) : "",
      range: `du ${dayNum.format(from)} au ${shortDate.format(to)}`,
      sessions: sessionsByWeek[i],
    };
  });

  // --- Indicateurs
  const last28 = withVolume.filter((w) => now - new Date(w.performed_at).getTime() < 28 * DAY);
  const prev28 = withVolume.filter((w) => {
    const age = now - new Date(w.performed_at).getTime();
    return age >= 28 * DAY && age < 56 * DAY;
  });
  const lastOf = (cat: "muscu" | "cardio") => workouts.find((w) => w.category === cat);
  const thisMonth = workouts.filter((w) => {
    const d = new Date(w.performed_at);
    return d.getMonth() === nowDate.getMonth() && d.getFullYear() === nowDate.getFullYear();
  });

  let kpis: Kpi[];
  if (tab === "tout") {
    const streak = streakWeeks(withVolume, goal, nowDate);
    const lastMuscu = lastOf("muscu");
    const lastCardio = lastOf("cardio");
    kpis = [
      { label: "Séances / sem.", value: fmt(Math.round((last28.length / 4) * 10) / 10), note: "moyenne 4 sem." },
      { label: "Série en cours", value: `${streak} sem.`, note: `à ${goal}+ séances`, tone: streak > 0 ? "good" : undefined },
      {
        label: "Dernière muscu",
        value: daysAgo(lastMuscu?.performed_at, now),
        note: lastMuscu?.title || "—",
        tone: lastMuscu && now - new Date(lastMuscu.performed_at).getTime() > 5 * DAY ? "warn" : undefined,
      },
      {
        label: "Dernier cardio",
        value: daysAgo(lastCardio?.performed_at, now),
        note: lastCardio?.title || "—",
        tone: lastCardio && now - new Date(lastCardio.performed_at).getTime() > 5 * DAY ? "warn" : undefined,
      },
    ];
  } else if (tab === "muscu") {
    const vol = (l: typeof last28) => l.filter((w) => w.category === "muscu").reduce((t, w) => t + w.volume, 0);
    const v1 = vol(last28);
    const v0 = vol(prev28);
    const delta = v0 > 0 ? Math.round(((v1 - v0) / v0) * 100) : null;
    kpis = [
      { label: "Séances ce mois", value: String(thisMonth.filter((w) => w.category === "muscu").length), note: monthFmt.format(nowDate) },
      {
        label: "Volume 4 sem.",
        value: `${fmt(Math.round(v1 / 100) / 10)} t`,
        note: delta === null ? "pas de comparaison" : `${delta >= 0 ? "+" : ""}${delta} % vs 4 sem. avant`,
        tone: delta === null ? undefined : delta >= 0 ? "good" : "warn",
      },
    ];
  } else {
    const cardio28 = last28.filter((w) => w.category === "cardio");
    const runs = cardio28.filter((w) => w.cardio_type === "course");
    const km = runs.reduce((t, w) => t + (w.distance_km ?? 0), 0);
    const hours = cardio28.reduce((t, w) => t + (w.duration_min ?? 0), 0) / 60;
    const padel = thisMonth.filter((w) => w.cardio_type === "padel");
    const longest = workouts
      .filter((w) => w.cardio_type === "course" && w.distance_km)
      .sort((a, b) => (b.distance_km ?? 0) - (a.distance_km ?? 0))[0];
    kpis = [
      { label: "Course · km / 28 j", value: fmt(Math.round(km * 10) / 10), note: `${runs.length} sortie${runs.length > 1 ? "s" : ""}` },
      { label: "Cardio · 28 j", value: `${fmt(Math.round(hours * 10) / 10)} h`, note: `${cardio28.length} séance${cardio28.length > 1 ? "s" : ""}` },
      {
        label: "Padel ce mois",
        value: String(padel.length),
        note: `${fmt(Math.round((padel.reduce((t, w) => t + (w.duration_min ?? 0), 0) / 60) * 10) / 10)} h au total`,
      },
      {
        label: "Plus longue course",
        value: longest ? `${fmt(longest.distance_km!)} km` : "—",
        note: longest ? pace(longest.duration_min, longest.distance_km) ?? shortDate.format(new Date(longest.performed_at)) : "sur 12 mois",
      },
    ];
  }

  // --- Records muscu : meilleure série par exercice (exercices les plus pratiqués)
  const records =
    tab === "muscu"
      ? [
          ...muscu
            .flatMap((w) => w.exercises.map((e) => ({ ...e, at: w.performed_at })))
            .reduce((m, e) => {
              const key = e.name.trim().toLowerCase();
              const cur = m.get(key) ?? { name: e.name, count: 0, sets: [] as typeof e.sets, lastAt: e.at, loadType: e.load_type ?? null };
              cur.count++;
              cur.loadType ??= e.load_type ?? null;
              cur.sets.push(...e.sets);
              m.set(key, cur);
              return m;
            }, new Map<
              string,
              { name: string; count: number; sets: { reps: number; weight_kg: number | null }[]; lastAt: string; loadType: string | null }
            >())
            .values(),
        ]
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)
          .map((r) => {
            const best = r.loadType === "temps" ? [...r.sets].sort((a, b) => b.reps - a.reps)[0] ?? null : bestSet(r.sets);
            const orm = best && r.loadType !== "temps" ? estimated1RM(best) : null;
            return { key: r.name.trim().toLowerCase(), name: r.name, best: formatSet(best, r.loadType), orm: orm ? `${fmt(Math.round(orm * 10) / 10)} kg` : "—", count: r.count };
          })
      : [];

  // --- Courbes par exercice (onglet Muscu)
  const exercises = tab === "muscu" ? practicedExercises(muscu) : [];
  const selectedKey = exercises.find((e) => e.key === params.exo?.toLowerCase())?.key ?? exercises[0]?.key;
  const progress = selectedKey ? exerciseProgress(muscu, selectedKey) : null;
  const pickable = exercises.slice(0, 16);
  if (selectedKey && !pickable.some((e) => e.key === selectedKey)) pickable.push(exercises.find((e) => e.key === selectedKey)!);

  // --- Groupes musculaires (onglet Muscu)
  const splitPeriod = parseSplitPeriod(params.groupes);
  const splitDays = SPLIT_PERIODS.find((p) => p.id === splitPeriod)!.days;
  const split = muscleSplit(muscu.filter((w) => now - new Date(w.performed_at).getTime() < splitDays * DAY));
  const progresHref = (o: { exo?: string; groupes?: SplitPeriod }) => {
    const q = new URLSearchParams({ type: "muscu" });
    if (o.exo) q.set("exo", o.exo);
    if (o.groupes && o.groupes !== "4s") q.set("groupes", o.groupes);
    return `/progres?${q.toString()}`;
  };

  // --- Calendrier du mois : seulement la catégorie de l'onglet
  const calWorkouts = tab === "tout" ? workouts : workouts.filter((w) => w.category === tab);
  const cal = monthCalendar(calWorkouts, nowDate.getFullYear(), nowDate.getMonth());
  const activeDays = cal.filter((c) => c && c.cats.length > 0).length;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-[26px] font-bold tracking-tight">Progrès</h1>
      <Tabs items={CATEGORY_TABS("/progres")} active={tab} />

      <section aria-labelledby="chart-title" className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between">
            <h2 id="chart-title" className="text-[15px] font-semibold">
              {chart.title}
            </h2>
            <span className="text-xs text-faint">{WEEKS} dernières sem.</span>
          </div>
          {tab === "cardio" && (
            <nav aria-label="Unité" className="my-1 flex w-fit rounded-full border border-line p-0.5 text-xs">
              {(["h", "km"] as const).map((u) => (
                <Link
                  key={u}
                  href={u === "km" ? "/progres?type=cardio&unite=km" : "/progres?type=cardio"}
                  scroll={false}
                  aria-current={u === cardioUnit ? "true" : undefined}
                  className={`rounded-full px-3.5 py-1.5 ${u === cardioUnit ? "bg-cardio font-semibold text-bg" : "text-muted"}`}
                >
                  {u === "h" ? "Heures" : "Kilomètres"}
                </Link>
              ))}
            </nav>
          )}
          <p className="text-xs text-faint">{chart.help} Touche une barre pour voir le détail.</p>
        </div>
        <div className="flex gap-4 text-sm">
          <p>
            <span className="text-faint">Cette semaine </span>
            <span className="font-semibold">{chart.long(series.at(-1) ?? 0)}</span>
          </p>
          <p>
            <span className="text-faint">Moyenne </span>
            <span className="font-semibold">{chart.long(Math.round((series.reduce((t, v) => t + v, 0) / series.length) * 10) / 10)}</span>
          </p>
        </div>
        <WeeklyBars title={chart.title} bars={bars} max={max} goal={chart.ref} color={chart.color} />
        {chart.ref !== null && <p className="text-[11px] text-faint">Pointillés : ton objectif de {chart.ref} séances par semaine.</p>}
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        {kpis.map((k) => (
          <div key={k.label} className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-3.5">
            <span className="text-xs text-faint">{k.label}</span>
            <span className="font-display text-[22px] font-bold leading-tight">{k.value}</span>
            <span className={`truncate text-xs ${k.tone === "good" ? "text-good" : k.tone === "warn" ? "text-warn" : "text-faint"}`}>
              {k.note}
            </span>
          </div>
        ))}
      </div>

      {tab === "muscu" && pickable.length > 0 && (
        <section aria-labelledby="curves-title" className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]">
          <h2 id="curves-title" className="text-[15px] font-semibold">
            Progression par exercice
          </h2>
          <nav aria-label="Choisir un exercice" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {pickable.map((e) => (
              <Link
                key={e.key}
                href={progresHref({ exo: e.key, groupes: splitPeriod })}
                scroll={false}
                aria-current={e.key === selectedKey ? "true" : undefined}
                className={`flex h-9 shrink-0 items-center rounded-full border px-3 text-xs ${
                  e.key === selectedKey ? "border-accent bg-accent-dim font-semibold text-accent" : "border-line text-muted"
                }`}
              >
                {e.name}
              </Link>
            ))}
          </nav>
          {progress && progress.points.length > 0 ? (
            <ProgressChart progress={progress} />
          ) : (
            <p className="text-sm text-muted">Pas encore de séance pour cet exercice.</p>
          )}
        </section>
      )}

      {tab === "muscu" && (
        <MuscleSplit
          {...split}
          period={splitPeriod}
          hrefFor={(p) => progresHref({ exo: selectedKey, groupes: p })}
        />
      )}

      {tab === "muscu" && (
        <section aria-labelledby="records-title" className="flex flex-col gap-2 rounded-[20px] border border-line bg-surface p-[18px]">
          <h2 id="records-title" className="text-[15px] font-semibold">
            Meilleures séries (12 mois)
          </h2>
          {records.length > 2 && <p className="-mt-1 text-xs text-faint">Fais glisser, touche une carte pour voir sa courbe.</p>}
          {records.length === 0 ? (
            <p className="text-sm text-muted">Enregistre tes premières séances muscu pour voir tes records.</p>
          ) : (
            <ul className="-mx-[18px] flex snap-x snap-mandatory gap-2 overflow-x-auto px-[18px] pb-1 [scrollbar-width:none]">
              {records.map((r) => (
                <li key={r.key} className="w-[148px] shrink-0 snap-start">
                  <Link
                    href={progresHref({ exo: r.key, groupes: splitPeriod })}
                    scroll={false}
                    className="flex h-full flex-col gap-1.5 rounded-2xl border border-line bg-bg p-3 active:bg-line"
                  >
                    <span className="line-clamp-2 min-h-[2.5em] text-xs leading-tight text-muted">{r.name}</span>
                    <span className="font-display text-[17px] font-bold leading-tight">{r.best}</span>
                    <span className="text-[11px] text-faint">
                      {r.orm === "—" ? `${r.count} séance${r.count > 1 ? "s" : ""}` : `1RM est. ${r.orm}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="cal-title" className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]">
        <div className="flex items-baseline justify-between">
          <h2 id="cal-title" className="text-[15px] font-semibold">
            Calendrier
          </h2>
          <span className="text-xs text-faint">
            {monthFmt.format(nowDate)} · {activeDays} jour{activeDays > 1 ? "s" : ""} actif{activeDays > 1 ? "s" : ""}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-[5px]">
          {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
            <span key={i} className="text-center text-[10px] text-faint">
              {d}
            </span>
          ))}
          {cal.map((c, i) =>
            c === null ? (
              <span key={i} />
            ) : (
              <span
                key={i}
                title={`${c.day} : ${c.cats.join(" + ") || "repos"}`}
                className={`flex aspect-square items-center justify-center rounded-md text-[10px] ${
                  c.cats.length === 2
                    ? "bg-[linear-gradient(90deg,var(--color-accent)_50%,var(--color-cardio)_50%)] text-bg"
                    : c.cats[0] === "muscu"
                      ? "bg-accent text-bg"
                      : c.cats[0] === "cardio"
                        ? "bg-cardio text-bg"
                        : "bg-line text-faint"
                }`}
              >
                {c.day}
              </span>
            ),
          )}
        </div>
        <div className="flex gap-3.5 text-xs text-muted">
          {tab !== "cardio" && (
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-[3px] bg-accent" />
              Muscu
            </span>
          )}
          {tab !== "muscu" && (
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-[3px] bg-cardio" />
              Cardio
            </span>
          )}
          {tab === "tout" && (
            <span className="flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-[3px] bg-[linear-gradient(90deg,var(--color-accent)_50%,var(--color-cardio)_50%)]" />
              Les deux
            </span>
          )}
        </div>
      </section>
      <p className="text-center text-xs text-faint">{formatNumber(calWorkouts.length)} séances sur 12 mois.</p>
    </div>
  );
}

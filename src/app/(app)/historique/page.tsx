import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActivityCalendar } from "@/components/ActivityCalendar";
import { buttonClass, PageTitle, Segmented } from "@/components/ui";
import { WorkoutList } from "@/components/WorkoutList";
import { createClient, getUserId } from "@/lib/supabase/server";
import { activityCalendar, DEFAULT_PERIOD, parsePeriod, PERIODS } from "@/lib/workouts/calendar";
import { listWorkouts } from "@/lib/workouts/queries";
import type { WorkoutSummary } from "@/lib/workouts/types";

export const metadata: Metadata = { title: "Journal" };

const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });
const FILTERS = [
  { id: "tout", label: "Tout" },
  { id: "muscu", label: "Muscu" },
  { id: "cardio", label: "Cardio" },
] as const;
const FIRST = 40;

export default async function JournalPage({ searchParams }: { searchParams: Promise<{ type?: string; periode?: string; tout?: string }> }) {
  const params = await searchParams;
  const type = FILTERS.find((f) => f.id === params.type)?.id ?? "tout";
  const period = parsePeriod(params.periode);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const all = await listWorkouts(supabase, { userId, limit: 1000 });
  const workouts = type === "tout" ? all : all.filter((w) => w.category === type);
  const shown = params.tout === "1" ? workouts : workouts.slice(0, FIRST);

  const href = (o: { type?: string; periode?: number; tout?: boolean }) => {
    const q = new URLSearchParams();
    if ((o.type ?? type) !== "tout") q.set("type", o.type ?? type);
    if ((o.periode ?? period) !== DEFAULT_PERIOD) q.set("periode", String(o.periode ?? period));
    if (o.tout) q.set("tout", "1");
    const s = q.toString();
    return s ? `/historique?${s}` : "/historique";
  };

  const counts = new Map<string, number>();
  for (const w of workouts) counts.set(monthFmt.format(new Date(w.performed_at)), (counts.get(monthFmt.format(new Date(w.performed_at))) ?? 0) + 1);
  const groups = new Map<string, WorkoutSummary[]>();
  for (const w of shown) {
    const key = monthFmt.format(new Date(w.performed_at));
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }

  if (all.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PageTitle>Journal</PageTitle>
        <p className="text-muted">Tes séances s&apos;empileront ici, avec un calendrier pour voir ta régularité.</p>
        <Link href="/seance/nouvelle" className={buttonClass.primary}>
          Ajouter une séance
        </Link>
      </div>
    );
  }

  const calendar = activityCalendar(workouts, period);
  const total = calendar.reduce((n, m) => n + m.count, 0);
  return (
    <div className="flex flex-col gap-6">
      <PageTitle>Journal</PageTitle>
      <Segmented label="Type de séance" items={FILTERS.map((f) => ({ ...f, href: href({ type: f.id }) }))} active={type} />

      <section aria-labelledby="calendar-title">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="calendar-title" className="leading-none">
            <span className="font-display text-[34px] font-extrabold leading-none tabular-nums">{total}</span>{" "}
            <span className="text-[15px] text-muted">séance{total > 1 ? "s" : ""}</span>
          </h2>
          <div className="w-[196px]">
            <Segmented size="sm" label="Nombre de mois affichés" items={PERIODS.map((p) => ({ id: String(p), label: p === 1 ? "1 m" : `${p} m`, href: href({ periode: p }) }))} active={String(period)} />
          </div>
        </div>
        <ActivityCalendar months={calendar} />
      </section>

      {[...groups].map(([month, list]) => (
        <section key={month} aria-label={month}>
          <h2 className="mb-1 flex items-baseline justify-between">
            <span className="text-[17px] font-bold first-letter:uppercase">{month}</span>
            <span className="text-sm text-faint">
              {counts.get(month)} séance{counts.get(month)! > 1 ? "s" : ""}
            </span>
          </h2>
          <WorkoutList workouts={list} />
        </section>
      ))}
      {shown.length < workouts.length && (
        <Link href={href({ tout: true })} scroll={false} className={buttonClass.secondary}>
          Voir les {workouts.length - shown.length} plus anciennes
        </Link>
      )}
    </div>
  );
}

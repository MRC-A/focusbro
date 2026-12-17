import Link from "next/link";
import { CATEGORY_TABS, Tabs, parseCategory } from "@/components/Tabs";
import { WorkoutList } from "@/components/WorkoutList";
import { redirect } from "next/navigation";
import { createClient, getUserId } from "@/lib/supabase/server";
import { listWorkouts } from "@/lib/workouts/queries";
import type { WorkoutSummary } from "@/lib/workouts/types";

const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "Europe/Paris" });

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const category = parseCategory((await searchParams).type);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const workouts = await listWorkouts(supabase, { userId, category: category === "tout" ? undefined : category, limit: 300 });

  const groups = new Map<string, WorkoutSummary[]>();
  for (const w of workouts) {
    const key = monthFmt.format(new Date(w.performed_at));
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-[26px] font-bold tracking-tight">Historique</h1>
      <Tabs items={CATEGORY_TABS("/historique")} active={category} />
      {workouts.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-[20px] border border-line bg-surface p-[18px] text-sm text-muted">
          <p>Aucune séance pour l&apos;instant.</p>
          <Link href="/seance/nouvelle" className="flex h-11 items-center rounded-xl bg-accent px-4 font-semibold text-bg">
            Ajouter une séance
          </Link>
        </div>
      ) : (
        [...groups].map(([month, list]) => (
          <section key={month} aria-label={month} className="flex flex-col gap-2">
            <h2 className="mt-1 text-xs font-semibold uppercase tracking-wider text-faint">
              {month} · {list.length} séance{list.length > 1 ? "s" : ""}
            </h2>
            <WorkoutList workouts={list} />
          </section>
        ))
      )}
    </div>
  );
}

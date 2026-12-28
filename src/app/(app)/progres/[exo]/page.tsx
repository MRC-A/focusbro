import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SubHeader } from "@/components/BackButton";
import { ProgressChart } from "@/components/ProgressChart";
import { Icon, SectionTitle } from "@/components/ui";
import { formatShortDay } from "@/lib/format";
import { createClient, getUserId } from "@/lib/supabase/server";
import { nextTimeAdvice } from "@/lib/workouts/advice";
import { bestByExercise, compareExercise, formatSets } from "@/lib/workouts/compare";
import { loadTypeOf, parseEquipment } from "@/lib/workouts/loads";
import { normalizeExerciseName } from "@/lib/workouts/names";
import { exerciseProgress } from "@/lib/workouts/progress";
import { recentMuscu } from "@/lib/workouts/queries";

export const metadata: Metadata = { title: "Exercice" };

export default async function ExercisePage({ params }: { params: Promise<{ exo: string }> }) {
  const raw = (await params).exo;
  let key: string;
  try {
    key = normalizeExerciseName(decodeURIComponent(raw));
  } catch {
    notFound();
  }
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const [sessions, { data: profile }] = await Promise.all([
    recentMuscu(supabase, { userId, limit: 400 }),
    supabase.from("profiles").select("equipment").eq("id", userId).maybeSingle(),
  ]);
  const progress = exerciseProgress(sessions, key);
  if (!progress) notFound();

  const history = sessions.flatMap((w) => w.exercises.filter((e) => normalizeExerciseName(e.name) === key && e.sets.length > 0).map((e) => ({ id: w.id, at: w.performed_at, e })));
  const [last, before] = history;
  const loadType = loadTypeOf(last.e);
  const best = bestByExercise([{ exercises: history.slice(1).map((h) => h.e) }]).get(key);
  const c = compareExercise(progress.name, last.e.sets, before?.e.sets, { best, unit: loadType === "temps" ? "s" : "reps" });

  return (
    <div className="flex flex-col gap-6">
      <SubHeader href="/progres?vue=force" back="Progrès" title={progress.name} sub={`${progress.sessions} séance${progress.sessions > 1 ? "s" : ""}`} />
      <ProgressChart progress={progress} />
      <p className="rounded-card bg-surface p-4 leading-snug">
        <span className="block text-[15px] text-faint">Prochaine fois</span>
        <b>{nextTimeAdvice(c, { sets: last.e.sets, loadType, equipment: parseEquipment(profile?.equipment) })}</b>
      </p>
      <section aria-labelledby="history-title">
        <SectionTitle id="history-title">Historique</SectionTitle>
        <ul>
          {history.map((h) => (
            <li key={h.id} className="border-t border-surface first:border-t-0">
              <Link href={`/seance/${h.id}`} className="press flex min-h-14 items-center gap-3 py-2.5">
                <span className="w-[92px] shrink-0 text-[15px] text-faint">{formatShortDay(h.at)}</span>
                <span className="min-w-0 flex-1 text-[15px] font-semibold tabular-nums">{formatSets(h.e.sets, loadTypeOf(h.e))}</span>
                <Icon name="chevron" size={18} className="text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

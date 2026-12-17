import Link from "next/link";
import { BackButton } from "@/components/BackButton";
import { redirect } from "next/navigation";
import { createClient, getUserId } from "@/lib/supabase/server";
import { lastSetsByExercise, recentMuscu } from "@/lib/workouts/queries";
import { getPlan } from "@/lib/workouts/plans";
import { normalizeExerciseName } from "@/lib/workouts/compare";
import { parseEquipment, type LoadType } from "@/lib/workouts/loads";
import { MuscuLogger } from "./MuscuLogger";

export default async function NewMuscuPage({ searchParams }: { searchParams: Promise<{ depuis?: string; plan?: string }> }) {
  const { depuis, plan: planId } = await searchParams;
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const [recent, plan, { data: profile }] = await Promise.all([
    recentMuscu(supabase, { userId, limit: 80 }),
    planId && /^[0-9a-f-]{36}$/i.test(planId) ? getPlan(supabase, planId) : null,
    supabase.from("profiles").select("equipment").eq("id", userId).maybeSingle(),
  ]);
  const planned = plan && plan.category === "muscu" && !plan.done_workout_id ? plan : null;

  const lastSets = Object.fromEntries(lastSetsByExercise(recent));
  // Dernier type de charge utilisé pour chaque exercice.
  const loadTypes: Record<string, LoadType> = {};
  for (const w of recent)
    for (const e of w.exercises) {
      const key = normalizeExerciseName(e.name);
      if (e.load_type && !(key in loadTypes)) loadTypes[key] = e.load_type;
    }
  const knownExercises = [...new Map(recent.flatMap((w) => w.exercises.map((e) => [e.name.toLowerCase(), e.name]))).values()];

  // Modèles : la dernière séance de chaque nom.
  const templates = [...new Map(recent.filter((w) => w.title).map((w) => [w.title.toLowerCase(), w])).values()]
    .slice(0, 6);
  const source = planned
    ? { id: planned.id, title: planned.title, exercises: planned.exercises }
    : depuis
      ? recent.find((w) => w.id === depuis)
      : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <BackButton href="/seance/nouvelle" />
        <div>
          <h1 className="font-display text-[22px] font-bold">{source ? source.title || "Muscu" : "Séance muscu"}</h1>
          {source && (
            <p className="text-xs text-faint">
              {planned ? "Séance préparée : ajuste ce que tu fais vraiment" : "Reprise de ta dernière séance, avec ses charges"}
            </p>
          )}
        </div>
      </div>

      {!source && templates.length > 0 && (
        <nav aria-label="Reprendre une séance" className="flex flex-col gap-2">
          <p className="text-sm text-muted">Reprendre une séance</p>
          <div className="flex flex-wrap gap-2">
            {templates.map((t) => (
              <Link
                key={t.id}
                href={`/seance/nouvelle/muscu?depuis=${t.id}`}
                className="flex h-11 items-center rounded-full border border-line bg-surface px-4 text-sm"
              >
                {t.title}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {planned?.notes && (
        <p className="whitespace-pre-line rounded-2xl border border-line bg-surface p-3 text-sm text-muted">{planned.notes}</p>
      )}

      <MuscuLogger
        key={source?.id ?? "vierge"}
        template={source ? { title: source.title, exercises: source.exercises } : undefined}
        planId={planned?.id}
        lastSets={lastSets}
        knownExercises={knownExercises}
        loadTypes={loadTypes}
        equipment={parseEquipment(profile?.equipment)}
      />
    </div>
  );
}

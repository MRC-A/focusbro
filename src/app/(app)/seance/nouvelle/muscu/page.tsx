import Link from "next/link";
import { BackButton } from "@/components/BackButton";
import { redirect } from "next/navigation";
import { createClient, getUserId } from "@/lib/supabase/server";
import { lastSetsByExercise, recentMuscu } from "@/lib/workouts/queries";
import { MuscuLogger } from "./MuscuLogger";

export default async function NewMuscuPage({ searchParams }: { searchParams: Promise<{ depuis?: string }> }) {
  const { depuis } = await searchParams;
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const recent = await recentMuscu(supabase, { userId, limit: 80 });

  const lastSets = Object.fromEntries(lastSetsByExercise(recent));
  const knownExercises = [...new Map(recent.flatMap((w) => w.exercises.map((e) => [e.name.toLowerCase(), e.name]))).values()];

  // Modèles : la dernière séance de chaque nom.
  const templates = [...new Map(recent.filter((w) => w.title).map((w) => [w.title.toLowerCase(), w])).values()]
    .slice(0, 6);
  const source = depuis ? recent.find((w) => w.id === depuis) : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <BackButton href="/seance/nouvelle" />
        <div>
          <h1 className="font-display text-[22px] font-bold">{source ? source.title || "Muscu" : "Séance muscu"}</h1>
          {source && <p className="text-xs text-faint">Reprise de ta dernière séance, avec ses charges</p>}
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

      <MuscuLogger
        key={source?.id ?? "vierge"}
        template={source ? { title: source.title, exercises: source.exercises } : undefined}
        lastSets={lastSets}
        knownExercises={knownExercises}
      />
    </div>
  );
}

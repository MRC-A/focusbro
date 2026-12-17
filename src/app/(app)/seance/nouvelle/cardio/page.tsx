import { BackButton } from "@/components/BackButton";
import { CARDIO_TYPES, type CardioType } from "@/lib/workouts/schema";
import { createClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/workouts/plans";
import { CardioForm } from "./CardioForm";

export default async function NewCardioPage({ searchParams }: { searchParams: Promise<{ type?: string; plan?: string }> }) {
  const { type, plan: planId } = await searchParams;
  const plan = planId && /^[0-9a-f-]{36}$/i.test(planId) ? await getPlan(await createClient(), planId) : null;
  const planned = plan && plan.category === "cardio" && !plan.done_workout_id ? plan : null;
  const initial =
    planned?.cardio_type ?? ((CARDIO_TYPES as readonly string[]).includes(type ?? "") ? (type as CardioType) : "course");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <BackButton href="/seance/nouvelle" />
        <div>
          <h1 className="font-display text-[22px] font-bold">{planned?.title || "Séance cardio"}</h1>
          {planned && <p className="text-xs text-faint">Séance préparée : note ce que tu as vraiment fait</p>}
        </div>
      </div>
      {planned?.notes && (
        <p className="whitespace-pre-line rounded-2xl border border-line bg-surface p-3 text-sm text-muted">{planned.notes}</p>
      )}
      <CardioForm
        initialType={initial}
        plan={
          planned
            ? { id: planned.id, title: planned.title, duration_min: planned.duration_min, distance_km: planned.distance_km }
            : undefined
        }
      />
    </div>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SubHeader } from "@/components/BackButton";
import { createClient, getUserId } from "@/lib/supabase/server";
import { getPlan } from "@/lib/workouts/plans";
import { listWorkouts } from "@/lib/workouts/queries";
import { CARDIO_TYPES, frequentCardio } from "@/lib/workouts/schema";
import { CardioForm } from "./CardioForm";

export const metadata: Metadata = { title: "Séance cardio" };

export default async function NewCardioPage({ searchParams }: { searchParams: Promise<{ type?: string; plan?: string }> }) {
  const { type, plan: planId } = await searchParams;
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const [plan, past] = await Promise.all([
    planId && /^[0-9a-f-]{36}$/i.test(planId) ? getPlan(supabase, planId) : null,
    listWorkouts(supabase, { userId, category: "cardio", limit: 60 }),
  ]);
  const planned = plan && plan.category === "cardio" && !plan.done_workout_id ? plan : null;
  const order = frequentCardio(past);
  const initial = planned?.cardio_type ?? CARDIO_TYPES.find((t) => t === type) ?? order[0];
  return (
    <div className="flex flex-col gap-5">
      <SubHeader href={planned ? "/" : "/seance/nouvelle"} title={planned?.title || "Séance cardio"} sub={planned ? "Note ce que tu as vraiment fait" : undefined} />
      {planned?.notes && <p className="whitespace-pre-line text-[15px] text-muted">{planned.notes}</p>}
      <CardioForm
        order={order}
        planId={planned?.id}
        initial={{ type: initial, title: planned?.title ?? "", duration_min: planned?.duration_min ?? null, distance_km: planned?.distance_km ?? null }}
      />
    </div>
  );
}

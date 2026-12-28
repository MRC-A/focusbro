import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SubHeader } from "@/components/BackButton";
import { workoutLabel } from "@/components/WorkoutList";
import { createClient, getUserId } from "@/lib/supabase/server";
import { lastSetsByExercise, getWorkout, recentMuscu } from "@/lib/workouts/queries";
import { CARDIO_TYPES } from "@/lib/workouts/schema";
import { CardioForm } from "../../nouvelle/cardio/CardioForm";
import { MuscuEditor } from "./MuscuEditor";

export const metadata: Metadata = { title: "Corriger la séance" };

export default async function EditWorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const w = await getWorkout(supabase, id);
  if (!w || w.user_id !== userId) notFound();
  const recent = w.category === "muscu" ? await recentMuscu(supabase, { userId, limit: 60 }) : [];

  return (
    <div className="flex flex-col gap-6 pb-[calc(24px+env(safe-area-inset-bottom))]">
      <SubHeader href={`/seance/${id}`} title="Corriger la séance" sub={workoutLabel(w)} />
      {w.category === "cardio" ? (
        <CardioForm
          editId={w.id}
          order={[...CARDIO_TYPES]}
          initial={{ ...w, type: w.cardio_type ?? "autre" }}
        />
      ) : (
        <MuscuEditor workout={w} known={[...new Set(recent.flatMap((r) => r.exercises.map((e) => e.name)))]} lastSets={Object.fromEntries(lastSetsByExercise(recent))} />
      )}
    </div>
  );
}

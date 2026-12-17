import { BackButton } from "@/components/BackButton";
import { CARDIO_TYPES, type CardioType } from "@/lib/workouts/schema";
import { CardioForm } from "./CardioForm";

export default async function NewCardioPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams;
  const initial = (CARDIO_TYPES as readonly string[]).includes(type ?? "") ? (type as CardioType) : "course";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <BackButton href="/seance/nouvelle" />
        <h1 className="font-display text-[22px] font-bold">Séance cardio</h1>
      </div>
      <CardioForm initialType={initial} />
    </div>
  );
}

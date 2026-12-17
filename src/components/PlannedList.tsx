import Link from "next/link";
import { deletePlan } from "@/app/(app)/seance/actions";
import { formatNumber } from "@/lib/format";
import { planDayLabel, type Plan } from "@/lib/workouts/plans";
import { CARDIO_LABELS } from "@/lib/workouts/schema";

const kg = (n: number | null) => (n === null ? "PDC" : `${formatNumber(n)} kg`);

function exerciseLine(e: Plan["exercises"][number]) {
  const first = e.sets[0];
  const same = e.sets.every((s) => s.reps === first.reps && s.weight_kg === first.weight_kg);
  return same
    ? `${e.sets.length} × ${first.reps} à ${kg(first.weight_kg)}`
    : e.sets.map((s) => `${s.reps} × ${kg(s.weight_kg)}`).join(", ");
}

export function PlannedList({ plans, today }: { plans: Plan[]; today: string }) {
  return (
    <ul className="flex flex-col gap-2">
      {plans.map((p) => {
        const muscu = p.category === "muscu";
        const label = p.title || (muscu ? "Muscu" : CARDIO_LABELS[p.cardio_type ?? "autre"]);
        const late = p.planned_for < today;
        return (
          <li key={p.id} className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4">
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className={`mt-1 h-9 w-1.5 rounded-full ${muscu ? "bg-accent" : "bg-cardio"}`} />
              <div className="flex-1">
                <p className={`text-xs ${late ? "text-warn" : "text-faint"}`}>Prévue {planDayLabel(p.planned_for, today)}</p>
                <p className="font-semibold">{label}</p>
                {!muscu && (
                  <p className="text-xs text-muted">
                    {CARDIO_LABELS[p.cardio_type ?? "autre"]}
                    {p.duration_min ? ` · ${p.duration_min} min` : ""}
                    {p.distance_km ? ` · ${formatNumber(p.distance_km)} km` : ""}
                  </p>
                )}
              </div>
            </div>
            {muscu && (
              <ul className="flex flex-col gap-1 text-sm">
                {p.exercises.map((e, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="text-ink">{e.name}</span>
                    <span className="shrink-0 text-right text-muted">{exerciseLine(e)}</span>
                  </li>
                ))}
              </ul>
            )}
            {p.notes && <p className="whitespace-pre-line text-xs text-muted">{p.notes}</p>}
            <div className="flex gap-2">
              <Link
                href={`/seance/nouvelle/${p.category}?plan=${p.id}`}
                className="flex h-11 flex-1 items-center justify-center rounded-xl bg-accent font-bold text-bg"
              >
                Commencer
              </Link>
              <form action={deletePlan}>
                <input type="hidden" name="id" value={p.id} />
                <button type="submit" className="h-11 rounded-xl border border-line px-4 text-sm text-muted">
                  Retirer
                </button>
              </form>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

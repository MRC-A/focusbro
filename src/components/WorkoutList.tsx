import Link from "next/link";
import { formatNumber, formatShortDay } from "@/lib/format";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import type { WorkoutSummary } from "@/lib/workouts/types";
import { catBg, Icon } from "./ui";

type Labelled = Pick<WorkoutSummary, "title" | "category" | "cardio_type">;

export function workoutLabel(w: Labelled) {
  return w.title || (w.category === "muscu" ? "Muscu" : CARDIO_LABELS[w.cardio_type ?? "autre"]);
}

export function formatMinutes(min: number) {
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}` : `${min} min`;
}

/** « Mar. 22 déc. · Padel · 1 h 30 · 5,2 km » (sans la date si la liste est déjà rangée par jour) */
export function workoutMeta(w: WorkoutSummary, { date = true } = {}) {
  return [
    date && formatShortDay(w.performed_at),
    w.category === "cardio" && w.title && CARDIO_LABELS[w.cardio_type ?? "autre"],
    w.duration_min && formatMinutes(w.duration_min),
    w.distance_km && `${formatNumber(w.distance_km)} km`,
  ]
    .filter(Boolean)
    .join(" · ");
}

function WorkoutRow({ w }: { w: WorkoutSummary }) {
  return (
    <div className="flex min-h-16 items-center gap-3">
      <Link href={`/seance/${w.id}`} className="press flex min-w-0 flex-1 items-center gap-3.5 py-2.5">
        <span aria-hidden="true" className={`h-9 w-1.5 shrink-0 rounded-full ${catBg(w.category)}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{workoutLabel(w)}</span>
          <span className="block truncate text-sm text-faint">{workoutMeta(w)}</span>
        </span>
        <Icon name="chevron" size={18} className="text-faint" />
      </Link>
    </div>
  );
}

export function WorkoutList({ workouts }: { workouts: WorkoutSummary[] }) {
  return (
    <ul>
      {workouts.map((w) => (
        <li key={w.id} className="border-t border-surface first:border-t-0">
          <WorkoutRow w={w} />
        </li>
      ))}
    </ul>
  );
}

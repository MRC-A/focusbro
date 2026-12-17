import Link from "next/link";
import { formatNumber, formatShortDay } from "@/lib/format";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import type { WorkoutSummary } from "@/lib/workouts/types";

export function workoutLabel(w: Pick<WorkoutSummary, "title" | "category" | "cardio_type">) {
  if (w.title) return w.title;
  return w.category === "muscu" ? "Muscu" : CARDIO_LABELS[w.cardio_type ?? "autre"];
}

export function WorkoutList({ workouts }: { workouts: WorkoutSummary[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {workouts.map((w) => (
        <li key={w.id}>
          <Link
            href={`/seance/${w.id}`}
            className="flex min-h-14 items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 active:bg-line"
          >
            <span aria-hidden="true" className={`h-9 w-1.5 rounded-full ${w.category === "muscu" ? "bg-accent" : "bg-cardio"}`} />
            <div className="flex-1">
              <p className="font-medium">{workoutLabel(w)}</p>
              <p className="text-xs text-faint">
                {formatShortDay(w.performed_at)}
                {w.category === "cardio" && w.title ? ` · ${CARDIO_LABELS[w.cardio_type ?? "autre"]}` : ""}
                {w.duration_min ? ` · ${w.duration_min} min` : ""}
                {w.distance_km ? ` · ${formatNumber(w.distance_km)} km` : ""}
              </p>
            </div>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-faint" aria-hidden="true">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}

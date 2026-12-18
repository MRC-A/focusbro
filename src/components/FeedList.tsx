import Link from "next/link";
import { formatNumber, formatShortDay } from "@/lib/format";
import type { FeedItem } from "@/lib/community/queries";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import { KudosButton } from "./KudosButton";
import { workoutLabel } from "./WorkoutList";

export function FeedList({ items }: { items: FeedItem[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((w) => (
        <li key={w.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface py-2 pr-2 pl-4">
          <span aria-hidden="true" className={`h-9 w-1.5 shrink-0 rounded-full ${w.category === "muscu" ? "bg-accent" : "bg-cardio"}`} />
          <Link href={`/seance/${w.id}`} className="min-w-0 flex-1 py-1">
            <p className="truncate text-sm">
              <span className="font-semibold">{w.author}</span> · {workoutLabel(w)}
            </p>
            <p className="truncate text-xs text-faint">
              {formatShortDay(w.performed_at)}
              {w.category === "cardio" && w.title ? ` · ${CARDIO_LABELS[w.cardio_type ?? "autre"]}` : ""}
              {w.duration_min ? ` · ${w.duration_min} min` : ""}
              {w.distance_km ? ` · ${formatNumber(w.distance_km)} km` : ""}
            </p>
          </Link>
          <KudosButton workoutId={w.id} count={w.kudos} active={w.kudoed} />
        </li>
      ))}
    </ul>
  );
}

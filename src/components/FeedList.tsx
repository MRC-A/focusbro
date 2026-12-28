import type { FeedItem } from "@/lib/community/queries";
import { KudosButton } from "./KudosButton";
import { WorkoutRow, workoutLabel } from "./WorkoutList";

export function FeedList({ items }: { items: FeedItem[] }) {
  return (
    <ul>
      {items.map((w) => (
        <li key={w.id} className="border-t border-surface first:border-t-0">
          <WorkoutRow w={{ ...w, title: `${w.author} · ${workoutLabel(w)}` }} trailing={<KudosButton workoutId={w.id} count={w.kudos} active={w.kudoed} />} />
        </li>
      ))}
    </ul>
  );
}

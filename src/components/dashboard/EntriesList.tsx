import { SPORT_LABELS } from "@/lib/constants";
import { summarizeEntry } from "@/lib/stats";
import type { Entry } from "@/lib/types";

export function EntriesList({ entries }: { entries: Entry[] }) {
  if (entries.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        Aucune séance sur cette période.
      </p>
    );
  }

  const sorted = [...entries].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
  );

  return (
    <ul className="flex flex-col gap-2">
      {sorted.map((entry) => (
        <li
          key={entry.id}
          className="flex items-center justify-between rounded-lg border border-neutral-200 bg-white px-4 py-3"
        >
          <div>
            <p className="text-sm font-medium text-neutral-900">
              {SPORT_LABELS[entry.sport]}
            </p>
            <p className="text-xs text-neutral-500">
              {new Date(entry.date).toLocaleDateString("fr-FR", {
                day: "numeric",
                month: "short",
              })}{" "}
              ·{" "}
              {new Date(entry.date).toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              · {summarizeEntry(entry)}
            </p>
          </div>
          {entry.ressenti && <span className="text-xl">{entry.ressenti}</span>}
        </li>
      ))}
    </ul>
  );
}

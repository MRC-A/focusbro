import Link from "next/link";
import type { GroupShare } from "@/lib/workouts/muscles";

export const SPLIT_PERIODS = [
  { id: "4s", label: "4 sem.", days: 28 },
  { id: "3m", label: "3 mois", days: 91 },
  { id: "12m", label: "12 mois", days: 365 },
] as const;
export type SplitPeriod = (typeof SPLIT_PERIODS)[number]["id"];

export const parseSplitPeriod = (v: string | undefined): SplitPeriod =>
  SPLIT_PERIODS.some((p) => p.id === v) ? (v as SplitPeriod) : "4s";

export function MuscleSplit({
  groups,
  totalSets,
  unknown,
  period,
  hrefFor,
}: {
  groups: GroupShare[];
  totalSets: number;
  unknown: string[];
  period: SplitPeriod;
  hrefFor: (p: SplitPeriod) => string;
}) {
  const max = Math.max(...groups.map((g) => g.sets), 1);
  const sorted = [...groups].sort((a, b) => b.sets - a.sets);
  return (
    <section aria-labelledby="groups-title" className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="groups-title" className="text-[15px] font-semibold">
          Groupes musculaires
        </h2>
        <nav aria-label="Période" className="flex gap-1">
          {SPLIT_PERIODS.map((p) => (
            <Link
              key={p.id}
              href={hrefFor(p.id)}
              scroll={false}
              aria-current={p.id === period ? "true" : undefined}
              className={`flex h-8 items-center whitespace-nowrap rounded-full border px-2.5 text-xs ${
                p.id === period ? "border-accent bg-accent-dim font-semibold text-accent" : "border-line text-muted"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      {totalSets === 0 ? (
        <p className="text-sm text-muted">Aucune série muscu sur la période.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sorted.map((g) => (
            <li key={g.group} className="grid grid-cols-[64px_1fr_104px] items-center gap-2 text-sm">
              <span className={g.sets ? "text-ink" : "text-faint"}>{g.group}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${(g.sets / max) * 100}%` }} />
              </span>
              <span className={`whitespace-nowrap text-right text-xs tabular-nums ${g.sets ? "text-muted" : "text-warn"}`}>
                {g.sets
                  ? `${Math.round(g.share * 100)} % · ${g.sets} série${g.sets > 1 ? "s" : ""}`
                  : "pas travaillé"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-faint">
        Part des séries par groupe : un exercice qui vise deux groupes compte pour les deux. Le cardio (course, padel) n&apos;est
        pas compté dans les jambes.
        {unknown.length > 0 && ` Non reconnus : ${unknown.slice(0, 6).join(", ")}${unknown.length > 6 ? "…" : ""}.`}
      </p>
    </section>
  );
}

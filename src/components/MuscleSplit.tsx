import type { GroupShare } from "@/lib/workouts/muscles";
import { SectionTitle, Segmented } from "./ui";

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
    <section aria-labelledby="groups-title">
      <SectionTitle
        id="groups-title"
        action={
          <div className="w-[216px]">
            <Segmented size="sm" label="Période" items={SPLIT_PERIODS.map((p) => ({ id: p.id, label: p.label, href: hrefFor(p.id) }))} active={period} />
          </div>
        }
      >
        Muscles
      </SectionTitle>
      {totalSets === 0 ? (
        <p className="mt-3 text-muted">Aucune série de muscu sur la période.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2.5">
          {sorted.map((g) => (
            <li key={g.group} className="grid grid-cols-[72px_1fr_64px] items-center gap-3 text-[15px]">
              <span className={g.sets ? "" : "text-faint"}>{g.group}</span>
              <span className="h-3 overflow-hidden rounded-full bg-surface" aria-hidden="true">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${(g.sets / max) * 100}%` }} />
              </span>
              <span className="whitespace-nowrap text-right tabular-nums text-faint">{g.sets ? `${g.sets} séries` : "—"}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-faint">
        Un exercice qui vise deux muscles compte pour les deux. La course et le padel ne sont pas comptés dans les jambes.
        {unknown.length > 0 && ` Non reconnus : ${unknown.slice(0, 4).join(", ")}${unknown.length > 4 ? "…" : ""}.`}
      </p>
    </section>
  );
}

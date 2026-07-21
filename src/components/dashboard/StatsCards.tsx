import { SPORT_LABELS } from "@/lib/constants";
import { formatDuree, type DashboardStats } from "@/lib/stats";

export function StatsCards({ stats }: { stats: DashboardStats }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <p className="text-sm text-neutral-500">Séances</p>
        <p className="text-2xl font-semibold text-neutral-900">
          {stats.totalSeances}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {(Object.keys(SPORT_LABELS) as (keyof typeof SPORT_LABELS)[]).map(
          (sport) => {
            const sportStats = stats.bySport[sport];
            return (
              <div
                key={sport}
                className="rounded-lg border border-neutral-200 bg-white p-4"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-neutral-900">
                    {SPORT_LABELS[sport]}
                  </p>
                  <p className="text-sm text-neutral-500">
                    {sportStats.count} séance{sportStats.count > 1 ? "s" : ""}
                  </p>
                </div>
                {sport === "musculation" ? (
                  <p className="mt-1 text-sm text-neutral-500">
                    {sportStats.exercicesTotal} exercice
                    {sportStats.exercicesTotal > 1 ? "s" : ""} ·{" "}
                    {sportStats.seriesTotal} série
                    {sportStats.seriesTotal > 1 ? "s" : ""}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-neutral-500">
                    {formatDuree(sportStats.dureeMinutesTotal)}
                  </p>
                )}
              </div>
            );
          },
        )}
      </div>
    </div>
  );
}

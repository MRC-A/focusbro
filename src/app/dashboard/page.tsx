"use client";

import { useEffect, useMemo, useState } from "react";
import { PeriodSelector } from "@/components/PeriodSelector";
import { StatsCards } from "@/components/dashboard/StatsCards";
import { EntriesList } from "@/components/dashboard/EntriesList";
import { getAllEntries } from "@/lib/entries";
import { computeStats, filterEntriesByPeriod, type Period } from "@/lib/stats";
import type { Entry } from "@/lib/types";

export default function Dashboard() {
  const [period, setPeriod] = useState<Period>("jour");
  const [entries, setEntries] = useState<Entry[] | null>(null);

  useEffect(() => {
    getAllEntries().then(setEntries);
  }, []);

  const periodEntries = useMemo(
    () => (entries ? filterEntriesByPeriod(entries, period) : []),
    [entries, period],
  );
  const stats = useMemo(() => computeStats(periodEntries), [periodEntries]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-lg font-semibold text-neutral-900">Dashboard</h1>
      <PeriodSelector value={period} onChange={setPeriod} />

      {entries === null ? (
        <p className="text-sm text-neutral-500">Chargement...</p>
      ) : (
        <>
          <StatsCards stats={stats} />
          <EntriesList entries={periodEntries} />
        </>
      )}
    </div>
  );
}

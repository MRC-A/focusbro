import type {
  Entry,
  FutsalMetrics,
  MusculationMetrics,
  PadelMetrics,
  Sport,
} from "./types";

export type Period = "jour" | "semaine" | "mois";

export interface SportStats {
  count: number;
  dureeMinutesTotal: number;
  exercicesTotal: number;
  seriesTotal: number;
}

export interface DashboardStats {
  totalSeances: number;
  bySport: Record<Sport, SportStats>;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function getPeriodStart(period: Period, now: Date = new Date()): Date {
  const todayStart = startOfDay(now);
  switch (period) {
    case "jour":
      return todayStart;
    case "semaine":
      return new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
    case "mois":
      return new Date(todayStart.getTime() - 29 * 24 * 60 * 60 * 1000);
  }
}

export function filterEntriesByPeriod(
  entries: Entry[],
  period: Period,
  now: Date = new Date(),
): Entry[] {
  const periodStart = getPeriodStart(period, now);
  return entries.filter(
    (entry) => new Date(entry.date).getTime() >= periodStart.getTime(),
  );
}

function emptySportStats(): SportStats {
  return { count: 0, dureeMinutesTotal: 0, exercicesTotal: 0, seriesTotal: 0 };
}

export function computeStats(entries: Entry[]): DashboardStats {
  const bySport: Record<Sport, SportStats> = {
    padel: emptySportStats(),
    musculation: emptySportStats(),
    futsal: emptySportStats(),
  };

  for (const entry of entries) {
    const stats = bySport[entry.sport];
    stats.count += 1;

    if (entry.sport === "padel" || entry.sport === "futsal") {
      const metrics = entry.metrics as PadelMetrics | FutsalMetrics;
      stats.dureeMinutesTotal += metrics.dureeMinutes;
    } else if (entry.sport === "musculation") {
      const metrics = entry.metrics as MusculationMetrics;
      stats.exercicesTotal += metrics.exercices.length;
      stats.seriesTotal += metrics.exercices.reduce(
        (sum, exercice) => sum + exercice.series,
        0,
      );
    }
  }

  return { totalSeances: entries.length, bySport };
}

export function summarizeEntry(entry: Entry): string {
  if (entry.sport === "padel") {
    const metrics = entry.metrics as PadelMetrics;
    return [formatDuree(metrics.dureeMinutes), metrics.score]
      .filter(Boolean)
      .join(" · ");
  }
  if (entry.sport === "futsal") {
    const metrics = entry.metrics as FutsalMetrics;
    return formatDuree(metrics.dureeMinutes);
  }
  const metrics = entry.metrics as MusculationMetrics;
  const count = metrics.exercices.length;
  return `${count} exercice${count > 1 ? "s" : ""}`;
}

export function formatDuree(totalMinutes: number): string {
  if (totalMinutes <= 0) return "0min";
  const heures = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (heures === 0) return `${minutes}min`;
  if (minutes === 0) return `${heures}h`;
  return `${heures}h${String(minutes).padStart(2, "0")}`;
}

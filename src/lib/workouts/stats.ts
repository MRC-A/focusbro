import { startOfWeek } from "./week";

type W = { performed_at: string; category: "muscu" | "cardio"; duration_min: number | null; volume?: number };

export type Period = "tout" | "muscu" | "cardio";

/** Index de la semaine (0 = la plus ancienne, weeks-1 = semaine en cours), ou -1 si hors fenêtre. */
export function weekIndex(performedAt: string, weeks = 12, now = new Date()): number {
  const start = startOfWeek(now).getTime() - (weeks - 1) * 7 * 86_400_000;
  const idx = Math.floor((startOfWeek(new Date(performedAt)).getTime() - start) / (7 * 86_400_000));
  return idx >= 0 && idx < weeks ? idx : -1;
}

/** Valeur par semaine sur `weeks` semaines (la dernière = semaine en cours). */
export function weeklySeries(workouts: W[], period: Period, weeks = 12, now = new Date()): number[] {
  const out = new Array<number>(weeks).fill(0);
  for (const w of workouts) {
    const idx = weekIndex(w.performed_at, weeks, now);
    if (idx < 0) continue;
    if (period === "tout") out[idx] += 1;
    else if (period === "muscu" && w.category === "muscu") out[idx] += (w.volume ?? 0) / 1000;
    else if (period === "cardio" && w.category === "cardio") out[idx] += (w.duration_min ?? 0) / 60;
  }
  return out.map((v) => Math.round(v * 10) / 10);
}

/** Nombre de semaines consécutives (en remontant depuis la semaine dernière) avec au moins `goal` séances. */
export function streakWeeks(workouts: W[], goal: number, now = new Date()): number {
  const series = weeklySeries(workouts, "tout", 52, now);
  // La semaine en cours compte si l'objectif est déjà atteint, sinon on part de la précédente.
  let i = series.length - 1;
  let streak = 0;
  if (series[i] >= goal) streak++;
  i--;
  while (i >= 0 && series[i] >= goal) {
    streak++;
    i--;
  }
  return streak;
}

/** Jours actifs d'un mois : clé AAAA-MM-JJ (heure de Paris) → catégories. */
export function monthCalendar(workouts: W[], year: number, month: number) {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
  const days = new Map<string, Set<"muscu" | "cardio">>();
  for (const w of workouts) {
    const key = fmt.format(new Date(w.performed_at));
    if (!days.has(key)) days.set(key, new Set());
    days.get(key)!.add(w.category);
  }
  const first = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const offset = (first.getUTCDay() + 6) % 7;
  const cells: ({ day: number; cats: ("muscu" | "cardio")[] } | null)[] = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ day: d, cats: [...(days.get(key) ?? [])] });
  }
  return cells;
}

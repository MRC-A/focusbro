import { startOfWeek } from "./week";

type W = { performed_at: string; category: "muscu" | "cardio"; duration_min: number | null; volume?: number };

export type Period = "tout" | "muscu" | "cardio";

const WEEK = 7 * 86_400_000;

/** Index de la semaine (0 = la plus ancienne, weeks-1 = semaine en cours), ou -1 si hors fenêtre. */
export function weekIndex(performedAt: string, weeks = 12, now = new Date()): number {
  // Arrondi : deux lundis séparés par un changement d'heure ne sont pas à un multiple exact de 7 jours.
  const idx = weeks - 1 + Math.round((startOfWeek(new Date(performedAt)).getTime() - startOfWeek(now).getTime()) / WEEK);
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

/** Plus longue suite de semaines à l'objectif sur un an. */
export function bestStreak(workouts: W[], goal: number, now = new Date()): number {
  let best = 0;
  let run = 0;
  for (const v of weeklySeries(workouts, "tout", 52, now)) {
    run = v >= goal ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Lecture franche des 8 dernières semaines complètes (la semaine en cours, pas finie, est ignorée) :
 * 4 semaines contre les 4 d'avant, et l'objectif.
 */
export function regularityTrend(series: number[], goal: number): { recent: number; before: number; tone: "good" | "flat" | "warn"; text: string } {
  const full = series.slice(0, -1);
  const sum = (l: number[]) => l.reduce((t, v) => t + v, 0);
  const last = full.slice(-4);
  const recent = sum(last);
  const before = sum(full.slice(-8, -4));
  const reached = last.filter((v) => v >= goal).length;
  const base = { recent, before };
  if (recent === 0) return { ...base, tone: "warn", text: before > 0 ? "À l'arrêt depuis 4 semaines" : "Rien ces 4 dernières semaines" };
  if (reached === last.length) return { ...base, tone: "good", text: recent > before ? "Tu accélères, objectif tenu chaque semaine" : "Objectif tenu chaque semaine" };
  if (recent < before) return { ...base, tone: "warn", text: `Tu ralentis, objectif tenu ${reached} semaine${reached > 1 ? "s" : ""} sur 4` };
  if (recent > before) return { ...base, tone: "good", text: `En hausse, objectif tenu ${reached} semaine${reached > 1 ? "s" : ""} sur 4` };
  return { ...base, tone: "flat", text: `Stable, objectif tenu ${reached} semaine${reached > 1 ? "s" : ""} sur 4` };
}

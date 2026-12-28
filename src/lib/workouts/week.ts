import { daysBetween, mondayOf, parisDay, parisMidnight } from "@/lib/paris";

/** Lundi 00:00 (heure de Paris) de la semaine qui contient `date`. */
export const startOfWeek = (date: Date): Date => parisMidnight(mondayOf(date));

/**
 * Pour chaque jour de la semaine (lundi → dimanche), la liste des catégories pratiquées.
 * Les jours de repos restent vides : ils ne comptent jamais comme une séance.
 */
export function weekGrid(
  workouts: { performed_at: string; category: "muscu" | "cardio" }[],
  now: Date = new Date(),
): ("muscu" | "cardio")[][] {
  const monday = mondayOf(now);
  const grid: ("muscu" | "cardio")[][] = Array.from({ length: 7 }, () => []);
  for (const w of workouts) {
    const idx = daysBetween(monday, parisDay(w.performed_at));
    if (idx >= 0 && idx < 7 && !grid[idx].includes(w.category)) grid[idx].push(w.category);
  }
  return grid;
}

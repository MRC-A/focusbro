/** Lundi 00:00 (heure locale) de la semaine qui contient `date`. */
export function startOfWeek(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = (d.getDay() + 6) % 7; // lundi = 0
  d.setDate(d.getDate() - day);
  return d;
}

/**
 * Pour chaque jour de la semaine (lundi → dimanche), la liste des catégories pratiquées.
 * Les jours de repos restent vides : ils ne comptent jamais comme une séance.
 */
export function weekGrid(
  workouts: { performed_at: string; category: "muscu" | "cardio" }[],
  now: Date = new Date(),
): ("muscu" | "cardio")[][] {
  const start = startOfWeek(now).getTime();
  const grid: ("muscu" | "cardio")[][] = Array.from({ length: 7 }, () => []);
  for (const w of workouts) {
    const t = new Date(w.performed_at).getTime();
    const idx = Math.floor((t - start) / 86_400_000);
    if (idx >= 0 && idx < 7 && !grid[idx].includes(w.category)) grid[idx].push(w.category);
  }
  return grid;
}

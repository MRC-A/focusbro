import { parisDay } from "@/lib/paris";
import { CARDIO_LABELS, type CardioType } from "./schema";

/** Couleur d'une case : deux catégories seulement, muscu ou cardio. */
export type DayKind = "muscu" | "cardio";

export const KIND_LABELS: Record<DayKind, string> = { muscu: "Muscu", cardio: "Cardio" };

export const PERIODS = [1, 3, 6, 12] as const;
export type PeriodMonths = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: PeriodMonths = 3;

export function parsePeriod(v: string | undefined): PeriodMonths {
  const n = Number(v);
  return (PERIODS as readonly number[]).includes(n) ? (n as PeriodMonths) : DEFAULT_PERIOD;
}

type W = { id?: string; performed_at: string; category: "muscu" | "cardio"; cardio_type: CardioType | null };

export type CalendarMonth = {
  year: number;
  month: number; // 0-11
  count: number;
  /** `detail` : ce qui a été fait ce jour-là (ex. « Muscu + Padel »). `id` : la séance à ouvrir. */
  cells: ({ day: number; kinds: DayKind[]; detail: string; today: boolean; future: boolean; id?: string } | null)[];
};

const label = (w: W) => (w.category === "muscu" ? "Muscu" : CARDIO_LABELS[w.cardio_type ?? "autre"]);

const ORDER: DayKind[] = ["muscu", "cardio"];

/**
 * Les `months` derniers mois (le plus récent d'abord), jours en heure de Paris, semaines du lundi au dimanche.
 * Les jours de repos restent vides : ils ne comptent jamais comme une séance.
 */
export function activityCalendar(workouts: W[], months: number, now = new Date()): CalendarMonth[] {
  const byDay = new Map<string, Set<DayKind>>();
  const labels = new Map<string, Set<string>>();
  const ids = new Map<string, string>();
  const countByMonth = new Map<string, number>();
  for (const w of workouts) {
    const key = parisDay(w.performed_at);
    if (!byDay.has(key)) byDay.set(key, new Set());
    byDay.get(key)!.add(w.category);
    if (!labels.has(key)) labels.set(key, new Set());
    labels.get(key)!.add(label(w));
    if (w.id && !ids.has(key)) ids.set(key, w.id);
    countByMonth.set(key.slice(0, 7), (countByMonth.get(key.slice(0, 7)) ?? 0) + 1);
  }

  const today = parisDay(now);
  const [ty, tm] = today.split("-").map(Number);
  const out: CalendarMonth[] = [];
  for (let i = 0; i < months; i++) {
    const year = ty + Math.floor((tm - 1 - i) / 12);
    const month = (((tm - 1 - i) % 12) + 12) % 12;
    const prefix = `${year}-${String(month + 1).padStart(2, "0")}`;
    const offset = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
    const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells: CalendarMonth["cells"] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= days; d++) {
      const key = `${prefix}-${String(d).padStart(2, "0")}`;
      const set = byDay.get(key);
      cells.push({
        day: d,
        kinds: set ? ORDER.filter((k) => set.has(k)) : [],
        detail: [...(labels.get(key) ?? [])].join(" + "),
        today: key === today,
        future: key > today,
        ...(ids.has(key) ? { id: ids.get(key) } : {}),
      });
    }
    out.push({ year, month, count: countByMonth.get(prefix) ?? 0, cells });
  }
  return out;
}

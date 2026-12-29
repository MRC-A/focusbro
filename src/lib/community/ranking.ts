import { addDays, daysBetween, mondayOf, parisMidnight, parisToday } from "@/lib/paris";

export const BOARD_METRICS = [
  { id: "regularite", label: "Régularité" },
  { id: "seances", label: "Séances" },
  { id: "temps", label: "Temps" },
  { id: "km", label: "Km" },
  { id: "tonnage", label: "Tonnage" },
] as const;
export type BoardMetric = (typeof BOARD_METRICS)[number]["id"];

export const BOARD_PERIODS = [
  { id: "semaine", label: "Semaine" },
  { id: "mois", label: "Mois" },
  { id: "annee", label: "Année" },
] as const;
export type BoardPeriod = (typeof BOARD_PERIODS)[number]["id"];

export const parsePeriod = (v?: string): BoardPeriod => BOARD_PERIODS.find((p) => p.id === v)?.id ?? "semaine";

/** Début de la période (lundi, 1er du mois ou 1er janvier), heure de Paris. */
export function periodStart(period: BoardPeriod, now: Date = new Date()): Date {
  const today = parisToday(now);
  if (period === "mois") return parisMidnight(`${today.slice(0, 7)}-01`);
  if (period === "annee") return parisMidnight(`${today.slice(0, 4)}-01-01`);
  return parisMidnight(mondayOf(now));
}

type Row = { active_days: number; sessions: number; minutes: number; km: number; tonnage_kg: number; display_name: string; username: string | null };

export function metricValue(r: Row, m: BoardMetric): number {
  switch (m) {
    case "regularite":
      return r.active_days;
    case "seances":
      return r.sessions;
    case "temps":
      return r.minutes;
    case "km":
      return r.km;
    case "tonnage":
      return r.tonnage_kg;
  }
}

/** Trie selon la mesure ; à égalité, la régularité puis le nombre de séances départagent. */
export function sortBoard<T extends Row>(rows: T[], m: BoardMetric): T[] {
  const name = (r: Row) => (r.username || r.display_name).toLowerCase();
  return [...rows].sort(
    (a, b) =>
      metricValue(b, m) - metricValue(a, m) ||
      b.active_days - a.active_days ||
      b.sessions - a.sessions ||
      name(a).localeCompare(name(b)),
  );
}

const nf = (max: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: max });

export function formatMetric(v: number, m: BoardMetric): string {
  switch (m) {
    case "regularite":
      return `${v} jour${v > 1 ? "s" : ""}`;
    case "seances":
      return `${v} séance${v > 1 ? "s" : ""}`;
    case "temps":
      return v >= 60 ? `${Math.floor(v / 60)} h ${String(v % 60).padStart(2, "0")}` : `${v} min`;
    case "km":
      return `${nf(1).format(v)} km`;
    case "tonnage":
      return v >= 1000 ? `${nf(1).format(v / 1000)} t` : `${nf(0).format(v)} kg`;
  }
}

/** Phrase qui situe l'utilisateur : avance sur le suivant ou retard sur celui de devant. */
export function positionSentence<T extends Row & { is_me: boolean }>(sorted: T[], m: BoardMetric): string | null {
  const i = sorted.findIndex((r) => r.is_me);
  if (i < 0 || sorted.length < 2) return null;
  const mine = metricValue(sorted[i], m);
  const who = (r: Row) => r.username || r.display_name || "Anonyme";
  if (i === 0) {
    const gap = mine - metricValue(sorted[1], m);
    return gap > 0 ? `${formatMetric(Math.round(gap * 10) / 10, m)} d'avance sur ${who(sorted[1])}.` : `À égalité avec ${who(sorted[1])}.`;
  }
  const gap = metricValue(sorted[i - 1], m) - mine;
  return gap > 0 ? `${formatMetric(Math.round(gap * 10) / 10, m)} de retard sur ${who(sorted[i - 1])}.` : `À égalité avec ${who(sorted[i - 1])}.`;
}

export type DayCat = "" | "m" | "c" | "b";

/**
 * Jours couverts par la frise : la semaine, le mois ou l'année entière (les jours à venir restent en creux).
 * L'année part du lundi de sa première semaine, pour se découper en semaines pleines.
 */
export function stripRange(period: BoardPeriod, now: Date = new Date()): { start: string; days: number } {
  const today = parisToday(now);
  if (period === "semaine") return { start: mondayOf(now), days: 7 };
  if (period === "mois") {
    const start = `${today.slice(0, 7)}-01`;
    return { start, days: Number(addDays(`${addDays(start, 31).slice(0, 7)}-01`, -1).slice(8)) };
  }
  const year = today.slice(0, 4);
  const start = mondayOf(`${year}-01-01T12:00:00Z`);
  return { start, days: 7 * Math.ceil((daysBetween(start, `${year}-12-31`) + 1) / 7) };
}

/** Regroupe les jours par semaine : ce qui a été fait, et combien de jours. */
export function weekCells(grid: DayCat[]): { cat: DayCat; days: number }[] {
  return Array.from({ length: Math.ceil(grid.length / 7) }, (_, i) => {
    const week = grid.slice(i * 7, i * 7 + 7);
    const muscu = week.some((c) => c === "m" || c === "b");
    const cardio = week.some((c) => c === "c" || c === "b");
    return { cat: muscu && cardio ? "b" : muscu ? "m" : cardio ? "c" : "", days: week.filter(Boolean).length };
  });
}

/** Pour chaque joueur, une case par jour depuis `start` : muscu, cardio, les deux ou repos. */
export function buildGrids(
  rows: { user_id: string; day: string; muscu: boolean; cardio: boolean }[],
  start: string,
  days: number,
): Map<string, DayCat[]> {
  const startMs = new Date(`${start}T12:00:00Z`).getTime();
  const grids = new Map<string, DayCat[]>();
  for (const r of rows) {
    const i = Math.round((new Date(`${r.day.slice(0, 10)}T12:00:00Z`).getTime() - startMs) / 86_400_000);
    if (i < 0 || i >= days) continue;
    const g = grids.get(r.user_id) ?? Array<DayCat>(days).fill("");
    g[i] = r.muscu && r.cardio ? "b" : r.muscu ? "m" : r.cardio ? "c" : "";
    grids.set(r.user_id, g);
  }
  return grids;
}

const DUEL = [
  { metric: "regularite", label: "Régularité" },
  { metric: "temps", label: "Temps" },
  { metric: "tonnage", label: "Soulevé" },
  { metric: "km", label: "Distance" },
] as const satisfies { metric: BoardMetric; label: string }[];

/** Face-à-face mesure par mesure. Les mesures à zéro des deux côtés ne comptent pas. */
export function duel(me: Row, other: Row) {
  const lines = DUEL.map(({ metric, label }) => ({ metric, label, mine: metricValue(me, metric), theirs: metricValue(other, metric) })).filter((l) => l.mine > 0 || l.theirs > 0);
  return { lines, won: lines.filter((l) => l.mine > l.theirs).length, lost: lines.filter((l) => l.mine < l.theirs).length };
}

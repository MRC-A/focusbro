import { addDays, parisToday } from "@/lib/workouts/plans";

export const BOARD_METRICS = [
  { id: "regularite", label: "Régularité", help: "Nombre de jours où chacun s'est entraîné, peu importe combien de séances." },
  { id: "seances", label: "Séances", help: "Nombre de séances, muscu et cardio." },
  { id: "temps", label: "Temps", help: "Durée totale d'entraînement." },
  { id: "km", label: "Km", help: "Distance totale des séances cardio." },
  { id: "tonnage", label: "Tonnage", help: "Poids total soulevé en muscu : charge × répétitions." },
] as const;
export type BoardMetric = (typeof BOARD_METRICS)[number]["id"];

export const BOARD_PERIODS = [
  { id: "semaine", label: "Semaine" },
  { id: "mois", label: "Mois" },
  { id: "annee", label: "Année" },
] as const;
export type BoardPeriod = (typeof BOARD_PERIODS)[number]["id"];

export const parseMetric = (v?: string): BoardMetric => BOARD_METRICS.find((m) => m.id === v)?.id ?? "regularite";
export const parsePeriod = (v?: string): BoardPeriod => BOARD_PERIODS.find((p) => p.id === v)?.id ?? "semaine";

/** Minuit (heure de Paris) du jour AAAA-MM-JJ. */
export function parisMidnight(ymd: string): Date {
  const noonUtc = new Date(`${ymd}T12:00:00Z`);
  const parisNoon = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(noonUtc);
  const offsetH = Number(parisNoon) - 12; // +1 en hiver, +2 en été
  return new Date(Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)), -offsetH));
}

/** Début de la période (lundi, 1er du mois ou 1er janvier), heure de Paris. */
export function periodStart(period: BoardPeriod, now: Date = new Date()): Date {
  const today = parisToday(now);
  if (period === "mois") return parisMidnight(`${today.slice(0, 7)}-01`);
  if (period === "annee") return parisMidnight(`${today.slice(0, 4)}-01-01`);
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // lundi = 0
  return parisMidnight(addDays(today, -weekday));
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
  const who = (r: Row) => r.username || r.display_name;
  if (i === 0) {
    const gap = mine - metricValue(sorted[1], m);
    return gap > 0 ? `${formatMetric(Math.round(gap * 10) / 10, m)} d'avance sur ${who(sorted[1])}.` : `À égalité avec ${who(sorted[1])}.`;
  }
  const gap = metricValue(sorted[i - 1], m) - mine;
  return gap > 0 ? `${formatMetric(Math.round(gap * 10) / 10, m)} de retard sur ${who(sorted[i - 1])}.` : `À égalité avec ${who(sorted[i - 1])}.`;
}

export type DayCat = "" | "m" | "c" | "b";
export const GRID_WEEKS = 4;

/** Premier jour (lundi, AAAA-MM-JJ) de la grille : 3 semaines avant le lundi courant. */
export function gridStart(now: Date = new Date(), weeks = GRID_WEEKS): string {
  const today = parisToday(now);
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(today, -weekday - 7 * (weeks - 1));
}

/** Pour chaque joueur, une case par jour depuis `start` : muscu, cardio, les deux ou repos. */
export function buildGrids(
  rows: { user_id: string; day: string; muscu: boolean; cardio: boolean }[],
  start: string,
  days = GRID_WEEKS * 7,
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

const WEEKDAYS = ["lundis", "mardis", "mercredis", "jeudis", "vendredis", "samedis", "dimanches"];

/** Jour de la semaine le plus souvent actif (la grille commence un lundi), ou null. */
export function favoriteWeekday(grid: DayCat[]): string | null {
  const counts = Array(7).fill(0);
  grid.forEach((c, i) => c && counts[i % 7]++);
  const best = Math.max(...counts);
  return best >= 2 ? WEEKDAYS[counts.indexOf(best)] : null;
}

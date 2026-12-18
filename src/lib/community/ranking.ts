import { addDays, parisToday } from "@/lib/workouts/plans";

export const BOARD_METRICS = [
  { id: "regularite", label: "Régularité", help: "Jours où tu t'es entraîné (une séance ou plus). C'est le classement principal : la régularité avant tout." },
  { id: "seances", label: "Séances", help: "Nombre de séances, muscu et cardio." },
  { id: "temps", label: "Temps", help: "Durée totale d'entraînement." },
  { id: "km", label: "Kilomètres", help: "Distance totale des séances cardio." },
  { id: "tonnage", label: "Tonnage", help: "Poids total soulevé en muscu : charge × répétitions (le poids du corps ne compte pas)." },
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
      return `${v} j`;
    case "seances":
      return String(v);
    case "temps":
      return v >= 60 ? `${Math.floor(v / 60)} h ${String(v % 60).padStart(2, "0")}` : `${v} min`;
    case "km":
      return `${nf(1).format(v)} km`;
    case "tonnage":
      return v >= 1000 ? `${nf(1).format(v / 1000)} t` : `${nf(0).format(v)} kg`;
  }
}

/** Toutes les dates « du jour » et « de la semaine » suivent l'heure de Paris, quel que soit le fuseau du serveur. */
const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" });
const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });

/** Date (AAAA-MM-JJ) à l'heure de Paris. */
export function parisDay(d: Date | string = new Date()): string {
  return ymd.format(new Date(d));
}

/** Date du jour (AAAA-MM-JJ) à l'heure de Paris. */
export const parisToday = (now: Date = new Date()): string => parisDay(now);

/** Ajoute des jours à une date AAAA-MM-JJ. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours entiers entre deux dates AAAA-MM-JJ (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);
}

/** Minuit (heure de Paris) du jour AAAA-MM-JJ. */
export function parisMidnight(date: string): Date {
  const offsetH = Number(hour.format(new Date(`${date}T00:00:00Z`))); // 1 en hiver, 2 en été
  return new Date(new Date(`${date}T00:00:00Z`).getTime() - offsetH * 3_600_000);
}

/** Lundi (AAAA-MM-JJ) de la semaine qui contient `d`. */
export function mondayOf(d: Date | string = new Date()): string {
  const day = parisDay(d);
  return addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
}

/** « aujourd'hui », « hier », « il y a 5 jours ». */
export function agoLabel(iso: string, now: Date = new Date()): string {
  const d = daysBetween(parisDay(iso), parisDay(now));
  return d <= 0 ? "aujourd'hui" : d === 1 ? "hier" : `il y a ${d} jours`;
}

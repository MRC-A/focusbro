/** Valeur pour <input type="datetime-local"> à l'heure locale de l'appareil. */
export function toLocalInput(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Convertit la valeur d'un datetime-local (heure locale) en ISO UTC. */
export function fromLocalInput(value: string): string {
  return new Date(value).toISOString();
}

/** "22,7" ou "22.7" → 22.7 ; vide → null. */
export function parseDecimal(value: string): number | null {
  const v = value.trim().replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

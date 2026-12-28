import { formatDay } from "@/lib/format";
import { addDays, parisDay, parisToday } from "@/lib/paris";

type Named = { user_id: string; display_name: string; username: string | null };

/** « Bravo de toi, luc et 2 autres » : toi d'abord, puis dans l'ordre d'arrivée, trois noms au plus. */
export function kudosSentence(from: string[], people: Named[], me: string): string {
  if (from.length === 0) return "";
  const names = [...from.filter((id) => id === me), ...from.filter((id) => id !== me)].map((id) => {
    if (id === me) return "toi";
    const p = people.find((x) => x.user_id === id);
    return p?.username || p?.display_name || "Anonyme";
  });
  const parts = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} autres`] : names;
  const last = parts[parts.length - 1];
  return `Bravo de ${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} et ${last}` : last}`;
}

/** Regroupe des séances déjà triées par jour, heure de Paris : « Aujourd'hui », « Hier », « Samedi 26 décembre ». */
export function groupByDay<T extends { performed_at: string }>(items: T[], now: Date = new Date()) {
  const today = parisToday(now);
  const groups: { day: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const day = parisDay(item.performed_at);
    const current = groups[groups.length - 1];
    if (current?.day === day) current.items.push(item);
    else groups.push({ day, label: day === today ? "Aujourd'hui" : day === addDays(today, -1) ? "Hier" : formatDay(item.performed_at), items: [item] });
  }
  return groups;
}

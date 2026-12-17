import { fmt, type ExerciseComparison } from "./compare";

/** Conseil simple pour la prochaine séance du même type, à partir de la comparaison. */
export function nextTimeAdvice(c: ExerciseComparison): string {
  const cur = c.current;
  if (!cur) return "";
  const at = cur.weight_kg ? ` à ${fmt(cur.weight_kg)} kg` : "";
  switch (c.verdict) {
    case "progres":
      return `Garde la charge et vise +1 rep par série${at}.`;
    case "stagne":
      return `Vise +1 rep sur la dernière série${at}, ou une série de plus.`;
    case "recul":
      return c.previous?.weight_kg
        ? `Reviens à ${fmt(c.previous.weight_kg)} kg et vérifie ta récup (sommeil, cardio la veille).`
        : "Vérifie ta récup (sommeil, cardio la veille) avant de forcer.";
    case "nouveau":
      return `Refais la même chose${at} pour avoir une base de comparaison.`;
  }
}

/** Allure en min/km, ex. "5:21 /km". */
export function pace(durationMin: number | null, distanceKm: number | null): string | null {
  if (!durationMin || !distanceKm) return null;
  const secPerKm = Math.round((durationMin * 60) / distanceKm);
  return `${Math.floor(secPerKm / 60)}:${String(secPerKm % 60).padStart(2, "0")} /km`;
}

export function speed(durationMin: number | null, distanceKm: number | null): string | null {
  if (!durationMin || !distanceKm) return null;
  return `${fmt(Math.round((distanceKm / (durationMin / 60)) * 10) / 10)} km/h`;
}

import { fmt, topSets, type ExerciseComparison } from "./compare";
import { stepLoad, type Equipment, type LoadType } from "./loads";
import type { SetRow } from "./types";

/** À partir de ce nombre de reps sur toutes les séries, on monte la charge plutôt que les reps. */
const REPS_TO_LOAD_UP = 12;

type Context = { sets?: SetRow[]; loadType?: LoadType | null; equipment?: Equipment | null };

/**
 * Cible pour la prochaine séance : double progression (d'abord les reps, puis la charge),
 * avec des charges que le matériel permet vraiment.
 */
export function nextTimeAdvice(c: ExerciseComparison, ctx: Context = {}): string {
  const cur = c.current;
  if (!cur) return "";
  if (ctx.loadType === "temps") return c.verdict === "recul" ? `Retrouve ${c.previous?.reps ?? cur.reps} s` : `Vise ${cur.reps + 5} s`;
  const kg = cur.weight_kg;
  const at = kg ? ` à ${fmt(kg)} kg` : "";
  if (c.verdict === "nouveau") return `Refais ${cur.reps} reps${at} pour avoir un repère`;
  if (c.verdict === "recul") {
    const p = c.previous;
    return p ? `Retrouve ${p.weight_kg ? `${fmt(p.weight_kg)} kg × ${p.reps}` : `${p.reps} reps`}, si tu es bien reposé` : "";
  }
  const work = topSets(ctx.sets ?? [cur]);
  const min = Math.min(...work.map((s) => s.reps));
  if (kg && min >= REPS_TO_LOAD_UP) {
    const type = ctx.loadType ?? "autre";
    const next = stepLoad(ctx.equipment ?? null, type, kg, 1);
    if (next && next > kg) {
      // Reps qui gardent à peu près le même niveau à la nouvelle charge (Epley), bornées à une plage utile.
      const reps = Math.min(REPS_TO_LOAD_UP, Math.max(6, Math.floor((kg * (1 + min / 30) * 30) / next - 30)));
      return `Passe à ${fmt(next)} kg, vise ${reps} reps`;
    }
  }
  return min < cur.reps ? `Vise ${cur.reps} reps sur toutes les séries${at}` : `Vise ${cur.reps + 1} reps${at}`;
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

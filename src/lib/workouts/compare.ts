import { isWarmup, normalizeExerciseName } from "./names";
import { loadTypeOf } from "./loads";
import type { ExerciseRow, SetRow } from "./types";

/**
 * Nombre d'haltères soulevés à chaque rep, la charge étant notée par haltère : deux, y compris en unilatéral
 * (les reps sont notées par bras). Un nom au singulier (« Extension triceps haltère ») désigne un seul haltère.
 * Même règle dans la fonction SQL `leaderboard`.
 */
export function dumbbells(e: Pick<ExerciseRow, "name" | "load_type">): 1 | 2 {
  if (loadTypeOf(e) !== "halteres") return 1;
  const name = e.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /\bhaltere\b/.test(name) && !/halteres\b|unilat/.test(name) ? 1 : 2;
}

/** Volume = somme charge × reps, les deux haltères comptés. Poids du corps et secondes de gainage comptent 0 kg. */
export function volume(exercises: ExerciseRow[]): number {
  return exercises
    .filter((e) => e.load_type !== "temps")
    .reduce((t, e) => t + dumbbells(e) * e.sets.reduce((s, x) => s + (x.weight_kg ?? 0) * x.reps, 0), 0);
}

export function setCount(exercises: ExerciseRow[]): number {
  return exercises.reduce((t, e) => t + e.sets.length, 0);
}

/** 1RM estimé (Epley). Null pour le poids du corps. */
export function estimated1RM(set: SetRow): number | null {
  if (!set.weight_kg || set.reps <= 0) return null;
  return set.reps === 1 ? set.weight_kg : set.weight_kg * (1 + set.reps / 30);
}

/** Meilleure série : charge max, puis reps max à cette charge. */
export function bestSet(sets: SetRow[]): SetRow | null {
  let best: SetRow | null = null;
  for (const s of sets) {
    const w = s.weight_kg ?? 0;
    const bw = best?.weight_kg ?? 0;
    if (!best || w > bw || (w === bw && s.reps > best.reps)) best = s;
  }
  return best;
}

export type Verdict = "progres" | "stagne" | "recul" | "nouveau";

export type ExerciseComparison = {
  name: string;
  verdict: Verdict;
  current: SetRow | null;
  previous: SetRow | null;
  detail: string;
  /** Meilleure série jamais faite sur cet exercice (parmi l'historique fourni). */
  record: boolean;
};

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

/** Niveau d'une série : 1RM estimé si elle est chargée, sinon les reps (ou les secondes). */
const level = (s: SetRow) => estimated1RM(s) ?? s.reps;

/** Meilleure série par niveau estimé (et non par charge) : 20 kg × 12 passe devant 22 kg × 5. */
export const bestByLevel = (sets: SetRow[]): SetRow | null => sets.reduce<SetRow | null>((best, s) => (!best || level(s) > level(best) ? s : best), null);

/** Séries de travail : à la charge la plus lourde de la séance. */
export function topSets(sets: SetRow[]): SetRow[] {
  const top = Math.max(0, ...sets.map((s) => s.weight_kg ?? 0));
  return sets.filter((s) => (s.weight_kg ?? 0) === top);
}

/**
 * Compare un exercice à sa dernière occurrence.
 *
 * On juge le niveau, pas la quantité : une série de moins à charge et reps égales n'est pas un recul,
 * c'est une séance plus courte. Et une charge plus légère faite avec plus de reps peut valoir autant.
 * - Charge différente : on compare le niveau estimé (1RM) des meilleures séries.
 * - Charge égale : reps de la meilleure série, puis reps série par série, puis nombre de séries.
 */
export function compareExercise(
  name: string,
  current: SetRow[],
  previous: SetRow[] | undefined,
  opts: { best?: SetRow | null; unit?: "reps" | "s" } = {},
): ExerciseComparison {
  const cur = bestSet(current);
  const prev = previous?.length ? bestSet(previous) : null;
  const record = Boolean(cur && opts.best && level(cur) > level(opts.best) + 1e-6);
  const base = { name, current: cur, previous: prev, record };
  if (!cur || !prev || !previous) return { ...base, verdict: "nouveau", detail: "Première fois enregistrée", record: false };

  const unit = opts.unit ?? "reps";
  const cw = cur.weight_kg ?? 0;
  const pw = prev.weight_kg ?? 0;
  const at = cw > 0 ? ` à ${fmt(cw)} kg` : "";
  const out = (verdict: Verdict, detail: string): ExerciseComparison => ({ ...base, verdict, detail });
  const units = (n: number) => (unit === "s" ? `${n} s` : plural(n, "rep"));

  if (cw !== pw) {
    const gap = `${cw > pw ? "+" : "−"}${fmt(Math.abs(cw - pw))} kg`;
    const ratio = pw > 0 && cw > 0 ? level(cur) / level(prev) : cw > pw ? 1 : 0;
    if (cw > pw) return ratio >= 0.95 ? out("progres", `${gap} sur la meilleure série`) : out("stagne", `${gap}, mais nettement moins de reps`);
    return ratio >= 0.97 ? out("stagne", `${gap}, compensés par les reps`) : out("recul", `${gap} sur la meilleure série`);
  }

  const dTop = cur.reps - prev.reps;
  if (dTop > 0) return out("progres", `+${units(dTop)}${at}`);
  // Une rep (ou 10 % du temps) en moins : variation normale d'un jour à l'autre.
  const tolerance = unit === "s" ? Math.ceil(prev.reps * 0.1) : 1;
  if (-dTop > tolerance) return out("recul", `−${units(-dTop)}${at}`);

  const a = topSets(current);
  const b = topSets(previous);
  const n = Math.min(a.length, b.length);
  const sum = (sets: SetRow[]) =>
    [...sets]
      .sort((x, y) => y.reps - x.reps)
      .slice(0, n)
      .reduce((t, s) => t + s.reps, 0);
  const d = sum(a) - sum(b);
  if (dTop === 0 && d > 0) return out("progres", `+${units(d)} au total${at}`);
  if (dTop === 0 && d === 0 && a.length > b.length) return out("progres", `+${plural(a.length - b.length, "série")}${at}`);
  if (d < 0 && -d > sum(b) * 0.15) return out("recul", `−${units(-d)} au total${at}`);
  if (dTop < 0 || d < 0) return out("stagne", `À ${units(Math.max(-dTop, -d))} près`);
  if (a.length < b.length) return out("stagne", `Même niveau, ${plural(b.length - a.length, "série")} de moins`);
  return out("stagne", "Identique à la dernière fois");
}

/** Compare chaque exercice (hors échauffement) à son historique. */
export function compareWorkout(
  current: ExerciseRow[],
  history: Map<string, SetRow[]>,
  bests: Map<string, SetRow> = new Map(),
): ExerciseComparison[] {
  return current
    .filter((e) => !isWarmup(e.name))
    .map((e) => {
      const key = normalizeExerciseName(e.name);
      return compareExercise(e.name, e.sets, history.get(key), { best: bests.get(key), unit: e.load_type === "temps" ? "s" : "reps" });
    });
}

/** Meilleure série de chaque exercice sur un ensemble de séances. */
export function bestByExercise(workouts: { exercises: ExerciseRow[] }[]): Map<string, SetRow> {
  const map = new Map<string, SetRow>();
  for (const w of workouts)
    for (const e of w.exercises) {
      const key = normalizeExerciseName(e.name);
      for (const s of e.sets) {
        const cur = map.get(key);
        if (!cur || level(s) > level(cur)) map.set(key, s);
      }
    }
  return map;
}

export function fmt(n: number): string {
  return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(n);
}

export function formatSet(s: SetRow | null, loadType?: string | null): string {
  if (!s) return "—";
  if (loadType === "temps") return s.weight_kg ? `${s.reps} s avec ${fmt(s.weight_kg)} kg` : `${s.reps} s`;
  return s.weight_kg ? `${fmt(s.weight_kg)} kg × ${s.reps}` : `${s.reps} reps`;
}

export { normalizeExerciseName };

/** Séries d'un exercice en une ligne : « 3 × 12 à 16 kg » ou « 10, 12, 12 » par charge. */
export function formatSets(sets: SetRow[], loadType?: string | null): string {
  const groups: { kg: number | null; reps: number[] }[] = [];
  for (const s of sets) {
    const last = groups.at(-1);
    if (last && (last.kg ?? 0) === (s.weight_kg ?? 0)) last.reps.push(s.reps);
    else groups.push({ kg: s.weight_kg, reps: [s.reps] });
  }
  const u = loadType === "temps" ? " s" : "";
  return groups
    .map(({ kg, reps }) => {
      const r = reps.length > 1 && reps.every((x) => x === reps[0]) ? `${reps.length} × ${reps[0]}${u}` : `${reps.join(", ")}${u}`;
      return kg ? `${r} à ${fmt(kg)} kg` : `${r}${u ? "" : reps.length > 1 && reps.every((x) => x === reps[0]) ? "" : " reps"}`;
    })
    .join(" · ");
}

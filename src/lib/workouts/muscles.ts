import { isWarmup } from "./names";
import type { ExerciseRow } from "./types";

export const MUSCLE_GROUPS = ["Pecs", "Dos", "Épaules", "Biceps", "Triceps", "Abdos", "Jambes"] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

// Reconnaissance d'après le nom de l'exercice (un exercice peut viser plusieurs groupes).
const RULES: [MuscleGroup, (n: string) => boolean][] = [
  ["Pecs", (n) => /pompes?\b(?!\s+diamant)|push.?up|d[ée]velopp[ée]\s+(couch[ée]|inclin|d[ée]clin|plat)(?!.*prise\s+serr)|[ée]cart[ée]|\bpecs?\b|bench/i.test(n)],
  ["Dos", (n) => /rowing|tirage|traction|pull.?up|chin.?up|pull[- ]?over|soulev[ée]\s+de\s+terre|deadlift|superman/i.test(n)],
  ["Biceps", (n) => /curl/i.test(n) && !/leg\s*curl|ischio/i.test(n)],
  ["Triceps", (n) => /triceps|diamant|prise\s+serr|dips|extension|barre\s+au\s+front|kickback/i.test(n) && !/extension.*(jambe|leg|quadri)/i.test(n)],
  ["Épaules", (n) => /militaire|overhead|[ée]l[ée]vations?\s+(lat|front)|oiseau|face\s*pull|[ée]paules?|arnold|shrug/i.test(n)],
  ["Abdos", (n) => /gainage|crunch|abdo|planche|plank|relev[ée]s?\s+de\s+jambes|russian|mountain|hollow/i.test(n)],
  [
    "Jambes",
    (n) =>
      /squat|fente|soulev[ée]\s+de\s+terre|deadlift|leg|mollet|hip\s*thrust|jambe|presse|ischio|quadri|chaise|bulgare|pistol/i.test(n) &&
      !/relev[ée]s?\s+de\s+jambes/i.test(n),
  ],
];

export function muscleGroups(name: string): MuscleGroup[] {
  return RULES.filter(([, test]) => test(name)).map(([g]) => g);
}

export type GroupShare = { group: MuscleGroup; sets: number; sessions: number; share: number };

/**
 * Répartition des séries par groupe musculaire. Une série compte pour chaque groupe visé
 * par l'exercice (un développé couché compte pour les pecs, pas pour les triceps).
 */
export function muscleSplit(sessions: { exercises: ExerciseRow[] }[]): {
  groups: GroupShare[];
  totalSets: number;
  unknown: string[];
} {
  const sets = new Map<MuscleGroup, number>();
  const seen = new Map<MuscleGroup, number>();
  const unknown = new Map<string, string>();
  let total = 0;
  for (const w of sessions) {
    const inSession = new Set<MuscleGroup>();
    for (const e of w.exercises) {
      if (isWarmup(e.name)) continue;
      const groups = muscleGroups(e.name);
      if (groups.length === 0) {
        unknown.set(e.name.trim().toLowerCase(), e.name.trim());
        continue;
      }
      for (const g of groups) {
        sets.set(g, (sets.get(g) ?? 0) + e.sets.length);
        inSession.add(g);
      }
      total += e.sets.length * groups.length;
    }
    for (const g of inSession) seen.set(g, (seen.get(g) ?? 0) + 1);
  }
  const groups = MUSCLE_GROUPS.map((group) => ({
    group,
    sets: sets.get(group) ?? 0,
    sessions: seen.get(group) ?? 0,
    share: total ? (sets.get(group) ?? 0) / total : 0,
  }));
  return { groups, totalSets: total, unknown: [...unknown.values()] };
}

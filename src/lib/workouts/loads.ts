import { z } from "zod";

export const LOAD_TYPES = ["barre", "halteres", "pdc", "temps", "autre"] as const;
export type LoadType = (typeof LOAD_TYPES)[number];

export const LOAD_LABELS: Record<LoadType, string> = {
  barre: "Barre",
  halteres: "Haltères",
  pdc: "Poids du corps",
  temps: "Temps (gainage…)",
  autre: "Machine / autre",
};

export const LOAD_SHORT: Record<LoadType, string> = {
  barre: "Barre",
  halteres: "Haltères",
  pdc: "PDC",
  temps: "Temps",
  autre: "Autre",
};

/** Type de charge deviné d'après le nom de l'exercice. */
export function guessLoadType(name: string): LoadType {
  const n = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (/haltere|db\b|dumbbell/.test(n)) return "halteres";
  if (/barre|barbell|soulevé|souleve|squat|deadlift|sdt/.test(n)) return "barre";
  if (/gainage|planche|plank|chaise|hollow|l.?sit/.test(n)) return "temps";
  if (/pompe|traction|dips|abdo|crunch|burpee|chin|pull.?up|push.?up/.test(n)) return "pdc";
  return "autre";
}

const plateSchema = z.object({
  kg: z.number().positive().max(50),
  count: z.number().int().min(0).max(40),
});

/** Matériel d'un utilisateur (profil). Les charges d'haltères sont par haltère. */
export const equipmentSchema = z.object({
  bar_kg: z.number().min(0).max(50).nullable(),
  dumbbell_kg: z.number().min(0).max(30).nullable(),
  plates: z.array(plateSchema).max(12),
});

export type Equipment = z.infer<typeof equipmentSchema>;

export function parseEquipment(raw: unknown): Equipment | null {
  const r = equipmentSchema.safeParse(raw);
  return r.success && r.data.plates.some((p) => p.count > 0) ? r.data : null;
}

const UNIT = 20; // calculs en vingtièmes de kilo (barre de 8,7 kg, disques de 1,25 kg)
const toUnits = (kg: number) => Math.round(kg * UNIT);
const fromUnits = (u: number) => u / UNIT;

type Plan = { base: number; perSide: number[] };

/**
 * Disques utilisables d'un côté : moitié du stock pour une barre,
 * quart pour une paire d'haltères chargées pareil.
 */
function sidePlates(eq: Equipment, type: "barre" | "halteres"): number[] {
  const share = type === "barre" ? 2 : 4;
  return eq.plates
    .flatMap((p) => Array.from({ length: Math.floor(p.count / share) }, () => p.kg))
    .sort((a, b) => b - a);
}

/** Pour chaque total d'un côté (en vingtièmes de kg), la combinaison avec le moins de disques. */
function sideCombos(plates: number[]): Map<number, number[]> {
  const best = new Map<number, number[]>([[0, []]]);
  for (const kg of plates) {
    const u = toUnits(kg);
    for (const [sum, combo] of [...best.entries()].sort((a, b) => b[0] - a[0])) {
      const next = sum + u;
      const cand = [...combo, kg];
      const cur = best.get(next);
      if (!cur || cand.length < cur.length) best.set(next, cand);
    }
  }
  return best;
}

const cache = new Map<string, Map<number, number[]>>();

function combos(eq: Equipment, type: "barre" | "halteres"): Plan & { table: Map<number, number[]> } {
  const base = type === "barre" ? (eq.bar_kg ?? 0) : (eq.dumbbell_kg ?? 0);
  const plates = sidePlates(eq, type);
  const key = `${type}:${plates.join(",")}`;
  let table = cache.get(key);
  if (!table) {
    table = sideCombos(plates);
    cache.set(key, table);
  }
  return { base, perSide: plates, table };
}

const loadable = (type: LoadType): type is "barre" | "halteres" => type === "barre" || type === "halteres";

/** Charges totales faisables (barre : total ; haltères : par haltère), croissantes. */
export function feasibleLoads(eq: Equipment | null, type: LoadType): number[] | null {
  if (!eq || !loadable(type)) return null;
  const { base, table } = combos(eq, type);
  return [...table.keys()].map((u) => fromUnits(toUnits(base) + 2 * u)).sort((a, b) => a - b);
}

/** Disques d'un côté pour une charge donnée, ou null si elle n'est pas faisable. */
export function platesPerSide(eq: Equipment | null, type: LoadType, total: number): number[] | null {
  if (!eq || !loadable(type)) return null;
  const { base, table } = combos(eq, type);
  const side = toUnits(total) - toUnits(base);
  if (side < 0 || side % 2 !== 0) return null;
  return table.get(side / 2) ?? null;
}

/** Charges faisables les plus proches au-dessous et au-dessus. */
export function nearestLoads(eq: Equipment | null, type: LoadType, total: number): { below?: number; above?: number } {
  const loads = feasibleLoads(eq, type);
  if (!loads) return {};
  return { below: [...loads].reverse().find((l) => l < total), above: loads.find((l) => l > total) };
}

/** Pas des boutons − et + : charge faisable suivante, sinon 1 kg. */
export function stepLoad(eq: Equipment | null, type: LoadType, current: number | null, dir: 1 | -1): number | null {
  const loads = feasibleLoads(eq, type);
  if (loads && loads.length > 0) {
    if (current === null) return dir > 0 ? loads[0] : null;
    const next = dir > 0 ? loads.find((l) => l > current + 1e-9) : [...loads].reverse().find((l) => l < current - 1e-9);
    return next ?? current;
  }
  if (current === null) return dir > 0 ? 1 : null;
  const next = Math.round((current + dir) * 100) / 100;
  if (next <= 0) return type === "pdc" ? null : 0;
  return next;
}

const fmt = (n: number) => String(n).replace(".", ",");

/** « 10 + 2 + 1 par côté » ou « barre seule ». */
export function describeLoading(type: LoadType, plates: number[]): string {
  if (plates.length === 0) return type === "barre" ? "barre seule" : "haltère à vide";
  const counts = new Map<number, number>();
  for (const p of plates) counts.set(p, (counts.get(p) ?? 0) + 1);
  const parts = [...counts.entries()].map(([kg, n]) => (n > 1 ? `${n} × ${fmt(kg)}` : fmt(kg)));
  return `${parts.join(" + ")} kg par côté`;
}

/** Texte court du matériel : « barre 8,7 kg · haltères 2 kg · disques 4 × 10, 4 × 5 ». */
export function describeEquipment(eq: Equipment | null): string {
  if (!eq) return "—";
  const parts = [];
  if (eq.bar_kg !== null) parts.push(`barre ${fmt(eq.bar_kg)} kg`);
  if (eq.dumbbell_kg !== null) parts.push(`haltères ${fmt(eq.dumbbell_kg)} kg`);
  const plates = eq.plates.filter((p) => p.count > 0).sort((a, b) => b.kg - a.kg);
  if (plates.length) parts.push(`disques ${plates.map((p) => `${p.count} × ${fmt(p.kg)}`).join(", ")}`);
  return parts.join(" · ");
}

/**
 * Ce qu'il faut changer d'un côté pour passer d'un chargement à l'autre.
 * Ex. [5, 2] → [5, 2, 2] : { add: [2], remove: [] }.
 */
export function plateDiff(from: number[], to: number[]): { add: number[]; remove: number[] } {
  const rest = [...from];
  const add: number[] = [];
  for (const p of to) {
    const i = rest.indexOf(p);
    if (i >= 0) rest.splice(i, 1);
    else add.push(p);
  }
  return { add, remove: rest };
}

/** Type de charge d'un exercice, deviné d'après son nom s'il n'a pas été enregistré. */
export const loadTypeOf = (e: { name: string; load_type?: LoadType | null }): LoadType => e.load_type ?? guessLoadType(e.name);

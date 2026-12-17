import { describe, expect, it } from "vitest";
import {
  describeEquipment,
  describeLoading,
  feasibleLoads,
  guessLoadType,
  nearestLoads,
  parseEquipment,
  platesPerSide,
  stepLoad,
  type Equipment,
} from "@/lib/workouts/loads";

// Le kit d'Alex : barre 8,7 kg, haltères 2 kg à vide.
const kit: Equipment = {
  bar_kg: 8.7,
  dumbbell_kg: 2,
  plates: [
    { kg: 10, count: 4 },
    { kg: 5, count: 4 },
    { kg: 2, count: 8 },
    { kg: 1, count: 4 },
  ],
};

describe("charges faisables", () => {
  it("barre : 8,7 kg + paires de disques, par pas de 2 kg jusqu'à 88,7 kg", () => {
    const loads = feasibleLoads(kit, "barre")!;
    expect(loads[0]).toBe(8.7);
    expect(loads.at(-1)).toBe(88.7);
    expect(loads).toContain(36.7);
    expect(loads).not.toContain(22);
    expect(loads).not.toContain(37.7);
  });

  it("haltères : par haltère, chaque paire se partage les disques", () => {
    const loads = feasibleLoads(kit, "halteres")!;
    expect(loads[0]).toBe(2);
    expect(loads.at(-1)).toBe(42);
    expect(loads).toContain(28);
    expect(loads).not.toContain(27);
  });

  it("donne le chargement par côté avec le moins de disques", () => {
    expect(platesPerSide(kit, "halteres", 28)).toEqual([10, 2, 1]);
    expect(describeLoading("halteres", platesPerSide(kit, "halteres", 28)!)).toBe("10 + 2 + 1 kg par côté");
    expect(describeLoading("barre", platesPerSide(kit, "barre", 32.7)!)).toBe("10 + 2 kg par côté");
    expect(describeLoading("barre", platesPerSide(kit, "barre", 8.7)!)).toBe("barre seule");
    expect(platesPerSide(kit, "barre", 22.7)).toEqual([5, 2]);
    expect(platesPerSide(kit, "barre", 23.7)).toBeNull();
    expect(platesPerSide(kit, "barre", 22)).toBeNull();
  });

  it("propose les charges voisines d'une charge impossible", () => {
    expect(nearestLoads(kit, "barre", 22)).toEqual({ below: 20.7, above: 22.7 });
  });

  it("les boutons − et + sautent aux charges faisables", () => {
    expect(stepLoad(kit, "barre", 22, 1)).toBe(22.7);
    expect(stepLoad(kit, "barre", 22.7, -1)).toBe(20.7);
    expect(stepLoad(kit, "halteres", 26, 1)).toBe(28);
    expect(stepLoad(kit, "barre", null, 1)).toBe(8.7);
    expect(stepLoad(kit, "barre", 88.7, 1)).toBe(88.7);
    expect(stepLoad(null, "barre", 20, 1)).toBe(21);
    expect(stepLoad(kit, "pdc", null, 1)).toBe(1);
    expect(stepLoad(kit, "pdc", 1, -1)).toBeNull();
  });

  it("ignore un matériel vide ou invalide", () => {
    expect(parseEquipment(null)).toBeNull();
    expect(parseEquipment({ bar_kg: 10, dumbbell_kg: null, plates: [] })).toBeNull();
    expect(parseEquipment(kit)).toEqual(kit);
    expect(describeEquipment(kit)).toBe("barre 8,7 kg · haltères 2 kg · disques 4 × 10, 4 × 5, 8 × 2, 4 × 1");
  });

  it("devine le type de charge d'après le nom", () => {
    expect(guessLoadType("Développé couché haltères")).toBe("halteres");
    expect(guessLoadType("Rowing barre")).toBe("barre");
    expect(guessLoadType("Tractions")).toBe("pdc");
    expect(guessLoadType("Poulie haute")).toBe("autre");
    expect(guessLoadType("Gainage")).toBe("temps");
  });
});

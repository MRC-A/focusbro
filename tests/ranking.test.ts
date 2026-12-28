import { describe, expect, it } from "vitest";
import { buildGrids, duel, formatMetric, periodStart, sortBoard, stripRange, weekCells } from "@/lib/community/ranking";
import { parisMidnight } from "@/lib/paris";

const row = (name: string, o: Partial<{ active_days: number; sessions: number; minutes: number; km: number; tonnage_kg: number }>) => ({
  display_name: name,
  username: name,
  active_days: 0,
  sessions: 0,
  minutes: 0,
  km: 0,
  tonnage_kg: 0,
  ...o,
});

describe("classement", () => {
  it("calcule minuit à Paris en hiver et en été", () => {
    expect(parisMidnight("2026-12-14").toISOString()).toBe("2026-12-13T23:00:00.000Z");
    expect(parisMidnight("2026-07-01").toISOString()).toBe("2026-06-30T22:00:00.000Z");
  });

  it("démarre la semaine le lundi, le mois le 1er, l'année le 1er janvier", () => {
    const now = new Date("2026-12-18T10:00:00Z"); // vendredi
    expect(periodStart("semaine", now).toISOString()).toBe("2026-12-13T23:00:00.000Z");
    expect(periodStart("mois", now).toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(periodStart("annee", now).toISOString()).toBe("2025-12-31T23:00:00.000Z");
  });

  it("trie par régularité puis départage par séances", () => {
    const rows = [row("a", { active_days: 3, sessions: 3 }), row("b", { active_days: 3, sessions: 4 }), row("c", { active_days: 4, sessions: 4, km: 20 })];
    expect(sortBoard(rows, "regularite").map((r) => r.username)).toEqual(["c", "b", "a"]);
    expect(sortBoard(rows, "km").map((r) => r.username)).toEqual(["c", "b", "a"]);
  });

  it("formate chaque mesure", () => {
    expect(formatMetric(95, "temps")).toBe("1 h 35");
    expect(formatMetric(2350, "tonnage")).toBe("2,4 t");
    expect(formatMetric(12.5, "km")).toBe("12,5 km");
    expect(formatMetric(4, "regularite")).toBe("4 jours");
    expect(formatMetric(1, "seances")).toBe("1 séance");
  });

  it("place chaque séance sur la frise du mois", () => {
    const { start, days } = stripRange("mois", new Date("2026-12-18T10:00:00Z"));
    expect([start, days]).toEqual(["2026-12-01", 31]);
    const grids = buildGrids(
      [
        { user_id: "a", day: "2026-12-01", muscu: true, cardio: false },
        { user_id: "a", day: "2026-12-18", muscu: true, cardio: true },
        { user_id: "b", day: "2026-12-31", muscu: false, cardio: true },
        { user_id: "b", day: "2026-11-30", muscu: true, cardio: false },
      ],
      start,
      days,
    );
    expect(grids.get("a")?.[0]).toBe("m");
    expect(grids.get("a")?.[17]).toBe("b");
    expect(grids.get("b")?.filter(Boolean)).toEqual(["c"]);
    expect(grids.get("b")?.[30]).toBe("c");
  });

  it("couvre la semaine, les mois courts et l'année en semaines pleines", () => {
    expect(stripRange("semaine", new Date("2026-12-18T10:00:00Z"))).toEqual({ start: "2026-12-14", days: 7 });
    expect(stripRange("mois", new Date("2028-02-10T10:00:00Z")).days).toBe(29);
    // 2026 commence un jeudi : la frise part du lundi 29 décembre 2025.
    expect(stripRange("annee", new Date("2026-12-18T10:00:00Z"))).toEqual({ start: "2025-12-29", days: 53 * 7 });
  });

  it("résume chaque semaine de l'année", () => {
    expect(weekCells(["m", "", "c", "", "", "", "", "", "", "", "", "", "", "", "m", "m"])).toEqual([
      { cat: "b", days: 2 },
      { cat: "", days: 0 },
      { cat: "m", days: 2 },
    ]);
  });

  it("compte le face-à-face en ignorant les mesures vides", () => {
    const base = { username: null, display_name: "", sessions: 0, active_days: 0, km: 0, minutes: 0, tonnage_kg: 0 };
    const d = duel({ ...base, active_days: 4, minutes: 90 }, { ...base, active_days: 3, minutes: 120, tonnage_kg: 500 });
    expect(d.lines.map((l) => l.metric)).toEqual(["regularite", "temps", "tonnage"]);
    expect([d.won, d.lost]).toEqual([1, 2]);
  });
});

import { describe, expect, it } from "vitest";
import { compareExercise, estimated1RM, volume } from "@/lib/workouts/compare";
import { monthCalendar, streakWeeks, weeklySeries } from "@/lib/workouts/stats";

describe("comparaison d'exercice", () => {
  it("progrès quand la charge monte", () => {
    const r = compareExercise("Rowing", [{ reps: 8, weight_kg: 24.7 }], [{ reps: 10, weight_kg: 22.7 }]);
    expect(r.verdict).toBe("progres");
    expect(r.detail).toBe("+2 kg sur la meilleure série");
  });
  it("progrès quand les reps montent à charge égale", () => {
    const r = compareExercise(
      "Rowing",
      [{ reps: 10, weight_kg: 22.7 }, { reps: 10, weight_kg: 22.7 }],
      [{ reps: 9, weight_kg: 22.7 }, { reps: 9, weight_kg: 22.7 }],
    );
    expect(r.verdict).toBe("progres");
    expect(r.detail).toBe("+1 rep à 22,7 kg");
  });
  it("stagne si identique", () => {
    const s = [{ reps: 12, weight_kg: 10 }];
    expect(compareExercise("Ext", s, s).verdict).toBe("stagne");
  });
  it("recul si charge en baisse", () => {
    expect(compareExercise("DC", [{ reps: 8, weight_kg: 18 }], [{ reps: 6, weight_kg: 20 }]).verdict).toBe("recul");
  });
  it("poids du corps : compare les reps", () => {
    const r = compareExercise("Pompes", [{ reps: 10, weight_kg: null }], [{ reps: 8, weight_kg: null }]);
    expect(r.verdict).toBe("progres");
  });
  it("nouveau sans historique", () => {
    expect(compareExercise("X", [{ reps: 5, weight_kg: 10 }], undefined).verdict).toBe("nouveau");
  });
  it("volume et 1RM", () => {
    expect(volume([{ name: "a", sets: [{ reps: 10, weight_kg: 20 }, { reps: 10, weight_kg: null }] }])).toBe(200);
    expect(estimated1RM({ reps: 6, weight_kg: 28 })).toBeCloseTo(33.6);
  });
});

describe("stats", () => {
  const now = new Date(2026, 11, 17, 12);
  const w = (d: Date, category: "muscu" | "cardio" = "muscu", duration_min: number | null = 60) => ({
    performed_at: d.toISOString(),
    category,
    duration_min,
    volume: 2000,
  });

  it("séries hebdo", () => {
    const list = [w(new Date(2026, 11, 15)), w(new Date(2026, 11, 16), "cardio", 90), w(new Date(2026, 11, 8))];
    expect(weeklySeries(list, "tout", 3, now)).toEqual([0, 1, 2]);
    expect(weeklySeries(list, "muscu", 3, now)).toEqual([0, 2, 2]);
    expect(weeklySeries(list, "cardio", 3, now)).toEqual([0, 0, 1.5]);
  });

  it("série de semaines", () => {
    const list = [
      w(new Date(2026, 11, 1)), w(new Date(2026, 11, 2)),
      w(new Date(2026, 11, 8)), w(new Date(2026, 11, 9)),
      w(new Date(2026, 11, 15)),
    ];
    expect(streakWeeks(list, 2, now)).toBe(2);
    expect(streakWeeks([...list, w(new Date(2026, 11, 16))], 2, now)).toBe(3);
  });

  it("calendrier : décembre 2026 commence un mardi", () => {
    const cells = monthCalendar([w(new Date(2026, 11, 15, 18))], 2026, 11);
    expect(cells[0]).toBeNull();
    expect(cells[1]).toEqual({ day: 1, cats: [] });
    expect(cells.find((c) => c?.day === 15)?.cats).toEqual(["muscu"]);
  });
});

import { pace, speed } from "@/lib/workouts/advice";
describe("allure", () => {
  it("calcule l'allure et la vitesse", () => {
    expect(pace(66.4, 12.4)).toBe("5:21 /km");
    expect(speed(60, 25)).toBe("25 km/h");
    expect(pace(null, 10)).toBeNull();
  });
});

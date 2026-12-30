import { describe, expect, it } from "vitest";
import { rankRuns, runScore } from "@/lib/workouts/run-score";

const run = (duration_min: number | null, distance_km: number | null, elevation_m: number | null, cardio_type: "course" | "padel" = "course") => ({ cardio_type, duration_min, distance_km, elevation_m });

describe("score de course", () => {
  it("vaut le temps réel sur 10 km plat", () => {
    expect(runScore(run(50, 10, 0))).toBe(50);
  });

  it("tient compte du dénivelé et de la distance", () => {
    // 30 décembre 2026 : 45:37 avec les secondes de Strava, 45:06 avec les 30 min enregistrées.
    expect(runScore(run(1820 / 60, 5.71876, 108.7))! * 60).toBeCloseTo(2737, -1);
    expect(runScore(run(30, 5.72, 109))).toBeCloseTo(45.1, 1);
    expect(runScore(run(50, 10, 100))!).toBeLessThan(50);
  });

  it("ne note pas sans dénivelé connu, sous 3 km ou hors course", () => {
    expect(runScore(run(30, 5.72, null))).toBeNull();
    expect(runScore(run(13, 2.55, 7))).toBeNull();
    expect(runScore(run(null, 5, 10))).toBeNull();
    expect(runScore(run(90, 6, 0, "padel"))).toBeNull();
  });

  it("classe la meilleure d'abord", () => {
    expect(rankRuns([run(24, 5.03, 32), run(65, 10.96, 336), run(30, 5.72, null), run(30, 5.72, 109)]).map((r) => r.distance_km)).toEqual([10.96, 5.72, 5.03]);
  });
});

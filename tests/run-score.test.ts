import { describe, expect, it } from "vitest";
import { neighbours, rankRuns, flat10kMinutes } from "@/lib/workouts/run-score";

const run = (duration_min: number | null, distance_km: number | null, elevation_m: number | null, cardio_type: "course" | "padel" = "course") => ({ cardio_type, duration_min, distance_km, elevation_m });

describe("équivalent 10 km plat", () => {
  it("laisse un 10 km plat à son temps réel", () => {
    expect(flat10kMinutes(run(50, 10, 0))).toBe(50);
    expect(flat10kMinutes(run(40, 10, 0))).toBe(40);
  });

  it("à la même allure, plus long ou plus vallonné donne un meilleur temps", () => {
    expect(flat10kMinutes(run(75, 15, 0))!).toBeLessThan(50);
    expect(flat10kMinutes(run(25, 5, 0))!).toBeGreaterThan(50);
    expect(flat10kMinutes(run(50, 10, 100))!).toBeLessThan(50);
  });

  it("suit la loi de Riegel : doubler la distance en 2^1,07 fois le temps revient au même", () => {
    expect(flat10kMinutes(run(50 * 2 ** 1.07, 20, 0))).toBeCloseTo(50);
  });

  it("compte 100 m de D+ comme 650 m de plat", () => {
    expect(flat10kMinutes(run(50, 10, 100))).toBeCloseTo(flat10kMinutes(run(50, 10.65, 0))!);
  });

  it("n'estime rien sans dénivelé connu, sous 3 km ou hors course", () => {
    expect(flat10kMinutes(run(30, 5.72, null))).toBeNull();
    expect(flat10kMinutes(run(13, 2.55, 7))).toBeNull();
    expect(flat10kMinutes(run(null, 5, 10))).toBeNull();
    expect(flat10kMinutes(run(90, 6, 0, "padel"))).toBeNull();
  });

  it("classe la meilleure d'abord", () => {
    expect(rankRuns([run(24, 5.03, 32), run(65, 10.96, 336), run(30, 5.72, null), run(30, 5.72, 109)]).map((r) => r.distance_km)).toEqual([5.03, 5.72, 10.96]);
  });

  it("entoure une course de ses voisines au classement", () => {
    const ranked = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({ id }));
    const around = (id: string) => neighbours(ranked, id).map((r) => `${r.rank}${r.id}`).join(" ");
    expect(around("d")).toBe("2b 3c 4d 5e 6f");
    expect(around("a")).toBe("1a 2b 3c 4d 5e");
    expect(around("g")).toBe("3c 4d 5e 6f 7g");
    expect(neighbours(ranked.slice(0, 2), "b")).toHaveLength(2);
    expect(neighbours(ranked, "absente")).toEqual([]);
  });
});

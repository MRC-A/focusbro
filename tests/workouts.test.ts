import { describe, expect, it } from "vitest";
import { workoutInputSchema } from "@/lib/workouts/schema";
import { startOfWeek, weekGrid } from "@/lib/workouts/week";

describe("workoutInputSchema", () => {
  it("accepte une séance muscu", () => {
    const r = workoutInputSchema.safeParse({
      category: "muscu",
      exercises: [{ name: "Rowing barre", sets: [{ reps: 10, weight_kg: 22.7 }] }],
    });
    expect(r.success).toBe(true);
  });

  it("exige un type pour le cardio", () => {
    expect(workoutInputSchema.safeParse({ category: "cardio" }).success).toBe(false);
    expect(workoutInputSchema.safeParse({ category: "cardio", cardio_type: "padel", duration_min: 90 }).success).toBe(true);
  });
});

describe("semaine", () => {
  it("commence le lundi à minuit, heure de Paris", () => {
    expect(startOfWeek(new Date("2026-12-17T09:00:00Z")).toISOString()).toBe("2026-12-13T23:00:00.000Z");
    // Lundi 0 h 30 à Paris, encore dimanche en UTC : c'est déjà la nouvelle semaine.
    expect(startOfWeek(new Date("2026-12-20T23:30:00Z")).toISOString()).toBe("2026-12-20T23:00:00.000Z");
  });

  it("place les séances sur les bons jours", () => {
    const now = new Date(2026, 11, 17, 9, 0);
    const grid = weekGrid(
      [
        { performed_at: new Date(2026, 11, 14, 18).toISOString(), category: "muscu" },
        { performed_at: new Date(2026, 11, 14, 20).toISOString(), category: "muscu" },
        { performed_at: new Date(2026, 11, 16, 7).toISOString(), category: "cardio" },
        { performed_at: new Date(2026, 11, 10, 7).toISOString(), category: "cardio" },
      ],
      now,
    );
    expect(grid).toEqual([["muscu"], [], ["cardio"], [], [], [], []]);
  });
});

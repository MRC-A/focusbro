import { describe, expect, it } from "vitest";
import { compareExercise, estimated1RM, volume } from "@/lib/workouts/compare";
import { activityCalendar, parsePeriod } from "@/lib/workouts/calendar";
import { planDayLabel } from "@/lib/workouts/plans";
import { addDays, parisToday } from "@/lib/paris";
import { exerciseProgress, practicedExercises } from "@/lib/workouts/progress";
import { muscleGroups, muscleSplit } from "@/lib/workouts/muscles";
import { bestStreak, regularityTrend, streakWeeks, weekIndex, weeklySeries } from "@/lib/workouts/stats";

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
    const vol = (name: string, load_type?: "halteres" | "temps") => volume([{ name, load_type, sets: [{ reps: 10, weight_kg: 24 }] }]);
    expect(["Développé couché haltères", "Rowing unilatéral haltère", "Extension triceps haltère", "Rowing barre"].map((n) => vol(n))).toEqual([480, 480, 240, 240]);
    expect([vol("Curl marteau", "halteres"), vol("Gainage lesté", "temps")]).toEqual([480, 0]);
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

  it("index de semaine pour le détail des barres", () => {
    expect(weekIndex(new Date(2026, 11, 15).toISOString(), 3, now)).toBe(2);
    expect(weekIndex(new Date(2026, 11, 13, 20).toISOString(), 3, now)).toBe(1);
    expect(weekIndex(new Date(2026, 10, 20).toISOString(), 3, now)).toBe(-1);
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

  it("lecture de la tendance, sans compter la semaine en cours", () => {
    expect(regularityTrend([1, 2, 3, 5, 4, 4, 4, 4, 0], 4)).toMatchObject({ recent: 16, before: 11, tone: "good" });
    expect(regularityTrend([4, 4, 4, 4, 2, 4, 1, 2, 3], 4)).toMatchObject({ recent: 9, before: 16, tone: "warn", text: "Tu ralentis, objectif tenu 1 semaine sur 4" });
    expect(regularityTrend([2, 2, 2, 2, 0, 0, 0, 0, 1], 4)).toMatchObject({ tone: "warn", text: "À l'arrêt depuis 4 semaines" });
  });

  it("plus longue série, même interrompue depuis", () => {
    const week = (d: number) => [w(new Date(2026, 9, d)), w(new Date(2026, 9, d + 1))];
    expect(bestStreak([...week(6), ...week(13), ...week(20), ...[w(new Date(2026, 11, 15))]], 2, now)).toBe(3);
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

describe("activityCalendar", () => {
  const now = new Date("2026-12-17T10:00:00+01:00");

  it("liste les mois du plus récent au plus ancien, avec le total de séances", () => {
    const cal = activityCalendar(
      [
        { performed_at: "2026-12-16T18:00:00+01:00", category: "muscu", cardio_type: null },
        { performed_at: "2026-12-16T20:00:00+01:00", category: "cardio", cardio_type: "padel" },
        { performed_at: "2026-11-30T23:30:00+01:00", category: "cardio", cardio_type: "course" },
        { performed_at: "2025-12-31T23:30:00Z", category: "cardio", cardio_type: "velo" }, // 1er janvier à Paris
      ],
      14,
      now,
    );
    expect(cal.map((m) => `${m.year}-${m.month + 1}:${m.count}`).slice(0, 2)).toEqual(["2026-12:2", "2026-11:1"]);
    expect(cal[13]).toMatchObject({ year: 2025, month: 10 });
    expect(cal[11]).toMatchObject({ year: 2026, month: 0, count: 1 });
    // Décembre 2026 commence un mardi : une case vide devant.
    expect(cal[0].cells[0]).toBeNull();
    const d16 = cal[0].cells.find((c) => c?.day === 16);
    expect(d16?.kinds).toEqual(["muscu", "cardio"]);
    expect(d16?.detail).toBe("Muscu + Padel");
    expect(cal[0].cells.find((c) => c?.day === 17)).toMatchObject({ today: true, future: false });
    expect(cal[0].cells.find((c) => c?.day === 18)).toMatchObject({ future: true });
  });

  it("prend 3 mois par défaut", () => {
    expect(parsePeriod(undefined)).toBe(3);
    expect(parsePeriod("12")).toBe(12);
    expect(parsePeriod("7")).toBe(3);
  });
});

describe("séances prévues : dates", () => {
  it("donne la date du jour à Paris", () => {
    expect(parisToday(new Date("2026-12-17T23:30:00Z"))).toBe("2026-12-18");
  });
  it("libelle les jours proches", () => {
    expect(planDayLabel("2026-12-17", "2026-12-17")).toBe("aujourd'hui");
    expect(planDayLabel(addDays("2026-12-17", 1), "2026-12-17")).toBe("demain");
    expect(planDayLabel("2026-12-16", "2026-12-17")).toBe("hier");
    expect(planDayLabel("2026-12-20", "2026-12-17")).toBe("dimanche 20 décembre");
  });
});

describe("courbes de progression par exercice", () => {
  const sessions = [
    {
      performed_at: "2026-12-01T18:00:00Z",
      exercises: [
        { name: "Rowing barre", load_type: "barre" as const, sets: [{ reps: 10, weight_kg: 28.7 }, { reps: 8, weight_kg: 32.7 }] },
        { name: "Tractions", sets: [{ reps: 6, weight_kg: null }, { reps: 8, weight_kg: null }] },
        { name: "Gainage", load_type: "temps" as const, sets: [{ reps: 45, weight_kg: null }] },
      ],
    },
    {
      performed_at: "2026-12-08T18:00:00Z",
      exercises: [
        { name: "rowing barre", load_type: "barre" as const, sets: [{ reps: 10, weight_kg: 32.7 }, { reps: 6, weight_kg: 32.7 }] },
        { name: "Tractions", load_type: "pdc" as const, sets: [{ reps: 9, weight_kg: null }] },
        { name: "Gainage", load_type: "temps" as const, sets: [{ reps: 60, weight_kg: null }, { reps: 50, weight_kg: null }] },
      ],
    },
  ];

  it("liste les exercices du plus pratiqué au moins pratiqué", () => {
    expect(practicedExercises(sessions).map((e) => [e.key, e.count])).toEqual([
      ["gainage", 2],
      ["rowing barre", 2],
      ["tractions", 2],
    ]);
  });

  it("suit la force estimée d'un exercice chargé : des reps en plus comptent", () => {
    const p = exerciseProgress(sessions, "rowing barre")!;
    expect(p.metric).toBe("kg");
    expect(p.points.map((x) => [x.value, x.detail])).toEqual([
      [41.4, "32,7 kg × 8"],
      [43.6, "32,7 kg × 10"],
    ]);
  });

  it("suit les reps au poids du corps et les secondes au gainage", () => {
    expect(exerciseProgress(sessions, "tractions")!.points.map((x) => x.detail)).toEqual(["8 reps", "9 reps"]);
    const g = exerciseProgress(sessions, "gainage")!;
    expect(g.metric).toBe("sec");
    expect(g.points.map((x) => x.value)).toEqual([45, 60]);
  });

  it("ne renvoie rien pour un exercice inconnu", () => {
    expect(exerciseProgress(sessions, "squat")).toBeNull();
  });
});

describe("groupes musculaires", () => {
  it("reconnaît les groupes d'après le nom", () => {
    expect(muscleGroups("Développé couché haltères")).toEqual(["Pecs"]);
    expect(muscleGroups("Pompes diamant")).toEqual(["Triceps"]);
    expect(muscleGroups("Rowing barre")).toEqual(["Dos"]);
    expect(muscleGroups("Curl marteau")).toEqual(["Biceps"]);
    expect(muscleGroups("Élévations latérales")).toEqual(["Épaules"]);
    expect(muscleGroups("Relevés de jambes")).toEqual(["Abdos"]);
    expect(muscleGroups("Soulevé de terre")).toEqual(["Dos", "Jambes"]);
    expect(muscleGroups("Poulie mystère")).toEqual([]);
  });

  it("répartit les séries et compte les séances par groupe", () => {
    const sets = (n: number) => Array.from({ length: n }, () => ({ reps: 10, weight_kg: 20 }));
    const split = muscleSplit([
      { exercises: [{ name: "Développé couché", sets: sets(4) }, { name: "Dips", sets: sets(2) }, { name: "Machine X", sets: sets(3) }] },
      { exercises: [{ name: "Rowing barre", sets: sets(4) }, { name: "Curl barre", sets: sets(3) }, { name: "Pompes", sets: sets(3) }] },
    ]);
    const by = Object.fromEntries(split.groups.map((g) => [g.group, [g.sets, g.sessions]]));
    expect(by.Pecs).toEqual([7, 2]);
    expect(by.Dos).toEqual([4, 1]);
    expect(by.Triceps).toEqual([2, 1]);
    expect(by.Jambes).toEqual([0, 0]);
    expect(split.totalSets).toBe(16);
    expect(split.unknown).toEqual(["Machine X"]);
  });
});

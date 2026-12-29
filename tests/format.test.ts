import { describe, expect, it } from "vitest";
import { positionSentence } from "@/lib/community/ranking";
import { fromLocalInput, parseDecimal, toLocalInput } from "@/lib/datetime";
import { effortOf } from "@/lib/effort";
import { formatDay, formatNumber } from "@/lib/format";
import { nextTimeAdvice, pace, speed } from "@/lib/workouts/advice";
import { compareExercise, formatSet } from "@/lib/workouts/compare";
import { exerciseProgress, trendLabel } from "@/lib/workouts/progress";
import { frequentCardio } from "@/lib/workouts/schema";
import { mountedPlates, newDraft, newExercise, startInput } from "@/lib/workouts/session";
import { regularityTrend } from "@/lib/workouts/stats";

const kg = (weight_kg: number | null, reps: number) => ({ weight_kg, reps });

describe("saisie", () => {
  it("lit les nombres à la française", () => {
    expect(["22,7", " 22.7 ", "", "abc", "0"].map(parseDecimal)).toEqual([22.7, 22.7, null, null, 0]);
  });

  it("aller-retour entre l'heure de l'appareil et l'heure enregistrée", () => {
    const d = new Date("2026-12-28T09:05:00Z");
    expect(fromLocalInput(toLocalInput(d))).toBe(d.toISOString());
  });
});

describe("textes", () => {
  it("dates à l'heure de Paris, nombres à la française", () => {
    expect(formatDay("2026-12-27T23:30:00Z")).toBe("Lundi 28 décembre");
    expect(formatNumber(8.25)).toMatch(/^8,[23]$/);
  });

  it("ressenti en mots", () => {
    expect([null, 1, 4, 5, 8, 10].map((r) => effortOf(r)?.label)).toEqual([undefined, "Facile", "Facile", "Bien", "Dur", "À fond"]);
  });

  it("allure et vitesse, sans jamais afficher 60 secondes", () => {
    expect(pace(45, 8.4)).toBe("5:21 /km");
    expect(pace(29.99, 5)).toBe("6:00 /km");
    expect(speed(60, 25.04)).toBe("25 km/h");
    expect([pace(null, 5), pace(30, 0), speed(30, null)]).toEqual([null, null, null]);
  });

  it("une série : charge, poids du corps ou temps", () => {
    expect([formatSet(kg(22.7, 8)), formatSet(kg(null, 12)), formatSet(kg(null, 45), "temps"), formatSet(kg(5, 45), "temps"), formatSet(null)]).toEqual([
      "22,7 kg × 8",
      "12 reps",
      "45 s",
      "45 s avec 5 kg",
      "—",
    ]);
  });
});

describe("conseil pour la prochaine fois", () => {
  it("après un recul, retrouver le niveau d'avant", () => {
    expect(nextTimeAdvice(compareExercise("x", [kg(20, 6)], [kg(24, 8)]))).toBe("Retrouve 24 kg × 8, si tu es bien reposé");
  });

  it("gainage : en secondes", () => {
    const hold = (now: number, before: number) => nextTimeAdvice(compareExercise("Gainage", [kg(null, now)], [kg(null, before)], { unit: "s" }), { loadType: "temps" });
    expect(hold(60, 50)).toBe("Vise 65 s");
    expect(hold(30, 60)).toBe("Retrouve 60 s");
  });

  it("première fois : poser un repère", () => {
    expect(nextTimeAdvice(compareExercise("Pompes", [kg(null, 12)], undefined))).toBe("Refais 12 reps pour avoir un repère");
  });
});

describe("comparaison à charges différentes", () => {
  it("juge le niveau, pas seulement le poids", () => {
    const verdict = (now: ReturnType<typeof kg>, before: ReturnType<typeof kg>) => compareExercise("x", [now], [before]).verdict;
    expect(verdict(kg(26, 7), kg(24, 8))).toBe("progres");
    expect(verdict(kg(30, 1), kg(24, 10))).toBe("stagne");
    expect(verdict(kg(22, 11), kg(24, 8))).toBe("stagne");
    expect(verdict(kg(20, 8), kg(24, 8))).toBe("recul");
  });
});

describe("séance en cours", () => {
  it("prépare un nouvel exercice selon son type", () => {
    expect(newExercise("Gainage", {}).sets.map((s) => s.reps)).toEqual(["30", "30", "30"]);
    expect(newExercise("Rowing barre", { sets: [kg(32.7, 8)] })).toMatchObject({ loadType: "barre", sets: [{ kg: "32,7", reps: "8", done: false }] });
  });

  it("retrouve les disques déjà montés sur la même barre", () => {
    const eq = { bar_kg: 8.7, dumbbell_kg: 2, plates: [{ kg: 10, count: 4 }, { kg: 5, count: 4 }] };
    const d = newDraft({}, {
      title: "Dos",
      exercises: [
        { name: "Rowing barre", sets: [kg(28.7, 10), kg(38.7, 8)] },
        { name: "Curl haltères", sets: [kg(12, 10)] },
      ],
    });
    expect(mountedPlates(d, eq, 0, 0)).toBeNull();
    Object.assign(d.exercises[0].sets[0], { done: true, doneAt: 1000 });
    expect(mountedPlates(d, eq, 0, 1)).toEqual([10]);
    expect(mountedPlates(d, eq, 1, 0)).toBeNull();
  });

  it("propose comme début la première série cochée si elle précède l'ouverture", () => {
    const d = newDraft({}, { title: "", exercises: [{ name: "Pompes", sets: [kg(null, 10)] }] });
    d.startedAt = new Date(2026, 11, 28, 18, 0).getTime();
    expect(startInput(d)).toBe("2026-12-28T18:00");
    Object.assign(d.exercises[0].sets[0], { done: true, doneAt: new Date(2026, 11, 28, 17, 45).getTime() });
    expect(startInput(d)).toBe("2026-12-28T17:45");
  });
});

describe("tendances", () => {
  it("écart entre la première et la dernière séance", () => {
    const at = (day: number, set: ReturnType<typeof kg>) => ({ performed_at: `2026-12-0${day}T10:00:00Z`, exercises: [{ name: "Curl", sets: [set] }] });
    const trend = (...sets: ReturnType<typeof kg>[]) => trendLabel(exerciseProgress(sets.map((s, i) => at(i + 1, s)), "curl")!).label;
    expect([trend(kg(10, 8)), trend(kg(10, 8), kg(12.5, 8)), trend(kg(null, 9), kg(null, 8)), trend(kg(20, 8), kg(20, 12)), trend(kg(10, 8), kg(10, 8)), trend(kg(10, 8), kg(null, 8), kg(12.5, 8))]).toEqual(["", "+24 %", "−1 rep", "+11 %", "=", "+24 %"]);
  });

  it("régularité : dit franchement quand ça baisse", () => {
    const tone = (...weeks: number[]) => regularityTrend([...weeks, 0], 3).tone;
    expect(tone(3, 3, 3, 3, 0, 0, 0, 0)).toBe("warn");
    expect(tone(3, 3, 3, 3, 1, 1, 3, 1)).toBe("warn");
    expect(tone(1, 1, 1, 1, 3, 3, 3, 3)).toBe("good");
    expect(tone(2, 2, 2, 2, 2, 2, 2, 2)).toBe("flat");
  });

  it("position au classement : avance, retard, égalité", () => {
    const row = (name: string, km: number, is_me = false) => ({ display_name: name, username: null, active_days: 1, sessions: 1, minutes: 0, km, tonnage_kg: 0, is_me });
    expect(positionSentence([row("moi", 12.5, true), row("Luc", 10)], "km")).toBe("2,5 km d'avance sur Luc.");
    expect(positionSentence([row("Luc", 12), row("moi", 10, true)], "km")).toBe("2 km de retard sur Luc.");
    expect(positionSentence([row("Luc", 10), row("moi", 10, true)], "km")).toBe("À égalité avec Luc.");
    expect(positionSentence([row("moi", 10, true)], "km")).toBeNull();
  });

  it("propose d'abord les sports les plus pratiqués, « Autre » en dernier", () => {
    const order = frequentCardio([{ cardio_type: "padel" }, { cardio_type: "padel" }, { cardio_type: "autre" }, { cardio_type: "course" }]);
    expect([order[0], order[1], order.at(-1)]).toEqual(["padel", "course", "autre"]);
  });
});

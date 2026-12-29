import { describe, expect, it } from "vitest";
import { nextTimeAdvice } from "@/lib/workouts/advice";
import { compareExercise, compareWorkout, formatSets } from "@/lib/workouts/compare";
import { plateDiff } from "@/lib/workouts/loads";
import { normalizeExerciseName } from "@/lib/workouts/names";
import {
  completedExercises,
  isStale,
  measuredMinutes,
  newDraft,
  nextExercise,
  parseDraft,
  progressOf,
  restFromNote,
  type Draft,
} from "@/lib/workouts/session";
import { suggestToday, weekHeadline } from "@/lib/workouts/suggest";

const sets = (kg: number | null, ...reps: number[]) => reps.map((r) => ({ reps: r, weight_kg: kg }));

describe("verdicts : pas de faux recul", () => {
  it("une série de moins à charge et reps égales n'est pas un recul", () => {
    const c = compareExercise("Dips", sets(null, 12, 12), sets(null, 12, 12, 12));
    expect(c.verdict).toBe("stagne");
    expect(c.detail).toBe("Même niveau, 1 série de moins");
  });
  it("une rep de moins sur la meilleure série est une variation normale", () => {
    expect(compareExercise("Rowing", sets(32.7, 9, 9), sets(32.7, 10, 9)).verdict).toBe("stagne");
    expect(compareExercise("Rowing", sets(32.7, 7, 7), sets(32.7, 10, 9)).verdict).toBe("recul");
  });
  it("l'échauffement n'est jamais jugé", () => {
    const row = { name: "Échauffement barre à vide", sets: sets(8.7, 10) };
    expect(compareWorkout([row], new Map([[normalizeExerciseName(row.name), sets(8.7, 20, 20)]]))).toEqual([]);
  });
  it("tractions et tractions prise large sont le même exercice", () => {
    expect(normalizeExerciseName("Tractions Prise large")).toBe(normalizeExerciseName("Tractions"));
  });
  it("record seulement si on dépasse tout l'historique", () => {
    const best = { reps: 10, weight_kg: 32.7 };
    expect(compareExercise("R", sets(36.7, 8), sets(28.7, 10), { best }).record).toBe(true);
    expect(compareExercise("R", sets(32.7, 8), sets(28.7, 10), { best }).record).toBe(false);
  });
});

describe("conseil pour la prochaine fois", () => {
  const equipment = { bar_kg: 8.7, dumbbell_kg: 2, plates: [{ kg: 10, count: 4 }, { kg: 5, count: 4 }, { kg: 2, count: 12 }, { kg: 1, count: 4 }] };
  it("ne propose que des charges faisables avec les disques", () => {
    const s = sets(28.7, 12, 12, 12);
    const advice = nextTimeAdvice(compareExercise("Rowing barre", s, s), { sets: s, loadType: "barre", equipment });
    expect(advice).toMatch(/^Passe à 30,7 kg/);
  });
  it("complète d'abord les reps", () => {
    const s = sets(28.7, 10, 8, 8);
    expect(nextTimeAdvice(compareExercise("Rowing barre", s, s), { sets: s, loadType: "barre", equipment })).toBe("Vise 10 reps sur toutes les séries à 28,7 kg");
  });
});

describe("affichage", () => {
  it("séries en une ligne", () => {
    expect(formatSets(sets(16, 12, 12, 12))).toBe("3 × 12 à 16 kg");
    expect(formatSets(sets(null, 45, 45), "temps")).toBe("2 × 45 s");
    expect(formatSets(sets(null, 10, 8))).toBe("10, 8 reps");
  });
  it("disques à ajouter ou enlever", () => {
    expect(plateDiff([5, 2], [5, 2, 2])).toEqual({ add: [2], remove: [] });
    expect(plateDiff([10, 5], [10, 2])).toEqual({ add: [2], remove: [5] });
  });
});

describe("séance en cours", () => {
  const draft = (): Draft =>
    newDraft(
      {},
      {
        title: "Dos",
        exercises: [
          { name: "Rowing barre", sets: sets(28.7, 10, 10), notes: "repos 2 min" },
          { name: "Gainage", sets: sets(null, 45) },
        ],
      },
    );

  it("lit le repos dans la consigne", () => {
    expect(restFromNote("lent, repos 1 min 30")).toBe(90);
    expect(restFromNote("repos 75 s")).toBe(75);
    expect(restFromNote("coudes serrés")).toBeUndefined();
    expect(draft().exercises[0].rest).toBe(120);
  });
  it("devine le chrono pour le gainage", () => {
    expect(draft().exercises[1].loadType).toBe("temps");
  });
  it("n'enregistre que les séries cochées", () => {
    const d = draft();
    d.exercises[0].sets[0].done = true;
    expect(completedExercises(d)).toEqual([{ name: "Rowing barre", load_type: "barre", sets: [{ reps: 10, weight_kg: 28.7 }] }]);
    expect(progressOf(d)).toEqual({ done: 1, total: 3 });
  });
  it("passe à l'exercice suivant, saute ceux qu'on a passés, revient au début", () => {
    const d = draft();
    d.exercises[1].skipped = true;
    expect(nextExercise(d, 1)).toBe(0);
    d.exercises[0].sets.forEach((s) => (s.done = true));
    expect(nextExercise(d, 1)).toBe(-1);
  });
  it("la durée s'arrête à la dernière série, même si le téléphone reste ouvert", () => {
    const d = draft();
    d.startedAt = Date.parse("2026-12-18T18:00:00Z");
    d.exercises[0].sets[0] = { ...d.exercises[0].sets[0], done: true, doneAt: d.startedAt + 5 * 60_000 };
    d.exercises[1].sets[0] = { ...d.exercises[1].sets[0], done: true, doneAt: d.startedAt + 52 * 60_000 };
    expect(measuredMinutes(d)).toBe(52);
  });
  it("relit un brouillon, oublie un vieux jamais commencé ou un illisible", () => {
    const d = draft();
    expect(parseDraft(JSON.stringify(d))).toMatchObject({ id: d.id, title: "Dos" });
    expect(parseDraft(JSON.stringify(d), Date.now() + 5 * 86_400_000)).toBeNull();
    expect(parseDraft("{")).toBeNull();
  });
  it("ne perd jamais des séries faites, même plusieurs jours après", () => {
    const d = draft();
    d.exercises[0].sets[0] = { ...d.exercises[0].sets[0], done: true, doneAt: d.startedAt };
    const later = d.startedAt + 5 * 86_400_000;
    expect(parseDraft(JSON.stringify(d), later)).toMatchObject({ id: d.id });
    expect([isStale(d, d.startedAt + 11 * 3_600_000), isStale(d, later)]).toEqual([false, true]);
  });

  it("un brouillon de la version précédente, avec consignes, est conservé", () => {
    const now = Date.now();
    const old = { id: "a", title: "Dos et Triceps", startedAt: now - 5 * 3_600_000, current: 1, planId: "p", planNotes: "Environ 40 min", resting: null,
      exercises: [{ key: "1", name: "Rowing barre", loadType: "barre", sets: [{ kg: "28,7", reps: "10", done: true, doneAt: now - 1000 }] }, { key: "2", name: "Tractions", loadType: "pdc", hint: "x", sets: [{ kg: "", reps: "6", done: false }] }] };
    expect(parseDraft(JSON.stringify(old), now)).toMatchObject({ id: "a", title: old.title, planId: "p", current: 1, startedAt: old.startedAt, exercises: old.exercises });
  });
});

describe("suggestion du jour", () => {
  const now = new Date("2026-12-17T10:00:00Z");
  const w = (day: string, category: "muscu" | "cardio", title: string) => ({
    id: `${title}-${day}`,
    category,
    title,
    cardio_type: category === "cardio" ? ("course" as const) : null,
    performed_at: `2026-12-${day}T18:00:00Z`,
  });
  it("cardio le lendemain d'une muscu", () => {
    expect(suggestToday([w("16", "muscu", "Dos"), w("13", "cardio", "Footing")], now)).toMatchObject({ kind: "cardio", type: "course" });
  });
  it("repos après 3 jours d'affilée ou si c'est déjà fait", () => {
    expect(suggestToday([w("16", "muscu", "Dos"), w("15", "cardio", "F"), w("14", "muscu", "Pecs")], now).kind).toBe("repos");
    expect(suggestToday([w("17", "muscu", "Dos")], now).kind).toBe("repos");
  });
  it("la séance de muscu qui attend depuis le plus longtemps", () => {
    const list = [w("15", "cardio", "F"), w("13", "muscu", "Dos"), w("10", "muscu", "Pecs"), w("06", "muscu", "Dos"), w("03", "muscu", "Pecs")];
    expect(suggestToday(list, now)).toMatchObject({ kind: "muscu", title: "Pecs" });
  });
  it("titre de la semaine", () => {
    expect(weekHeadline(1, 4)).toBe("Encore 3 séances cette semaine");
    expect(weekHeadline(3, 4)).toBe("Plus qu'une séance");
    expect(weekHeadline(5, 4)).toBe("Semaine validée, 1 en bonus");
  });
});

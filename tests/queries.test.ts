// Lecture des données : mise en forme de ce que renvoie Supabase.
import { describe, expect, it, vi } from "vitest";
import { activityDays, globalFeed, leaderboard, nameOf, publicProfiles } from "@/lib/community/queries";
import { unseenKudos } from "@/lib/community/wall-seen";
import { getPlan, planInputSchema, planRow, upcomingPlans } from "@/lib/workouts/plans";
import { getWorkout, lastSetsByExercise, listWorkouts, recentMuscu, workoutReport } from "@/lib/workouts/queries";
import type { WorkoutDetail } from "@/lib/workouts/types";
import { fakeSupabase, type Query } from "./helpers/supabase";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) }) }));

const client = (reply?: (q: Query) => { data?: unknown; error?: unknown }) => {
  const db = fakeSupabase(reply);
  return { db, supabase: db as never };
};

describe("séances", () => {
  it("remet exercices et séries dans l'ordre, charges en nombres", async () => {
    const { db, supabase } = client(() => ({
      data: {
        id: "w",
        distance_km: "8.200",
        workout_exercises: [
          { name: "Pompes", position: 1, load_type: null, exercise_sets: [{ reps: 15, weight_kg: null, position: 0 }] },
          {
            name: "Rowing barre",
            position: 0,
            load_type: "barre",
            exercise_sets: [
              { reps: 8, weight_kg: "32.70", rpe: 8, position: 1 },
              { reps: 10, weight_kg: "28.70", rpe: null, position: 0 },
            ],
          },
        ],
      },
    }));
    db.rpc.mockResolvedValue({ data: [{ notes: "forme moyenne", avg_hr: 120, exercise_notes: { "0": "dos plat" } }], error: null });
    expect(await getWorkout(supabase, "w")).toEqual({
      id: "w",
      distance_km: 8.2,
      notes: "forme moyenne",
      avg_hr: 120,
      exercises: [
        { name: "Rowing barre", load_type: "barre", notes: "dos plat", sets: [{ reps: 10, weight_kg: 28.7 }, { reps: 8, weight_kg: 32.7, rpe: 8 }] },
        { name: "Pompes", load_type: null, sets: [{ reps: 15, weight_kg: null }] },
      ],
    });
    expect(await getWorkout(client().supabase, "absente")).toBeNull();
  });

  it("laisse vides les champs privés de la séance d'un autre", async () => {
    const { supabase } = client(() => ({ data: { id: "w", distance_km: null, workout_exercises: [] } }));
    expect(await getWorkout(supabase, "w")).toMatchObject({ notes: "", avg_hr: null });
  });

  it("s'arrête si les notes ne peuvent pas être lues, pour ne pas les effacer en corrigeant", async () => {
    const { db, supabase } = client(() => ({ data: { id: "w", distance_km: null, workout_exercises: [] } }));
    db.rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "timeout" } });
    await expect(getWorkout(supabase, "w")).rejects.toThrow(/private_fields 57014/);
  });

  it("avant la migration, lit les colonnes mais seulement pour ses propres séances", async () => {
    const old = (me: string) => {
      const db = fakeSupabase(() => ({ data: { id: "w", user_id: "u", distance_km: null, notes: "perso", avg_hr: 150, workout_exercises: [] } }));
      db.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "absente" } });
      return Object.assign(db, { auth: { getClaims: async () => ({ data: { claims: { sub: me } } }) } }) as never;
    };
    expect(await getWorkout(old("u"), "w")).toMatchObject({ notes: "perso", avg_hr: 150 });
    expect(await getWorkout(old("autre"), "w")).toMatchObject({ notes: "", avg_hr: null });
  });

  it("ne liste que les séances de la personne demandée", async () => {
    const { db, supabase } = client();
    await listWorkouts(supabase, { userId: "u", category: "cardio", since: new Date("2026-12-01T00:00:00Z") });
    expect(db.queries[0].filters).toEqual({ user_id: "u", category: "cardio", "performed_at gte": "2026-12-01T00:00:00.000Z" });
  });

  it("s'arrête si la base ne répond pas, au lieu d'afficher une app vide", async () => {
    const down = () => {
      const { db, supabase } = client(() => ({ error: { code: "503", message: "down" } }));
      db.rpc.mockResolvedValue({ data: null, error: { code: "503", message: "down" } });
      return supabase;
    };
    const reads = [
      listWorkouts(down(), { userId: "u" }),
      recentMuscu(down(), { userId: "u" }),
      getPlan(down(), "p"),
      upcomingPlans(down(), { userId: "u" }),
      leaderboard(down(), new Date(0)),
      publicProfiles(down()),
      globalFeed(down(), { userId: "u", people: [] }),
    ];
    expect((await Promise.allSettled(reads)).map((r) => r.status)).toEqual(reads.map(() => "rejected"));
  });

  it("retient la dernière fois de chaque exercice, malgré une séance vide", () => {
    const last = lastSetsByExercise([
      { exercises: [{ name: "Tractions prise large", sets: [] }] },
      { exercises: [{ name: "Tractions", sets: [{ reps: 8, weight_kg: null }] }] },
      { exercises: [{ name: "Tractions", sets: [{ reps: 5, weight_kg: null }] }] },
    ]);
    expect([...last]).toEqual([["tractions", [{ reps: 8, weight_kg: null }]]]);
  });

  it("compare une séance aux précédentes du même auteur, pas un cardio", async () => {
    const { db, supabase } = client(() => ({
      data: [{ id: "p", workout_exercises: [{ name: "Pompes", position: 0, load_type: "pdc", exercise_sets: [{ reps: 10, weight_kg: null, position: 0 }] }] }],
    }));
    const w = { category: "muscu", user_id: "u", performed_at: "2026-12-28T10:00:00Z", exercises: [{ name: "Pompes", sets: [{ reps: 13, weight_kg: null }] }] };
    expect(await workoutReport(supabase, w as unknown as WorkoutDetail)).toMatchObject([{ name: "Pompes", verdict: "progres", record: true }]);
    expect(db.queries[0].filters).toMatchObject({ user_id: "u", "performed_at lt": w.performed_at });
    expect(await workoutReport(supabase, { ...w, category: "cardio" } as unknown as WorkoutDetail)).toEqual([]);
  });
});

describe("séances prévues", () => {
  it("cherche jusqu'à 3 jours de retard, les siennes et pas encore faites", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00Z") });
    const { db, supabase } = client(() => ({ data: [{ id: "p", distance_km: "5.000", exercises: null }] }));
    expect(await upcomingPlans(supabase, { userId: "u" })).toEqual([{ id: "p", distance_km: 5, exercises: [] }]);
    expect(db.queries[0].filters).toEqual({ user_id: "u", "done_workout_id is": null, "planned_for gte": "2026-12-25" });
    vi.useRealTimers();
    expect(await getPlan(client().supabase, "absente")).toBeNull();
  });

  it("exige un type pour le cardio et un exercice pour la muscu", () => {
    const base = { planned_for: "2026-12-30" };
    expect(planInputSchema.safeParse({ ...base, category: "cardio" }).success).toBe(false);
    expect(planInputSchema.safeParse({ ...base, category: "muscu" }).success).toBe(false);
    const run = planInputSchema.parse({ ...base, category: "cardio", cardio_type: "course", distance_km: 8 });
    expect(planRow(run)).toMatchObject({ cardio_type: "course", distance_km: 8, title: "", exercises: [] });
  });
});

describe("communauté", () => {
  const people = [
    { user_id: "a", display_name: "Alex", username: "alex13" },
    { user_id: "b", display_name: "Luc", username: null },
  ];

  it("affiche le pseudo, sinon le prénom, sinon Anonyme", () => {
    expect(["a", "b", "c"].map((id) => nameOf(people, id))).toEqual(["alex13", "Luc", "Anonyme"]);
  });

  it("range les bravos dans l'ordre d'arrivée et sait si j'en ai donné un", async () => {
    const kudos = [
      { user_id: "a", created_at: "2026-12-28T10:00:00Z" },
      { user_id: "c", created_at: "2026-12-28T09:00:00Z" },
    ];
    const { db, supabase } = client(() => ({ data: [{ id: "w", user_id: "b", distance_km: "5.5", kudos }] }));
    expect(await globalFeed(supabase, { userId: "a", people })).toEqual([
      { id: "w", user_id: "b", distance_km: 5.5, author: "Luc", kudos: 2, kudoed: true, kudos_from: ["c", "a"] },
    ]);
    expect(db.queries[0].filters).toMatchObject({ "user_id neq": "a" }); // les miennes sont exclues par défaut
    await globalFeed(supabase, { userId: "a", people, of: "b" });
    expect(db.queries[1].filters).toMatchObject({ user_id: "b" });
  });

  it("convertit les mesures du classement en nombres", async () => {
    const { db, supabase } = client();
    db.rpc.mockResolvedValue({ data: [{ user_id: "a", active_days: "2", sessions: "3", minutes: "90", km: "8.4", tonnage_kg: "348" }], error: null });
    expect(await leaderboard(supabase, new Date(0))).toEqual([{ user_id: "a", active_days: 2, sessions: 3, minutes: 90, km: 8.4, tonnage_kg: 348 }]);
  });

  it("lit tous les jours actifs au-delà de 1000 lignes", async () => {
    const rows = Array.from({ length: 2300 }, (_, i) => ({ user_id: "a", day: String(i), muscu: true, cardio: false }));
    const range = vi.fn(async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }));
    const chain = { order: () => chain, range };
    const days = await activityDays({ rpc: () => chain } as never, new Date(0));
    expect(days).toEqual(rows);
    expect(range).toHaveBeenCalledTimes(3);
  });

  it("compte les bravos reçus des autres depuis la dernière visite, ou sur 7 jours", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-28T12:00:00Z") });
    const { db, supabase } = client();
    await unseenKudos(supabase, "abcdefgh-1");
    jar.set("mur-vu-abcdefgh", "2026-12-28T08:00:00.000Z");
    await unseenKudos(supabase, "abcdefgh-1");
    vi.useRealTimers();
    expect(db.queries.map((q) => q.filters)).toEqual(
      ["2026-12-21T12:00:00.000Z", "2026-12-28T08:00:00.000Z"].map((since) => ({
        "workouts.user_id": "abcdefgh-1",
        "user_id neq": "abcdefgh-1",
        "created_at gt": since,
      })),
    );
  });
});

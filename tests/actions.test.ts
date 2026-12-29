// Actions déclenchées par les formulaires : validation, session, et ce qui part vers la base.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toggleKudos } from "@/app/(app)/classement/actions";
import { markWallSeen } from "@/app/(app)/classement/mur/actions";
import { saveEquipment, savePassword, saveProfile } from "@/app/(app)/profil/actions";
import { deletePlan, deleteWorkout, postponePlan, saveWorkout, updateWorkout } from "@/app/(app)/seance/actions";
import type { WorkoutInput } from "@/lib/workouts/schema";
import { fakeSupabase, type Query } from "./helpers/supabase";

const ME = "11111111-1111-1111-1111-111111111111";
const ID = "99999999-9999-4999-8999-999999999999";

const state = vi.hoisted(() => ({ supabase: undefined as unknown, userId: null as string | null }));
const cookieSet = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => state.supabase, getUserId: async () => state.userId }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: cookieSet }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

function setup(reply?: (q: Query) => { data?: unknown; error?: unknown }, userId: string | null = ME) {
  const updateUser = vi.fn(async (): Promise<{ error: unknown }> => ({ error: null }));
  const auth = { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }), updateUser };
  const supabase = Object.assign(fakeSupabase(reply), { auth });
  state.supabase = supabase;
  state.userId = userId;
  return supabase;
}

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => f.set(k, v));
  return f;
};

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  cookieSet.mockClear();
});

describe("profil", () => {
  const valid = { display_name: " Alex ", username: "Alex_13", height_cm: "170", weight_kg: "58,5", weekly_goal: "4" };
  const save = (fields: Record<string, string>) => saveProfile({ status: "idle" }, form(fields));

  it("nettoie les valeurs et n'écrit que son propre profil", async () => {
    const { queries } = setup();
    expect(await save({ ...valid, id: ID, equipment: "x" })).toEqual({ status: "saved" });
    expect(queries).toEqual([
      {
        table: "profiles",
        action: "update",
        filters: { id: ME },
        values: { display_name: "Alex", username: "alex_13", height_cm: 170, weight_kg: 58.5, weekly_goal: 4 },
      },
    ]);
  });

  it("accepte pseudo, taille et poids vides", async () => {
    const { queries } = setup();
    await save({ ...valid, username: "", height_cm: "", weight_kg: "" });
    expect(queries[0].values).toMatchObject({ username: null, height_cm: null, weight_kg: null });
  });

  it("refuse les valeurs hors limites sans toucher à la base", async () => {
    const { queries } = setup();
    for (const bad of [{ display_name: " " }, { username: "a b" }, { height_cm: "17" }, { weight_kg: "abc" }, { weekly_goal: "0" }]) {
      expect((await save({ ...valid, ...bad })).status, JSON.stringify(bad)).toBe("error");
    }
    expect(queries).toEqual([]);
  });

  it("explique un pseudo déjà pris et une session expirée", async () => {
    setup(() => ({ error: { code: "23505" } }));
    expect(await save(valid)).toEqual({ status: "error", message: "Ce pseudo est déjà pris." });
    setup(undefined, null);
    expect((await save(valid)).message).toMatch(/Session expirée/);
  });
});

describe("matériel", () => {
  it("retire les disques à zéro et range du plus lourd au plus léger", async () => {
    const { queries } = setup();
    await saveEquipment({ bar_kg: 8.7, dumbbell_kg: 2, plates: [{ kg: 1, count: 4 }, { kg: 5, count: 0 }, { kg: 10, count: 4 }] });
    expect(queries[0]).toMatchObject({
      filters: { id: ME },
      values: { equipment: { bar_kg: 8.7, dumbbell_kg: 2, plates: [{ kg: 10, count: 4 }, { kg: 1, count: 4 }] } },
    });
  });

  it("efface le matériel sans aucun disque, refuse une valeur aberrante", async () => {
    const { queries } = setup();
    await saveEquipment({ bar_kg: null, dumbbell_kg: null, plates: [] });
    expect(queries[0].values).toEqual({ equipment: null });
    expect((await saveEquipment({ bar_kg: -1, dumbbell_kg: 2, plates: [] })).status).toBe("error");
    expect(queries).toHaveLength(1);
  });
});

describe("changer de mot de passe", () => {
  const save = (password: string, confirm = password) => savePassword({ status: "idle" }, form({ password, confirm }));

  it("exige 8 à 72 caractères et deux saisies identiques", async () => {
    const { auth } = setup();
    expect((await save("court")).status).toBe("error");
    expect((await save("x".repeat(73))).status).toBe("error");
    expect((await save("motdepasse", "motdepasse2")).message).toMatch(/ne correspondent pas/);
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(await save("motdepasse")).toEqual({ status: "saved" });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "motdepasse" });
  });

  it("explique un refus de Supabase", async () => {
    setup().auth.updateUser.mockResolvedValue({ error: { code: "same_password" } });
    expect((await save("motdepasse")).message).toMatch(/déjà ton mot de passe/);
  });
});

describe("séances", () => {
  const muscu: WorkoutInput = { category: "muscu", title: "Dos", exercises: [{ name: "Tractions", sets: [{ reps: 8, weight_kg: null }] }] };

  it("enregistre comme saisie manuelle et marque la séance prévue comme faite", async () => {
    const db = setup();
    db.rpc.mockResolvedValue({ data: ID, error: null });
    expect(await saveWorkout({ ...muscu, source: "strava" }, ID)).toEqual({ id: ID });
    expect(db.rpc).toHaveBeenCalledWith("save_workout", { payload: { ...muscu, source: "manuel" } });
    expect(db.queries).toEqual([{ table: "planned_workouts", action: "update", filters: { id: ID }, values: { done_workout_id: ID } }]);
  });

  it("refuse une séance invalide en disant où est l'erreur", async () => {
    const db = setup();
    const bad = { ...muscu, exercises: [{ name: "Tractions", sets: [{ reps: -1 }] }] } as WorkoutInput;
    expect(await saveWorkout(bad)).toEqual({ error: expect.stringContaining("exercises.0.sets.0.reps") });
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("garde la saisie si la base refuse", async () => {
    setup().rpc.mockResolvedValue({ data: null, error: { code: "23514" } });
    expect(await saveWorkout(muscu)).toEqual({ error: expect.stringContaining("Ta saisie est gardée") });
  });

  it("corrige une séance en gardant sa source et son identifiant", async () => {
    const db = setup((q) => (q.action === "select" ? { data: { source: "strava", external_id: "42" } } : {}));
    expect(await updateWorkout(ID, muscu)).toEqual({ id: ID });
    expect(db.queries[0].filters).toEqual({ id: ID, user_id: ME });
    expect(db.rpc).toHaveBeenCalledWith("save_workout", { payload: { ...muscu, source: "strava", external_id: "42" } });
  });

  it("pose un identifiant sur une ancienne séance avant de la corriger", async () => {
    const db = setup((q) => (q.action === "select" ? { data: { source: "claude", external_id: null } } : {}));
    await updateWorkout(ID, muscu);
    expect(db.queries[1]).toEqual({ table: "workouts", action: "update", filters: { id: ID, user_id: ME }, values: { external_id: ID } });
    expect(db.rpc).toHaveBeenCalledWith("save_workout", { payload: { ...muscu, source: "claude", external_id: ID } });
  });

  it("ne corrige ni la séance d'un autre, ni sans session", async () => {
    const db = setup();
    expect(await updateWorkout(ID, muscu)).toEqual({ error: "Séance introuvable." });
    expect(await updateWorkout("pas-un-id", muscu)).toEqual({ error: "Séance introuvable." });
    expect(db.rpc).not.toHaveBeenCalled();
    setup(undefined, null);
    expect(await updateWorkout(ID, muscu)).toEqual({ error: expect.stringContaining("Session expirée") });
  });

  it("supprime ou reporte une seule séance, jamais sans identifiant valide", async () => {
    const db = setup();
    await expect(deleteWorkout(form({ id: ID }))).rejects.toThrow("REDIRECT /historique");
    await deletePlan(form({ id: ID }));
    vi.useFakeTimers({ now: new Date("2026-12-31T23:30:00Z") }); // déjà le 1er janvier à Paris
    await postponePlan(form({ id: ID }));
    vi.useRealTimers();
    expect(db.queries.map((q) => [q.table, q.action, q.filters])).toEqual([
      ["workouts", "delete", { id: ID }],
      ["planned_workouts", "delete", { id: ID }],
      ["planned_workouts", "update", { id: ID }],
    ]);
    expect(db.queries[2].values).toEqual({ planned_for: "2027-01-02" });
    for (const action of [deleteWorkout, deletePlan, postponePlan]) await expect(action(form({}))).rejects.toThrow();
    expect(db.queries).toHaveLength(3);
  });
});

describe("mur et bravos", () => {
  it("donne un bravo, et ne retire que le sien", async () => {
    const db = setup();
    await toggleKudos(form({ id: ID, on: "1" }));
    await toggleKudos(form({ id: ID, on: "0" }));
    expect(db.queries).toEqual([
      { table: "kudos", action: "insert", filters: {}, values: { workout_id: ID } },
      { table: "kudos", action: "delete", filters: { workout_id: ID, user_id: ME }, values: undefined },
    ]);
  });

  it("ne fait rien sans session", async () => {
    const db = setup(undefined, null);
    await toggleKudos(form({ id: ID, on: "1" }));
    await markWallSeen("2026-12-28T10:00:00.000Z");
    expect(db.queries).toEqual([]);
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("retient la visite du mur, refuse une date invalide", async () => {
    setup();
    await markWallSeen("2026-12-28T10:00:00.000Z");
    expect(cookieSet).toHaveBeenCalledWith("mur-vu-11111111", "2026-12-28T10:00:00.000Z", expect.objectContaining({ httpOnly: true, sameSite: "lax" }));
    await expect(markWallSeen("hier")).rejects.toThrow();
  });
});

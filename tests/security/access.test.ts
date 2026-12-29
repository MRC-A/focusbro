// Règles d'accès aux données : qui peut lire, modifier ou supprimer quoi.
import { beforeAll, describe, expect, it } from "vitest";
import { createDb, type Role } from "../helpers/db";

const ALEX = "11111111-1111-1111-1111-111111111111";
const SARAH = "22222222-2222-2222-2222-222222222222";
const TOM = "33333333-3333-3333-3333-333333333333";
const visitor: Role = { role: "anon" };
const user = (id: string): Role => ({ role: "authenticated", id });

let db: Awaited<ReturnType<typeof createDb>>;
let workout: string;
let exercise: string;

/** Colonne qui désigne le propriétaire d'une ligne, pour chaque table de l'app. */
const OWNER: Record<string, string> = {
  profiles: "id",
  workouts: "user_id",
  workout_exercises: "user_id",
  exercise_sets: "user_id",
  planned_workouts: "user_id",
  kudos: "user_id",
  invites: "inviter",
  friendships: "user_a",
};
const TABLES = Object.keys(OWNER);

/** Un refus de droits vaut « rien » ; toute autre erreur doit faire échouer le test. */
const denied = (e: Error) => {
  if (!/permission denied/.test(e.message)) throw e;
  return [];
};

const rowsOf = (table: string, id: string) => db.admin(`select * from public.${table} where ${OWNER[table]} = $1 order by 1, 2`, [id]);

beforeAll(async () => {
  db = await createDb();
  await db.admin(
    `insert into auth.users (id, email) values ($1, 'alex@example.com'), ($2, 'sarah@example.com'), ($3, 'tom@example.com')`,
    [ALEX, SARAH, TOM],
  );
  const alex = user(ALEX);
  await db.as(alex, `update public.profiles set username = 'alex', height_cm = 170, weight_kg = 60 where id = $1`, [ALEX]);
  const muscu = { category: "muscu", title: "Dos", exercises: [{ name: "Tractions", sets: [{ reps: 8 }, { reps: 6 }] }] };
  [{ id: workout }] = await db.as<{ id: string }>(alex, `select public.save_workout($1) as id`, [JSON.stringify(muscu)]);
  [{ id: exercise }] = await db.admin<{ id: string }>(`select id from public.workout_exercises where workout_id = $1`, [workout]);
  await db.as(alex, `insert into public.planned_workouts (category, planned_for) values ('muscu', '2026-12-30')`);
  await db.as(alex, `insert into public.invites default values`);
  await db.as(alex, `insert into public.kudos (workout_id) values ($1)`, [workout]);
  await db.admin(`insert into public.friendships (user_a, user_b, requested_by, status) values ($1, $2, $1, 'acceptee')`, [ALEX, SARAH]);
});

describe("toutes les tables", () => {
  it("sont protégées, et connues de ces tests", async () => {
    const tables = await db.admin<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`,
    );
    // Une nouvelle table doit être ajoutée à OWNER pour passer dans tous les contrôles ci-dessous.
    expect(tables.map((t) => t.relname).sort()).toEqual([...TABLES].sort());
    expect(tables.filter((t) => !t.relrowsecurity)).toEqual([]);
  });

  it("n'ont ni vue ni vue matérialisée qui contournerait les règles", async () => {
    expect(await db.admin(`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')`)).toEqual([]);
  });

  it("les fonctions à droits élevés fixent leur search_path", async () => {
    const open = await db.admin(
      `select proname from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
       and not coalesce(proconfig, '{}') @> array['search_path=""']`,
    );
    expect(open).toEqual([]);
  });
});

describe("visiteur sans compte", () => {
  it.each(TABLES)("ne lit rien dans %s", async (table) => {
    expect(await rowsOf(table, ALEX)).not.toEqual([]); // il y a bien quelque chose à protéger
    // Refusé par les droits ou vide par les règles : dans les deux cas, rien ne sort.
    for (const cols of ["*", OWNER[table]]) {
      expect(await db.as(visitor, `select ${cols} from public.${table}`).catch(denied)).toEqual([]);
    }
  });

  it.each(TABLES)("ne modifie ni ne supprime rien dans %s", async (table) => {
    const before = await rowsOf(table, ALEX);
    await db.as(visitor, `update public.${table} set ${OWNER[table]} = '${SARAH}'`).catch(denied);
    await db.as(visitor, `delete from public.${table}`).catch(denied);
    expect(await rowsOf(table, ALEX)).toEqual(before);
  });

  it.each([
    "public.public_profiles()",
    "public.leaderboard('2000-01-01')",
    "public.activity_days('2000-01-01')",
    "public.weekly_board('2026-12-28')",
    "public.friends_list()",
  ])("n'obtient rien de %s", async (call) => {
    expect(await db.as(visitor, `select * from ${call}`).catch(() => [])).toEqual([]);
  });

  it("n'enregistre pas de séance et n'en voit aucune", async () => {
    await expect(db.as(visitor, `select public.save_workout('{"category":"muscu"}')`)).rejects.toThrow(/not authenticated/);
    const [{ ok }] = await db.as<{ ok: boolean }>(visitor, `select public.can_see_workout($1) as ok`, [workout]);
    expect(ok).toBe(false);
  });
});

describe("autre inscrit", () => {
  const sarah = user(SARAH);

  it.each(TABLES.filter((t) => t !== "friendships"))("ne modifie ni ne supprime les lignes d'Alex dans %s", async (table) => {
    const before = await rowsOf(table, ALEX);
    await db.as(sarah, `update public.${table} set ${OWNER[table]} = '${SARAH}' where ${OWNER[table]} = '${ALEX}'`).catch(denied);
    await db.as(sarah, `delete from public.${table} where ${OWNER[table]} = $1`, [ALEX]);
    expect(await rowsOf(table, ALEX)).toEqual(before);
  });

  it.each(["profiles", "planned_workouts", "invites"])("ne lit pas les lignes d'Alex dans %s", async (table) => {
    expect(await db.as(sarah, `select * from public.${table} where ${OWNER[table]} = $1`, [ALEX])).toEqual([]);
  });

  it("n'écrit rien au nom d'Alex", async () => {
    const attempts: [string, unknown[]][] = [
      [`insert into public.workouts (user_id, category) values ($1, 'muscu')`, [ALEX]],
      [`insert into public.planned_workouts (user_id, category, planned_for) values ($1, 'muscu', '2026-12-30')`, [ALEX]],
      [`insert into public.kudos (user_id, workout_id) values ($1, $2)`, [ALEX, workout]],
      [`insert into public.invites (inviter) values ($1)`, [ALEX]],
      [`insert into public.friendships (user_a, user_b, requested_by) values ($1, $2, $1)`, [ALEX, TOM]],
    ];
    for (const [sql, params] of attempts) await expect(db.as(sarah, sql, params), sql).rejects.toThrow(/row-level security/);
  });

  it("n'ajoute ni exercice ni série dans une séance d'Alex", async () => {
    await expect(
      db.as(sarah, `insert into public.workout_exercises (workout_id, position, name) values ($1, 9, 'Intrus')`, [workout]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.as(sarah, `insert into public.exercise_sets (exercise_id, position, reps) values ($1, 9, 1)`, [exercise]),
    ).rejects.toThrow(/row-level security/);
  });

  it("ne cède pas une de ses séances à Alex", async () => {
    const [{ id }] = await db.as<{ id: string }>(sarah, `select public.save_workout('{"category":"muscu"}') as id`);
    await expect(db.as(sarah, `update public.workouts set user_id = $1 where id = $2`, [ALEX, id])).rejects.toThrow(/row-level security/);
  });

  it("save_workout ignore un user_id glissé dans la séance", async () => {
    const payload = JSON.stringify({ category: "muscu", user_id: ALEX });
    const [{ id }] = await db.as<{ id: string }>(sarah, `select public.save_workout($1) as id`, [payload]);
    expect(await db.admin(`select user_id from public.workouts where id = $1`, [id])).toEqual([{ user_id: SARAH }]);
  });

  it("save_workout n'écrase pas la séance d'Alex qui porte le même identifiant externe", async () => {
    const run = (km: number) => JSON.stringify({ category: "cardio", cardio_type: "course", source: "strava", external_id: "7", distance_km: km });
    const [{ id }] = await db.as<{ id: string }>(user(ALEX), `select public.save_workout($1) as id`, [run(10)]);
    const [hers] = await db.as<{ id: string }>(sarah, `select public.save_workout($1) as id`, [run(1)]);
    expect(hers.id).not.toBe(id);
    expect(await db.admin(`select distance_km::float as km from public.workouts where id = $1`, [id])).toEqual([{ km: 10 }]);
  });

  it("ne voit des autres que prénom et pseudo, jamais taille ni poids", async () => {
    const people = await db.as(sarah, `select * from public.public_profiles()`);
    expect(people).toHaveLength(3);
    for (const p of people) expect(Object.keys(p).sort()).toEqual(["display_name", "user_id", "username"]);
  });
});

describe("notes et fréquence cardiaque", () => {
  const PRIVATE = [
    ["workouts", "notes"],
    ["workouts", "avg_hr"],
    ["workout_exercises", "notes"],
  ];
  const run = {
    category: "cardio",
    cardio_type: "course",
    external_id: "prive",
    avg_hr: 162,
    notes: "mal au genou",
    exercises: [{ name: "Gammes", notes: "doucement", sets: [] }],
  };
  const save = async (over = {}) =>
    (await db.as<{ id: string }>(user(ALEX), `select public.save_workout($1) as id`, [JSON.stringify({ ...run, ...over })]))[0].id;
  const read = (who: Role, id: string) => db.as(who, `select * from public.private_fields($1)`, [id]).catch(denied);

  it("sont lues par leur auteur seulement", async () => {
    const id = await save();
    expect(await read(user(ALEX), id)).toEqual([{ notes: "mal au genou", avg_hr: 162, exercise_notes: { "0": "doucement" } }]);
    expect(await read(user(SARAH), id)).toEqual([]);
    expect(await read(visitor, id)).toEqual([]);
  });

  it.each(PRIVATE)("%s.%s ne se lit ni ne se devine directement", async (table, column) => {
    for (const who of [visitor, user(SARAH)]) {
      for (const sql of [
        `select ${column} from public.${table}`,
        `select id from public.${table} where ${column} is not null`,
        `select id from public.${table} order by ${column}`,
      ]) {
        await expect(db.as(who, sql), sql).rejects.toThrow(/permission denied/);
      }
    }
  });

  it("le reste de la séance reste visible par les inscrits", async () => {
    const seen = await db.as(user(SARAH), `select title, duration_min, distance_km, rpe from public.workouts where user_id = $1`, [ALEX]);
    expect(seen.length).toBeGreaterThan(0);
  });

  it("se corrigent en renvoyant la même séance, sans doublon", async () => {
    const id = await save();
    expect(await save({ notes: "ça va mieux", avg_hr: null, exercises: [] })).toBe(id);
    expect(await read(user(ALEX), id)).toEqual([{ notes: "ça va mieux", avg_hr: null, exercise_notes: {} }]);
  });
});

describe("noms", () => {
  it("un nouveau compte ne montre pas son email", async () => {
    await db.admin(`insert into auth.users (id, email) values ('44444444-4444-4444-4444-444444444444', 'prenom.nom@example.com')`);
    const people = await db.as(user(SARAH), `select * from public.public_profiles()`);
    expect(JSON.stringify(people)).not.toMatch(/prenom|nom@/);
    await db.admin(`delete from auth.users where email = 'prenom.nom@example.com'`);
  });

  it("40 caractères au plus, y compris à l'inscription", async () => {
    const long = "x".repeat(5000);
    await expect(db.as(user(SARAH), `update public.profiles set display_name = $1 where id = $2`, [long, SARAH])).rejects.toThrow(/display_name_length/);
    const id = "55555555-5555-5555-5555-555555555555";
    await db.admin(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'l@example.com', $2)`, [id, JSON.stringify({ full_name: long })]);
    expect(await db.admin(`select char_length(display_name) as n from public.profiles where id = $1`, [id])).toEqual([{ n: 40 }]);
    await db.admin(`delete from auth.users where id = $1`, [id]);
  });
});

describe("bravos", () => {
  it("portent toujours la date du serveur", async () => {
    await expect(
      db.as(user(TOM), `insert into public.kudos (workout_id, created_at) values ($1, '2099-01-01')`, [workout]),
    ).rejects.toThrow(/permission denied/);
  });

  it("on donne et on retire le sien, une seule fois par séance", async () => {
    const tom = user(TOM);
    await db.as(tom, `insert into public.kudos (workout_id) values ($1)`, [workout]);
    await expect(db.as(tom, `insert into public.kudos (workout_id) values ($1)`, [workout])).rejects.toThrow(/duplicate key/);
    await db.as(tom, `delete from public.kudos`);
    // Le bravo d'Alex est toujours là : Tom n'a retiré que le sien.
    expect(await db.admin(`select user_id from public.kudos`)).toEqual([{ user_id: ALEX }]);
  });
});

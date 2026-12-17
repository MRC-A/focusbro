// Vérifie le schéma SQL avec PGlite (Postgres en mémoire), sans Supabase.
// Le schéma `auth` de Supabase est simulé au minimum.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const ALEX = "11111111-1111-1111-1111-111111111111";
const SARAH = "22222222-2222-2222-2222-222222222222";

const db = new PGlite();

async function as<T>(user: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role;`);
  }
}

beforeAll(async () => {
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
  `);
  const dir = join(__dirname, "..", "supabase", "migrations");
  for (const file of readdirSync(dir).sort()) {
    await db.exec(readFileSync(join(dir, file), "utf8"));
  }
  // Droits par défaut que Supabase donne au rôle authenticated.
  await db.exec(`
    grant usage on schema public to authenticated;
    grant all on all tables in schema public to authenticated;
    insert into auth.users (id, email) values ('${ALEX}', 'alex@example.com'), ('${SARAH}', 'sarah@example.com');
  `);
});

const muscu = {
  category: "muscu",
  title: "Pecs",
  exercises: [
    { name: "Développé couché haltères", sets: [{ reps: 8, weight_kg: 24 }, { reps: 6, weight_kg: 26 }] },
    { name: "Pompes", sets: [{ reps: 15 }] },
  ],
};

describe("schéma", () => {
  it("crée un profil à l'inscription", async () => {
    const r = await db.query<{ display_name: string }>(`select display_name from public.profiles where id = $1`, [ALEX]);
    expect(r.rows[0].display_name).toBe("alex");
  });

  it("enregistre une séance muscu complète", async () => {
    const id = await as(ALEX, async () => {
      const r = await db.query<{ id: string }>(`select public.save_workout($1) as id`, [JSON.stringify(muscu)]);
      return r.rows[0].id;
    });
    const sets = await db.query<{ name: string; reps: number; weight_kg: string | null }>(
      `select e.name, s.reps, s.weight_kg from public.exercise_sets s
       join public.workout_exercises e on e.id = s.exercise_id
       where e.workout_id = $1 order by e.position, s.position`,
      [id],
    );
    expect(sets.rows.map((r) => [r.name, r.reps, r.weight_kg])).toEqual([
      ["Développé couché haltères", 8, "24.00"],
      ["Développé couché haltères", 6, "26.00"],
      ["Pompes", 15, null],
    ]);
  });

  it("refuse un cardio sans type", async () => {
    await expect(
      as(ALEX, () => db.query(`select public.save_workout($1)`, [JSON.stringify({ category: "cardio" })])),
    ).rejects.toThrow(/cardio_type_matches_category/);
  });

  it("ne duplique pas une sortie Strava renvoyée deux fois", async () => {
    const run = { category: "cardio", cardio_type: "course", source: "strava", external_id: "123", distance_km: 8.2 };
    const [a, b] = await as(ALEX, async () => {
      const a = await db.query<{ id: string }>(`select public.save_workout($1) as id`, [JSON.stringify(run)]);
      const b = await db.query<{ id: string }>(`select public.save_workout($1) as id`, [
        JSON.stringify({ ...run, distance_km: 8.4 }),
      ]);
      return [a.rows[0].id, b.rows[0].id];
    });
    expect(a).toBe(b);
    const r = await db.query<{ distance_km: string }>(`select distance_km from public.workouts where id = $1`, [a]);
    expect(r.rows[0].distance_km).toBe("8.400");
  });

  it("isole les données de chaque utilisateur", async () => {
    const mine = await as(SARAH, () => db.query(`select * from public.workouts`));
    expect(mine.rows).toHaveLength(0);
    const sets = await as(SARAH, () => db.query(`select * from public.exercise_sets`));
    expect(sets.rows).toHaveLength(0);
    const profiles = await as(SARAH, () => db.query<{ id: string }>(`select id from public.profiles`));
    expect(profiles.rows.map((r) => r.id)).toEqual([SARAH]);
  });

  it("refuse l'enregistrement sans connexion", async () => {
    await expect(
      as("", () => db.query(`select public.save_workout($1)`, [JSON.stringify(muscu)])),
    ).rejects.toThrow(/not authenticated/);
  });
});

describe("migration de rattrapage", () => {
  it("permet de créer son propre profil, pas celui d'un autre", async () => {
    await db.exec(`delete from public.profiles where id = '${SARAH}'`);
    await as(SARAH, () => db.query(`insert into public.profiles (id, display_name) values ($1, 'Sarah')`, [SARAH]));
    await expect(
      as(SARAH, () => db.query(`insert into public.profiles (id) values ($1)`, [ALEX])),
    ).rejects.toThrow();
  });
});

describe("amis", () => {
  const TOM = "33333333-3333-3333-3333-333333333333";
  const q = <T,>(user: string, sql: string, params: unknown[] = []) =>
    as(user, async () => (await db.query<T>(sql, params)).rows);

  beforeAll(async () => {
    await db.exec(`
      insert into auth.users (id, email) values ('${TOM}', 'tom@example.com');
      update public.profiles set username = 'sarah' where id = '${SARAH}';
      update public.profiles set username = 'tom' where id = '${TOM}';
    `);
  });

  it("ne montre rien tant qu'on n'est pas amis", async () => {
    expect(await q(SARAH, `select id from public.workouts`)).toHaveLength(0);
    expect(await q<{ id: string }>(SARAH, `select id from public.profiles`)).toEqual([{ id: SARAH }]);
  });

  it("devient ami via une invitation", async () => {
    const [{ code }] = await q<{ code: string }>(ALEX, `insert into public.invites default values returning code`);
    expect(code).toMatch(/^[a-f0-9]{12}$/);
    const [{ inviter }] = await q<{ inviter: string }>(SARAH, `select public.accept_invite($1) as inviter`, [code]);
    expect(inviter).toBe(ALEX);
    const [{ ok }] = await q<{ ok: boolean }>(SARAH, `select public.are_friends($1, $2) as ok`, [ALEX, SARAH]);
    expect(ok).toBe(true);
  });

  it("refuse une invitation inconnue", async () => {
    await expect(q(TOM, `select public.accept_invite('nope')`)).rejects.toThrow(/invitation invalide/);
  });

  it("montre aux amis toutes les séances, en lecture seule", async () => {
    // Alex a une séance muscu et une sortie Strava.
    const seen = await q<{ source: string }>(SARAH, `select source from public.workouts order by source`);
    expect(seen).toEqual([{ source: "manuel" }, { source: "strava" }]);
    const sets = await q(SARAH, `select * from public.exercise_sets`);
    expect(sets).toHaveLength(3);
    const columns = await db.query(`select 1 from information_schema.columns where column_name in ('visibility', 'default_visibility')`);
    expect(columns.rows).toHaveLength(0);
    // Le profil d'Alex (taille, poids) reste privé ; seul son nom passe par friends_list.
    expect(await q(SARAH, `select id from public.profiles where id = $1`, [ALEX])).toHaveLength(0);
    const friends = await q<{ friend_id: string; status: string }>(SARAH, `select friend_id, status from public.friends_list()`);
    expect(friends).toEqual([{ friend_id: ALEX, status: "acceptee" }]);
    // Sarah ne peut ni modifier ni supprimer la séance d'Alex.
    await q(SARAH, `delete from public.workouts`);
    expect(await q(ALEX, `select id from public.workouts`)).toHaveLength(2);
  });

  it("partage aussi les nouvelles séances", async () => {
    await q(ALEX, `select public.save_workout($1)`, [JSON.stringify({ ...muscu, title: "Dos" })]);
    await q(ALEX, `select public.save_workout($1)`, [
      JSON.stringify({ category: "cardio", cardio_type: "padel", source: "strava", external_id: "9" }),
    ]);
    const seen = await q<{ title: string; cardio_type: string | null }>(SARAH, `select title, cardio_type from public.workouts`);
    expect(seen.map((r) => r.cardio_type ?? r.title).sort()).toEqual(["Dos", "Pecs", "course", "padel"]);
  });

  it("gère les bravos sur les séances visibles uniquement", async () => {
    const [pecs] = await q<{ id: string }>(SARAH, `select id from public.workouts where title = 'Pecs'`);
    await q(SARAH, `insert into public.kudos (workout_id) values ($1)`, [pecs.id]);
    const [dos] = await q<{ id: string }>(ALEX, `select id from public.workouts where title = 'Dos'`);
    // Tom n'est pas ami avec Alex : pas de bravo possible.
    await expect(q(TOM, `insert into public.kudos (workout_id) values ($1)`, [dos.id])).rejects.toThrow();
    expect(await q(ALEX, `select * from public.kudos where workout_id = $1`, [pecs.id])).toHaveLength(1);
    expect(await q(TOM, `select * from public.kudos`)).toHaveLength(0);
  });

  it("passe par une demande à accepter quand on ajoute par pseudo", async () => {
    const [{ status }] = await q<{ status: string }>(TOM, `select public.request_friend('Sarah') as status`);
    expect(status).toBe("en_attente");
    const pending = await q<{ username: string; requested_by_me: boolean }>(
      SARAH,
      `select username, requested_by_me from public.friends_list() where status = 'en_attente'`,
    );
    expect(pending).toEqual([{ username: "tom", requested_by_me: false }]);
    await q(TOM, `select public.respond_friend($1, true)`, [SARAH]); // Tom ne peut pas accepter sa propre demande
    const [{ ok }] = await q<{ ok: boolean }>(TOM, `select public.are_friends($1, $2) as ok`, [TOM, SARAH]);
    expect(ok).toBe(false);
    await q(SARAH, `select public.respond_friend($1, true)`, [TOM]);
    const [{ ok: ok2 }] = await q<{ ok: boolean }>(TOM, `select public.are_friends($1, $2) as ok`, [TOM, SARAH]);
    expect(ok2).toBe(true);
    await expect(q(TOM, `select public.request_friend('inconnu')`)).rejects.toThrow(/pseudo introuvable/);
  });

  it("classe la régularité de la semaine entre amis", async () => {
    const board = await q<{ user_id: string; sessions: number; is_me: boolean }>(
      SARAH,
      `select user_id, sessions::int, is_me from public.weekly_board(now() - interval '1 day')`,
    );
    expect(board.map((r) => [r.user_id, r.sessions, r.is_me])).toEqual([
      [ALEX, 4, false],
      [SARAH, 0, true],
      [TOM, 0, false],
    ]);
    // Tom n'est pas ami avec Alex : il ne le voit pas.
    const tom = await q<{ user_id: string }>(TOM, `select user_id from public.weekly_board(now() - interval '1 day')`);
    expect(tom.map((r) => r.user_id).sort()).toEqual([SARAH, TOM]);
  });

  it("retire un ami", async () => {
    await q(SARAH, `delete from public.friendships where user_a = $1 and user_b = $2`, [ALEX, SARAH]);
    expect(await q(SARAH, `select id from public.workouts`)).toHaveLength(0);
  });
});

describe("séances prévues", () => {
  const plan = {
    category: "muscu",
    title: "Haut du corps",
    planned_for: "2026-12-18",
    exercises: [{ name: "Développé couché haltères", notes: "2 × 5 + 2 × 2 kg par haltère", sets: [{ reps: 6, weight_kg: 26 }] }],
  };

  it("restent privées, même entre amis", async () => {
    const code = await as(ALEX, async () => (await db.query<{ code: string }>(`insert into public.invites default values returning code`)).rows[0].code);
    await as(SARAH, () => db.query(`select public.accept_invite($1)`, [code]));
    const friends = await as(SARAH, () => db.query<{ ok: boolean }>(`select public.are_friends($1, $2) as ok`, [ALEX, SARAH]));
    expect(friends.rows[0].ok).toBe(true);
    const id = await as(ALEX, async () => {
      const r = await db.query<{ id: string }>(
        `insert into public.planned_workouts (category, title, planned_for, exercises) values ($1, $2, $3, $4) returning id`,
        [plan.category, plan.title, plan.planned_for, JSON.stringify(plan.exercises)],
      );
      return r.rows[0].id;
    });
    const mine = await as(ALEX, () => db.query(`select id from public.planned_workouts where id = $1`, [id]));
    const hers = await as(SARAH, () => db.query(`select id from public.planned_workouts where id = $1`, [id]));
    expect(mine.rows).toHaveLength(1);
    expect(hers.rows).toHaveLength(0);
    const upd = await as(SARAH, () => db.query(`update public.planned_workouts set title = 'x' where id = $1 returning id`, [id]));
    expect(upd.rows).toHaveLength(0);
  });

  it("refuse un cardio prévu sans type", async () => {
    await expect(
      as(ALEX, () => db.query(`insert into public.planned_workouts (category, planned_for) values ('cardio', '2026-12-18')`)),
    ).rejects.toThrow(/planned_cardio_type_matches_category/);
  });

  it("redevient à faire si la séance faite est supprimée", async () => {
    const [planId, workoutId] = await as(ALEX, async () => {
      const p = await db.query<{ id: string }>(
        `insert into public.planned_workouts (category, planned_for, exercises) values ('muscu', '2026-12-18', $1) returning id`,
        [JSON.stringify(plan.exercises)],
      );
      const w = await db.query<{ id: string }>(`select public.save_workout($1) as id`, [JSON.stringify(muscu)]);
      await db.query(`update public.planned_workouts set done_workout_id = $1 where id = $2`, [w.rows[0].id, p.rows[0].id]);
      return [p.rows[0].id, w.rows[0].id];
    });
    await as(ALEX, () => db.query(`delete from public.workouts where id = $1`, [workoutId]));
    const r = await db.query<{ done_workout_id: string | null }>(`select done_workout_id from public.planned_workouts where id = $1`, [planId]);
    expect(r.rows[0].done_workout_id).toBeNull();
  });
});

describe("matériel et type de charge", () => {
  it("garde le type de charge de chaque exercice", async () => {
    const payload = {
      category: "muscu",
      exercises: [
        { name: "Rowing barre", load_type: "barre", sets: [{ reps: 10, weight_kg: 32.7 }] },
        { name: "Pompes", sets: [{ reps: 20 }] },
      ],
    };
    const id = await as(ALEX, async () => (await db.query<{ id: string }>(`select public.save_workout($1) as id`, [JSON.stringify(payload)])).rows[0].id);
    const r = await db.query<{ name: string; load_type: string | null }>(
      `select name, load_type from public.workout_exercises where workout_id = $1 order by position`,
      [id],
    );
    expect(r.rows).toEqual([
      { name: "Rowing barre", load_type: "barre" },
      { name: "Pompes", load_type: null },
    ]);
  });

  it("accepte le type temps pour le gainage", async () => {
    const payload = { category: "muscu", exercises: [{ name: "Gainage", load_type: "temps", sets: [{ reps: 60 }] }] };
    await expect(as(ALEX, () => db.query(`select public.save_workout($1)`, [JSON.stringify(payload)]))).resolves.toBeTruthy();
  });

  it("refuse un type de charge inconnu", async () => {
    const payload = { category: "muscu", exercises: [{ name: "X", load_type: "kettlebell", sets: [{ reps: 1 }] }] };
    await expect(as(ALEX, () => db.query(`select public.save_workout($1)`, [JSON.stringify(payload)]))).rejects.toThrow(/load_type/);
  });

  it("enregistre le matériel dans son profil", async () => {
    const eq = { bar_kg: 8.7, dumbbell_kg: 2, plates: [{ kg: 10, count: 4 }] };
    await as(ALEX, () => db.query(`update public.profiles set equipment = $1 where id = $2`, [JSON.stringify(eq), ALEX]));
    const r = await db.query<{ equipment: unknown }>(`select equipment from public.profiles where id = $1`, [ALEX]);
    expect(r.rows[0].equipment).toEqual(eq);
  });
});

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
  await db.exec(`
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
    expect(r.rows[0].display_name).toBe(""); // jamais le début de l'email
  });

  it("corrige une séance sans changer son id ni laisser d'anciennes séries", async () => {
    await as(ALEX, async () => {
      const save = async (payload: object) =>
        (await db.query<{ id: string }>(`select public.save_workout($1::jsonb) as id`, [JSON.stringify(payload)])).rows[0].id;
      const id = await save({ ...muscu, source: "claude", duration_min: 177 });
      // Même chemin que l'app : un external_id est posé, puis la séance est renvoyée entière.
      await db.query(`update public.workouts set external_id = $1 where id = $1::uuid`, [id]);
      const again = await save({
        ...muscu,
        source: "claude",
        external_id: id,
        duration_min: 62,
        exercises: [{ name: "Pompes", load_type: "pdc", notes: "mains serrées", sets: [{ reps: 18 }] }],
      });
      expect(again).toBe(id);
      const w = await db.query<{ duration_min: number; source: string }>(`select duration_min, source from public.workouts where id = $1`, [id]);
      expect(w.rows).toEqual([{ duration_min: 62, source: "claude" }]);
      const e = await db.query(`select name from public.workout_exercises where workout_id = $1`, [id]);
      expect(e.rows).toEqual([{ name: "Pompes" }]);
      const p = await db.query(`select exercise_notes from public.private_fields($1)`, [id]);
      expect(p.rows).toEqual([{ exercise_notes: { "0": "mains serrées" } }]);
      await db.query(`delete from public.workouts where id = $1`, [id]);
    });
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

  it("isole les profils de chaque utilisateur", async () => {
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

describe("communauté (classement global, sans amis)", () => {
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

  it("montre à tous les inscrits les séances de tout le monde, en lecture seule", async () => {
    // Alex a une séance muscu et une sortie Strava.
    const seen = await q<{ source: string }>(SARAH, `select source from public.workouts order by source`);
    expect(seen).toEqual([{ source: "manuel" }, { source: "strava" }]);
    expect(await q(TOM, `select * from public.exercise_sets`)).toHaveLength(3);
    // Sarah ne peut ni modifier ni supprimer la séance d'Alex.
    await q(SARAH, `delete from public.workouts`);
    await q(SARAH, `update public.workouts set title = 'x'`);
    const alex = await q<{ title: string }>(ALEX, `select title from public.workouts where user_id = $1 order by title`, [ALEX]);
    expect(alex.map((r) => r.title)).toEqual(["", "Pecs"]);
  });

  it("garde privés taille, poids et matériel : seuls prénom et pseudo sont partagés", async () => {
    expect(await q(SARAH, `select id from public.profiles where id = $1`, [ALEX])).toHaveLength(0);
    const people = await q<Record<string, unknown>>(SARAH, `select * from public.public_profiles()`);
    expect(people).toHaveLength(3);
    expect(Object.keys(people[0]).sort()).toEqual(["display_name", "user_id", "username"]);
  });

  it("autorise les bravos sur toutes les séances", async () => {
    const [pecs] = await q<{ id: string }>(TOM, `select id from public.workouts where title = 'Pecs'`);
    await q(TOM, `insert into public.kudos (workout_id) values ($1)`, [pecs.id]);
    expect(await q(ALEX, `select * from public.kudos where workout_id = $1`, [pecs.id])).toHaveLength(1);
    await expect(q(TOM, `insert into public.kudos (workout_id, user_id) values ($1, $2)`, [pecs.id, SARAH])).rejects.toThrow();
  });

  it("calcule le classement de tout le monde : régularité, séances, temps, km, tonnage", async () => {
    await q(SARAH, `select public.save_workout($1)`, [
      JSON.stringify({ category: "cardio", cardio_type: "course", duration_min: 40, distance_km: 7.5 }),
    ]);
    const board = await q<{ user_id: string; active_days: number; sessions: number; minutes: number; km: number; tonnage_kg: number; is_me: boolean }>(
      TOM,
      `select user_id, active_days::int, sessions::int, minutes::int, km::float as km, tonnage_kg::float as tonnage_kg, is_me
       from public.leaderboard(now() - interval '1 day') order by user_id`,
    );
    expect(board).toEqual([
      // Pecs : 2 haltères × (8 × 24 + 6 × 26) = 696 kg (les pompes au poids du corps ne comptent pas).
      { user_id: ALEX, active_days: 1, sessions: 2, minutes: 0, km: 8.4, tonnage_kg: 696, is_me: false },
      { user_id: SARAH, active_days: 1, sessions: 1, minutes: 40, km: 7.5, tonnage_kg: 0, is_me: false },
      { user_id: TOM, active_days: 0, sessions: 0, minutes: 0, km: 0, tonnage_kg: 0, is_me: true },
    ]);
  });

  it("donne les jours actifs de chacun, par type", async () => {
    const days = await q<{ user_id: string; muscu: boolean; cardio: boolean }>(
      TOM,
      `select user_id, muscu, cardio from public.activity_days(now() - interval '1 day') order by user_id`,
    );
    expect(days).toEqual([
      { user_id: ALEX, muscu: true, cardio: true },
      { user_id: SARAH, muscu: false, cardio: true },
    ]);
  });

  it("interdit de forcer une amitié avec link_friends", async () => {
    await expect(q(TOM, `select public.link_friends($1, true)`, [ALEX])).rejects.toThrow(/permission denied/);
  });
});

describe("séances prévues", () => {
  const plan = {
    category: "muscu",
    title: "Haut du corps",
    planned_for: "2026-12-18",
    exercises: [{ name: "Développé couché haltères", notes: "2 × 5 + 2 × 2 kg par haltère", sets: [{ reps: 6, weight_kg: 26 }] }],
  };

  it("restent privées, même avec le classement global", async () => {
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

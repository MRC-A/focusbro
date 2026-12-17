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

// Base Postgres en mémoire avec toutes les migrations, et les mêmes droits par défaut que Supabase :
// `anon` (visiteur sans compte) et `authenticated` (inscrit) peuvent toucher chaque nouvelle table
// et appeler chaque nouvelle fonction. Seules les règles d'accès des migrations protègent les données.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS = join(__dirname, "..", "..", "supabase", "migrations");

export type Role = { role: "anon" } | { role: "authenticated"; id: string };

export async function createDb() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }

  /** Exécute une requête en tant que visiteur ou inscrit, règles d'accès comprises. */
  async function as<T = Record<string, unknown>>(who: Role, sql: string, params: unknown[] = []): Promise<T[]> {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [who.role === "anon" ? "" : who.id]);
    await db.exec(`set role ${who.role}`);
    try {
      return (await db.query<T>(sql, params)).rows;
    } finally {
      await db.exec(`reset role`);
    }
  }

  /** Requête d'administrateur, sans règles d'accès : pour préparer et contrôler. */
  const admin = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;

  return { as, admin };
}

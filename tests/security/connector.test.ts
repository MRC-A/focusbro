// Connecteur Claude (/api/mcp) : seuls les vrais jetons passent, et chacun n'agit que sur ses données.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "@/app/api/mcp/route";
import { createMcpServer } from "@/lib/mcp/server";
import { fakeSupabase } from "../helpers/supabase";

const ISSUER = "https://tests.supabase.co/auth/v1";
const ME = "11111111-1111-1111-1111-111111111111";
const ID = "99999999-9999-4999-8999-999999999999";

type Keys = Awaited<ReturnType<typeof generateKeyPair>>;
let real: Keys;
let forged: Keys;

beforeAll(async () => {
  [real, forged] = await Promise.all([generateKeyPair("ES256"), generateKeyPair("ES256")]);
});

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Le faux Supabase publie sa clé publique et refuse tout jeton qu'on lui soumet directement.
  const jwks = { keys: [{ ...(await exportJWK(real.publicKey)), kid: "k1", alg: "ES256", use: "sig" }] };
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) =>
    String(input instanceof Request ? input.url : input).endsWith("/.well-known/jwks.json")
      ? Response.json(jwks)
      : Response.json({ code: 401, error_code: "bad_jwt", msg: "invalid JWT" }, { status: 401 }),
  );
});

const now = () => Math.floor(Date.now() / 1000);
const token = (key: CryptoKey, over: Record<string, unknown> = {}) =>
  new SignJWT({ iss: ISSUER, sub: ME, aud: "authenticated", role: "authenticated", iat: now(), exp: now() + 600, ...over })
    .setProtectedHeader({ alg: "ES256", kid: "k1", typ: "JWT" })
    .sign(key);

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

const call = (authorization?: string) =>
  POST(
    new Request("https://app.test/api/mcp", {
      method: "POST",
      headers: {
        host: "app.test",
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(authorization ? { authorization } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }),
  );

describe("jeton d'accès", () => {
  it("accepte un jeton signé par Supabase", async () => {
    const res = await call(`Bearer ${await token(real.privateKey)}`);
    expect(res.status).toBe(200);
    expect((await res.json()).result.tools.length).toBeGreaterThan(0);
  });

  it("refuse une requête sans jeton, quelle que soit la méthode", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Basic YWxleDptZHA=")).status).toBe(401);
    for (const handler of [GET, DELETE]) expect((await handler(new Request("https://app.test/api/mcp"))).status).toBe(401);
  });

  it("refuse un jeton signé avec une autre clé", async () => {
    expect((await call(`Bearer ${await token(forged.privateKey)}`)).status).toBe(401);
  });

  it("refuse un jeton dont le contenu a été modifié", async () => {
    const [header, , signature] = (await token(real.privateKey)).split(".");
    const payload = b64({ iss: ISSUER, sub: "22222222-2222-2222-2222-222222222222", exp: now() + 600 });
    expect((await call(`Bearer ${header}.${payload}.${signature}`)).status).toBe(401);
  });

  it("refuse un jeton sans signature", async () => {
    const payload = b64({ iss: ISSUER, sub: ME, exp: now() + 600 });
    expect((await call(`Bearer ${b64({ alg: "none", typ: "JWT" })}.${payload}.`)).status).toBe(401);
  });

  it("refuse un jeton expiré, d'un autre émetteur ou sans utilisateur", async () => {
    for (const over of [{ exp: now() - 60 }, { iss: "https://autre.supabase.co/auth/v1" }, { sub: undefined }]) {
      expect((await call(`Bearer ${await token(real.privateKey, over)}`)).status, JSON.stringify(over)).toBe(401);
    }
  });

  it("refuse n'importe quel texte", async () => {
    for (const junk of ["x", "a.b.c", "null"]) expect((await call(`Bearer ${junk}`)).status, junk).toBe(401);
  });
});

async function run(name: string, args: Record<string, unknown> = {}) {
  const supabase = fakeSupabase();
  const server = createMcpServer({ supabase: supabase as never, userId: ME, appUrl: "https://app.test" });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const mcp = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(a), mcp.connect(b)]);
  const res = await mcp.callTool({ name, arguments: args });
  return { queries: supabase.queries, res };
}

describe("chacun n'agit que sur ses données", () => {
  const muscu = [{ nom: "Pompes", series: [{ reps: 10 }] }];

  it.each<[string, Record<string, unknown>]>([
    ["profil_et_semaine", {}],
    ["lister_seances", {}],
    ["historique_exercice", { nom: "Pompes" }],
    ["seances_prevues", {}],
    ["preparer_seance", { id: ID, date: "2026-12-30", categorie: "muscu", exercices: muscu }],
    ["importer_sorties_strava", { sorties: [{ strava_id: 1, type_cardio: "course", date: "2026-12-16T18:00:00Z", duree_min: 40 }] }],
    ["enregistrer_materiel", { barre_kg: 8.7, haltere_kg: 2, disques: [{ kg: 5, nombre: 4 }] }],
    ["supprimer_seance", { id: ID }],
    ["supprimer_seance_prevue", { id: ID }],
  ])("%s filtre toujours sur l'utilisateur connecté", async (name, args) => {
    const { queries } = await run(name, args);
    expect(queries.length).toBeGreaterThan(0);
    for (const q of queries) expect(q.filters[q.table === "profiles" ? "id" : "user_id"], `${q.action} ${q.table}`).toBe(ME);
  });

  it("une nouvelle séance prévue appartient à l'utilisateur connecté", async () => {
    const { queries } = await run("preparer_seance", { date: "2026-12-30", categorie: "muscu", exercices: muscu, user_id: ID });
    expect(queries).toMatchObject([{ table: "planned_workouts", action: "insert", values: { user_id: ME } }]);
  });

  it.each(["supprimer_seance", "supprimer_seance_prevue"])("%s refuse un identifiant invalide sans toucher à la base", async (name) => {
    for (const id of ["", "*", "1 or 1=1"]) {
      const { queries, res } = await run(name, { id });
      expect(res.isError).toBe(true);
      expect(queries).toEqual([]);
    }
  });
});

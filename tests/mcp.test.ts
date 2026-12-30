import { fakeSupabase } from "./helpers/supabase";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abcd.supabase.co");
vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");

describe("serveur MCP", () => {
  it("expose les outils attendus", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const server = createMcpServer({ supabase: {} as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "bilan_seance",
      "classement",
      "enregistrer_materiel",
      "enregistrer_seance",
      "historique_exercice",
      "importer_sorties_strava",
      "lister_seances",
      "preparer_seance",
      "profil_et_semaine",
      "seances_prevues",
      "supprimer_seance",
      "supprimer_seance_prevue",
    ]);
  });

  it("refuse une séance cardio sans type, sans toucher à la base", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const rpc = vi.fn();
    const server = createMcpServer({ supabase: { rpc } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    const res = await client.callTool({ name: "enregistrer_seance", arguments: { categorie: "cardio", duree_min: 30 } });
    expect(res.isError).toBe(true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("enregistre une séance cardio envoyée par Claude", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "stop" } });
    const server = createMcpServer({ supabase: { rpc } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    await client.callTool({ name: "enregistrer_seance", arguments: { categorie: "cardio", type_cardio: "padel", duree_min: 90 } });
    expect(rpc).toHaveBeenCalledWith("save_workout", {
      payload: expect.objectContaining({ source: "claude", cardio_type: "padel", duration_min: 90 }),
    });
  });

  it("annonce une séance enregistrée même si son bilan est illisible, pour ne pas la créer deux fois", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const rpc = vi.fn().mockResolvedValue({ data: "w1", error: null });
    const from = vi.fn(() => {
      throw new Error("base en panne");
    });
    const server = createMcpServer({ supabase: { rpc, from } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    const res = await client.callTool({ name: "enregistrer_seance", arguments: { categorie: "cardio", type_cardio: "padel", duree_min: 90 } });
    expect(res.isError).toBeFalsy();
    expect(JSON.stringify(res.content)).toContain("w1");
  });

  it("prépare une séance muscu à l'avance, sans l'enregistrer comme faite", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const rpc = vi.fn();
    const insert = vi.fn(() => ({ select: async () => ({ data: [{ id: "plan-1" }], error: null }) }));
    const from = vi.fn(() => ({ insert }));
    const server = createMcpServer({ supabase: { rpc, from } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    const res = await client.callTool({
      name: "preparer_seance",
      arguments: {
        date: "2026-12-18",
        categorie: "muscu",
        titre: "Haut du corps",
        exercices: [{ nom: "Développé couché haltères", notes: "2 × 5 + 2 × 2 kg par haltère", series: [{ reps: 6, kg: 26 }, { reps: 6, kg: 26 }] }],
      },
    });
    expect(res.isError).toBeFalsy();
    expect(rpc).not.toHaveBeenCalled();
    expect(from).toHaveBeenCalledWith("planned_workouts");
    expect(insert).toHaveBeenCalledWith({
      category: "muscu",
      cardio_type: null,
      title: "Haut du corps",
      planned_for: "2026-12-18",
      duration_min: null,
      distance_km: null,
      notes: "",
      exercises: [
        {
          name: "Développé couché haltères",
          notes: "2 × 5 + 2 × 2 kg par haltère",
          sets: [{ reps: 6, weight_kg: 26 }, { reps: 6, weight_kg: 26 }],
        },
      ],
      user_id: "u",
    });
    const body = JSON.parse((res.content as { text: string }[])[0].text);
    expect(body.lien).toBe("https://app.test/seance/nouvelle/muscu?plan=plan-1");
  });

  it("refuse une séance muscu prévue sans exercice", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const from = vi.fn();
    const server = createMcpServer({ supabase: { from } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    const res = await client.callTool({ name: "preparer_seance", arguments: { date: "2026-12-18", categorie: "muscu" } });
    expect(res.isError).toBe(true);
    expect(from).not.toHaveBeenCalled();
  });

  it("transmet le type de charge des exercices", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "stop" } });
    const server = createMcpServer({ supabase: { rpc } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    await client.callTool({
      name: "enregistrer_seance",
      arguments: { categorie: "muscu", exercices: [{ nom: "Développé couché haltères", type_charge: "halteres", series: [{ reps: 6, kg: 28 }] }] },
    });
    expect(rpc.mock.calls[0][1].payload.exercises[0]).toEqual({
      name: "Développé couché haltères",
      load_type: "halteres",
      sets: [{ reps: 6, weight_kg: 28 }],
    });
  });

  it("enregistre le matériel dans le profil", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const eq = vi.fn(async () => ({ error: null }));
    const update = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ update }));
    const server = createMcpServer({ supabase: { from } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    const res = await client.callTool({
      name: "enregistrer_materiel",
      arguments: {
        barre_kg: 8.7,
        haltere_kg: 2,
        disques: [{ kg: 1, nombre: 4 }, { kg: 10, nombre: 4 }, { kg: 5, nombre: 4 }, { kg: 2, nombre: 8 }],
      },
    });
    expect(from).toHaveBeenCalledWith("profiles");
    expect(update).toHaveBeenCalledWith({
      equipment: {
        bar_kg: 8.7,
        dumbbell_kg: 2,
        plates: [{ kg: 10, count: 4 }, { kg: 5, count: 4 }, { kg: 2, count: 8 }, { kg: 1, count: 4 }],
      },
    });
    expect(eq).toHaveBeenCalledWith("id", "u");
    const body = JSON.parse((res.content as { text: string }[])[0].text);
    expect(body.charges_barre).toBe("8.7 à 88.7 kg (41 charges possibles)");
    expect(body.charges_par_haltere).toBe("2 à 42 kg (21 charges possibles)");
  });

  it("ne garde que date, sport, durée, distance et dénivelé des sorties Strava", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const rpc = vi.fn().mockResolvedValue({ data: "id-1", error: null });
    const chain = { select: () => chain, eq: () => chain, in: async () => ({ data: [] }) };
    const server = createMcpServer({ supabase: { rpc, from: () => chain } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    await client.callTool({
      name: "importer_sorties_strava",
      arguments: {
        sorties: [
          { strava_id: 42, type_cardio: "course", date: "2026-12-16T18:00:00+01:00", duree_min: 41.6, distance_km: 8.1, denivele_m: 108.7, fc_moy: 162, titre: "Footing" },
        ],
      },
    });
    const { payload } = rpc.mock.calls[0][1];
    expect(payload).toEqual({
      category: "cardio",
      cardio_type: "course",
      performed_at: "2026-12-16T18:00:00+01:00",
      duration_min: 42,
      distance_km: 8.1,
      elevation_m: 109,
      source: "strava",
      external_id: "42",
    });
  });

  it("complète une sortie déjà importée sans toucher au reste", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const db = fakeSupabase((q) => (q.action === "select" ? { data: [{ id: "w-1", external_id: "42" }] } : {}));
    const server = createMcpServer({ supabase: db as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    const sortie = { strava_id: 42, type_cardio: "course", date: "2026-12-16T18:00:00+01:00", duree_min: 41.6, denivele_m: 0 };
    await client.callTool({ name: "importer_sorties_strava", arguments: { sorties: [sortie] } });
    expect(db.rpc).not.toHaveBeenCalled();
    expect(db.queries.at(-1)).toEqual({
      table: "workouts",
      action: "update",
      filters: { id: "w-1", user_id: "u" },
      values: { cardio_type: "course", performed_at: sortie.date, duration_min: 42, elevation_m: 0 },
    });
  });

  it("répond 401 avec les métadonnées OAuth sans jeton", async () => {
    const { POST } = await import("@/app/api/mcp/route");
    const res = await POST(new Request("https://app.test/api/mcp", { method: "POST", headers: { host: "app.test" } }));
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain(
      'resource_metadata="https://app.test/.well-known/oauth-protected-resource/api/mcp"',
    );
  });

  it("publie les métadonnées de ressource protégée", async () => {
    const { GET } = await import("@/app/.well-known/oauth-protected-resource/[[...path]]/route");
    const body = await GET(new Request("https://app.test/.well-known/oauth-protected-resource", { headers: { host: "app.test" } })).json();
    expect(body).toMatchObject({
      resource: "https://app.test/api/mcp",
      authorization_servers: ["https://abcd.supabase.co/auth/v1"],
    });
  });
});

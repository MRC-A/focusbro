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
      "amis_et_classement",
      "bilan_seance",
      "enregistrer_seance",
      "historique_exercice",
      "importer_sorties_strava",
      "lister_seances",
      "profil_et_semaine",
      "supprimer_seance",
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

  it("transmet la visibilité demandée à la base", async () => {
    const { createMcpServer } = await import("@/lib/mcp/server");
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "stop" } });
    const server = createMcpServer({ supabase: { rpc } as never, userId: "u", appUrl: "https://app.test" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test", version: "1" });
    await Promise.all([server.connect(a), client.connect(b)]);
    await client.callTool({
      name: "enregistrer_seance",
      arguments: { categorie: "cardio", type_cardio: "padel", duree_min: 90, visibilite: "prive" },
    });
    expect(rpc).toHaveBeenCalledWith("save_workout", {
      payload: expect.objectContaining({ source: "claude", visibility: "prive", cardio_type: "padel" }),
    });
  });

  it("ne garde que date, sport, durée et distance des sorties Strava", async () => {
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
          { strava_id: 42, type_cardio: "course", date: "2026-12-16T18:00:00+01:00", duree_min: 41.6, distance_km: 8.1, fc_moy: 162, titre: "Footing" },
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
      source: "strava",
      external_id: "42",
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

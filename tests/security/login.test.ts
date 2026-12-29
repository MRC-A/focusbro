// Connexion : pages fermées sans session, retour après connexion, autorisation des applications.
import { readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NEXT_COOKIE, safeNext } from "@/lib/next-path";
import { updateSession } from "@/lib/supabase/proxy";
import { config } from "@/proxy";

const APP = "https://app.test";

const auth = vi.hoisted(() => ({
  getUser: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  oauth: { approveAuthorization: vi.fn(), denyAuthorization: vi.fn() },
}));
const jar = vi.hoisted(() => new Map<string, string>());

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "https://app.test" }),
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    delete: (name: string) => jar.delete(name),
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

beforeEach(() => {
  vi.resetAllMocks();
  jar.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

/** Adresses de toutes les pages réservées aux inscrits, lues dans src/app/(app). */
const root = join(__dirname, "..", "..", "src", "app", "(app)");
const privatePages = readdirSync(root, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith("page.tsx"))
  .map((f) => `/${relative(root, join(root, f, "..")).replace(/\[\w+\]/g, "11111111-1111-1111-1111-111111111111")}`);

describe("pages sans session", () => {
  it("trouve bien les pages à contrôler", () => {
    expect(privatePages).toEqual(expect.arrayContaining(["/", "/profil", "/historique", "/classement/mur"]));
  });

  it.each([...privatePages, "/oauth/consent"])("%s renvoie vers la connexion", async (path) => {
    expect(path).toMatch(new RegExp(`^${config.matcher[0]}$`)); // le contrôle s'applique à cette adresse
    const res = await updateSession(new NextRequest(APP + path));
    expect(res.headers.get("location")).toBe(`${APP}/login`);
  });

  it("un cookie de session inventé ne suffit pas", async () => {
    const fake = JSON.stringify({ access_token: "a.b.c", refresh_token: "x", expires_at: 9999999999, user: { id: "u" } });
    const res = await updateSession(new NextRequest(`${APP}/profil`, { headers: { cookie: `sb-tests-auth-token=${encodeURIComponent(fake)}` } }));
    expect(res.headers.get("location")).toBe(`${APP}/login`);
  });

  it.each(["/login", "/auth/callback", "/api/mcp", "/.well-known/oauth-protected-resource"])("%s reste accessible", async (path) => {
    expect((await updateSession(new NextRequest(APP + path))).headers.get("location")).toBeNull();
  });

  it("retient la page demandée dans un cookie illisible par les scripts", async () => {
    const res = await updateSession(new NextRequest(`${APP}/oauth/consent?authorization_id=abc`));
    expect(res.cookies.get(NEXT_COOKIE)).toMatchObject({
      value: "/oauth/consent?authorization_id=abc",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
    });
  });
});

describe("retour après connexion", () => {
  it("garde les pages de l'app", () => {
    expect(safeNext("/classement/mur?periode=mois")).toBe("/classement/mur?periode=mois");
    expect(safeNext("%2Foauth%2Fconsent%3Fauthorization_id%3Dabc")).toBe("/oauth/consent?authorization_id=abc");
  });

  it("revient à l'accueil si l'adresse est vide, illisible ou externe", () => {
    for (const bad of [undefined, null, "", "%E0%A4%A", "profil", "https://ailleurs.example", "//ailleurs.example", "javascript:alert(1)"]) {
      expect(safeNext(bad), String(bad)).toBe("/");
    }
  });

  it("ne sort jamais du site, quel que soit le caractère glissé dans l'adresse", () => {
    for (let code = 0; code < 256; code++) {
      const c = String.fromCharCode(code);
      for (const path of [`/${c}/ailleurs.example`, `${c}//ailleurs.example`, `/${c}ailleurs.example`]) {
        for (const value of [path, encodeURIComponent(path)]) {
          expect(new URL(safeNext(value), APP).origin, `caractère ${code}`).toBe(APP);
        }
      }
    }
  });
});

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  Object.entries(fields).forEach(([k, v]) => f.set(k, v));
  return f;
};

describe("mot de passe", () => {
  const login = async (fields: Record<string, string>) => {
    const { passwordAuth } = await import("@/app/login/actions");
    return passwordAuth({ step: "password" }, form(fields));
  };

  it("n'appelle pas Supabase avec un email ou un mot de passe invalide", async () => {
    expect((await login({ email: "pas-un-email", password: "motdepasse" })).error).toMatch(/email invalide/);
    expect((await login({ mode: "signup", email: "a@example.com", password: "court" })).error).toMatch(/8 caractères/);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(auth.signUp).not.toHaveBeenCalled();
  });

  it("ne connecte pas avec un mauvais mot de passe", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    const state = await login({ email: "a@example.com", password: "mauvais-mdp" });
    expect(state.error).toMatch(/incorrect/);
    expect(JSON.stringify(state)).not.toContain("mauvais-mdp");
  });

  it("n'écrit jamais le mot de passe dans les journaux", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", message: "Invalid login credentials", status: 400 } });
    await login({ email: "a@example.com", password: "secret-a-garder" });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("secret-a-garder");
  });

  it("une fois connecté, revient sur la page demandée, jamais sur un autre site", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    const ok = { email: "a@example.com", password: "motdepasse" };
    jar.set(NEXT_COOKIE, "/profil");
    await expect(login(ok)).rejects.toThrow("REDIRECT /profil");
    expect(jar.has(NEXT_COOKIE)).toBe(false);
    jar.set(NEXT_COOKIE, "//ailleurs.example");
    await expect(login(ok)).rejects.toThrow(/^REDIRECT \/$/);
  });
});

describe("lien reçu par email", () => {
  const open = async (query: string, next?: string) => {
    const { GET } = await import("@/app/auth/callback/route");
    return GET(new NextRequest(`${APP}/auth/callback${query}`, next ? { headers: { cookie: `${NEXT_COOKIE}=${encodeURIComponent(next)}` } } : {}));
  };

  it("refuse un lien sans code ou expiré", async () => {
    expect((await open("")).headers.get("location")).toBe(`${APP}/login?error=lien`);
    auth.exchangeCodeForSession.mockResolvedValue({ error: { message: "expired" } });
    expect((await open("?code=x")).headers.get("location")).toBe(`${APP}/login?error=lien`);
  });

  it("reste sur le site après connexion", async () => {
    auth.exchangeCodeForSession.mockResolvedValue({ error: null });
    expect((await open("?code=x", "/historique")).headers.get("location")).toBe(`${APP}/historique`);
    expect((await open("?code=x", "//ailleurs.example")).headers.get("location")).toBe(`${APP}/`);
  });
});

describe("autoriser une application (Claude)", () => {
  const decide = async (fields: Record<string, string>) => {
    const { POST } = await import("@/app/oauth/decision/route");
    return POST(new NextRequest(`${APP}/oauth/decision`, { method: "POST", body: form(fields) }));
  };
  const { approveAuthorization, denyAuthorization } = auth.oauth;

  it("ne décide rien sans être connecté", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    const res = await decide({ authorization_id: "a1", decision: "approve" });
    expect(res.headers.get("location")).toBe(`${APP}/login`);
    expect(approveAuthorization).not.toHaveBeenCalled();
  });

  it("n'autorise que sur un oui explicite", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u" } } });
    denyAuthorization.mockResolvedValue({ data: { redirect_url: "https://claude.ai/refus" } });
    approveAuthorization.mockResolvedValue({ data: { redirect_url: "https://claude.ai/ok" } });
    for (const decision of ["deny", "", "APPROVE"]) await decide({ authorization_id: "a1", decision });
    expect(approveAuthorization).not.toHaveBeenCalled();
    expect(denyAuthorization).toHaveBeenCalledTimes(3);
    const res = await decide({ authorization_id: "a1", decision: "approve" });
    expect(res.headers.get("location")).toBe("https://claude.ai/ok");
  });
});

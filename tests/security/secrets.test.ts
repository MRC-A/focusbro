// Le dépôt est public : aucune clé ni fichier d'environnement ne doit y entrer.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(__dirname, "..", "..");
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const SECRETS: [string, RegExp][] = [
  ["clé secrète Supabase", /sb_secret_[A-Za-z0-9_-]{10,}/],
  ["jeton JWT (ancienne clé Supabase)", /eyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}/],
  ["jeton d'accès Supabase", /\bsbp_[a-f0-9]{30,}/],
  ["jeton GitHub", /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ["clé Anthropic ou OpenAI", /\bsk-[A-Za-z0-9_-]{20,}/],
  ["clé AWS", /\bAKIA[A-Z0-9]{16}\b/],
  ["clé privée", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["adresse de base avec mot de passe", /postgres(ql)?:\/\/[^\s:/]+:[^\s@]+@/],
];

describe("secrets", () => {
  it("aucun fichier d'environnement n'est suivi, sauf l'exemple", () => {
    expect(files).toContain("package.json");
    expect(files.filter((f) => /(^|\/)\.env/.test(f))).toEqual([".env.example"]);
  });

  it("aucune clé n'est écrite dans le code", () => {
    const text = files.filter((f) => !/\.(png|jpe?g|gif|webp|ico|woff2?|ttf)$/.test(f));
    const found = text.flatMap((f) => {
      const content = readFileSync(join(root, f), "utf8");
      return SECRETS.filter(([, re]) => re.test(content)).map(([label]) => `${f} : ${label}`);
    });
    expect(found).toEqual([]);
  });

  it("le code n'utilise que des variables d'environnement publiques", () => {
    const names = files
      .filter((f) => f.startsWith("src/"))
      .flatMap((f) => [...readFileSync(join(root, f), "utf8").matchAll(/process\.env\.(\w+)/g)].map((m) => m[1]));
    expect([...new Set(names)].sort()).toEqual(["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_URL", "NODE_ENV"]);
  });
});

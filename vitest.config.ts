import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Même résultat sur toutes les machines, à l'heure des utilisateurs.
process.env.TZ = "Europe/Paris";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { setupFiles: ["./tests/setup.ts"] },
});

// Chargé avant chaque fichier de test. Garde-fou : aucun test ne peut joindre la vraie base,
// qui contient les séances de tout le monde. L'adresse est fausse et le réseau est coupé.
import { vi } from "vitest";

vi.mock("server-only", () => ({}));

process.env.NEXT_PUBLIC_SUPABASE_URL = "https://tests.supabase.co";
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_tests";

globalThis.fetch = async (input) => {
  throw new Error(`Réseau coupé pendant les tests : ${input instanceof Request ? input.url : input}`);
};

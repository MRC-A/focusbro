import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { supabaseKey, supabaseUrl } from "./env";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Appelé depuis un Server Component : le proxy rafraîchit la session.
        }
      },
    },
  });
}

/**
 * Identifiant de l'utilisateur connecté, ou null.
 * getClaims vérifie la signature du jeton localement (clés publiques en cache) :
 * pas d'aller-retour vers Supabase à chaque page, contrairement à getUser.
 */
export async function getUserId(supabase?: Awaited<ReturnType<typeof createClient>>) {
  const client = supabase ?? (await createClient());
  const { data } = await client.auth.getClaims();
  return (data?.claims.sub as string | undefined) ?? null;
}

/** Utilisateur connecté (avec email), ou null. Fait un aller-retour vers Supabase. */
export async function getUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}

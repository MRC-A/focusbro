// Pour les clients MCP qui cherchent les métadonnées OAuth sur le domaine de l'app :
// on renvoie celles du serveur d'autorisation Supabase.
import { CORS_HEADERS } from "@/lib/mcp/metadata";
import { supabaseUrl } from "@/lib/supabase/env";

const SOURCES = [
  `${supabaseUrl}/.well-known/oauth-authorization-server/auth/v1`,
  `${supabaseUrl}/auth/v1/.well-known/openid-configuration`,
];

export async function GET() {
  for (const url of SOURCES) {
    const res = await fetch(url, { next: { revalidate: 300 } }).catch(() => null);
    if (res?.ok) {
      return Response.json(await res.json(), { headers: { ...CORS_HEADERS, "Cache-Control": "public, max-age=300" } });
    }
  }
  return Response.json({ error: "oauth_server_unavailable" }, { status: 502, headers: CORS_HEADERS });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

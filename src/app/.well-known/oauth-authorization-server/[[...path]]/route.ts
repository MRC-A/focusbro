// Pour les clients MCP qui cherchent les métadonnées OAuth sur le domaine de l'app :
// on renvoie celles du serveur d'autorisation Supabase.
import { CORS_HEADERS } from "@/lib/mcp/metadata";
import { supabaseUrl } from "@/lib/supabase/env";

export async function GET() {
  const res = await fetch(`${supabaseUrl}/.well-known/oauth-authorization-server/auth/v1`, { next: { revalidate: 3600 } });
  if (!res.ok) return Response.json({ error: "oauth_server_unavailable" }, { status: 502, headers: CORS_HEADERS });
  return Response.json(await res.json(), { headers: { ...CORS_HEADERS, "Cache-Control": "public, max-age=3600" } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

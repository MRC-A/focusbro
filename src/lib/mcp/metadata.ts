import { supabaseUrl } from "@/lib/supabase/env";

export const MCP_PATH = "/api/mcp";
export const authorizationServer = () => `${supabaseUrl}/auth/v1`;

/** URL publique de l'app (derrière le proxy Vercel). */
export function publicOrigin(request: Request): string {
  const h = request.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}

/** RFC 9728 : métadonnées de la ressource protégée (le serveur MCP). */
export function protectedResourceMetadata(origin: string) {
  return {
    resource: `${origin}${MCP_PATH}`,
    authorization_servers: [authorizationServer()],
    bearer_methods_supported: ["header"],
    resource_name: "Discipline",
    resource_documentation: `${origin}/`,
  };
}

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
};

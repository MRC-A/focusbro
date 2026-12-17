import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import { CORS_HEADERS, publicOrigin } from "@/lib/mcp/metadata";
import { createMcpServer } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function unauthorized(request: Request, error = "invalid_token") {
  const metadata = `${publicOrigin(request)}/.well-known/oauth-protected-resource/api/mcp`;
  return new Response(JSON.stringify({ error }), {
    status: 401,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      "WWW-Authenticate": `Bearer error="${error}", resource_metadata="${metadata}"`,
    },
  });
}

async function handle(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return unauthorized(request, "invalid_request");

  // Client Supabase au nom de l'utilisateur : les règles RLS s'appliquent avec son jeton.
  const supabase = createClient<Database>(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Vérifie la signature du jeton (clés publiques JWKS de Supabase) et son émetteur.
  const { data, error } = await supabase.auth.getClaims(token);
  const claims = data?.claims;
  if (error || !claims?.sub || claims.iss !== `${supabaseUrl}/auth/v1`) {
    console.error("mcp: jeton refusé", error?.message ?? `iss=${claims?.iss} sub=${claims?.sub}`);
    return unauthorized(request);
  }

  const server = createMcpServer({ supabase, userId: claims.sub, appUrl: publicOrigin(request) });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // sans état : une requête = un serveur
    enableJsonResponse: true,
  });
  await server.connect(transport);
  const response = await transport.handleRequest(request);
  const headers = new Headers(response.headers);
  Object.entries(CORS_HEADERS).forEach(([k, v]) => headers.set(k, v));
  return new Response(response.body, { status: response.status, headers });
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

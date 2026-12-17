import { CORS_HEADERS, protectedResourceMetadata, publicOrigin } from "@/lib/mcp/metadata";

export function GET(request: Request) {
  return Response.json(protectedResourceMetadata(publicOrigin(request)), {
    headers: { ...CORS_HEADERS, "Cache-Control": "public, max-age=3600" },
  });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

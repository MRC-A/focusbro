import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const authorizationId = String(form.get("authorization_id") ?? "");
  const approve = form.get("decision") === "approve";

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/login", request.url), { status: 303 });

  const { data, error } = approve
    ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
    : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });

  if (error || !data?.redirect_url) {
    console.error("oauth decision", error?.message);
    return NextResponse.redirect(new URL(`/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`, request.url), {
      status: 303,
    });
  }
  return NextResponse.redirect(data.redirect_url, { status: 303 });
}

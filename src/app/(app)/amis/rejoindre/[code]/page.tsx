import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// Lien d'invitation. Sans session, le proxy envoie vers /login puis revient ici.
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const { data: inviter, error } = /^[a-z0-9]{6,32}$/.test(code)
    ? await supabase.rpc("accept_invite", { invite_code: code })
    : { data: null, error: { message: "invitation invalide" } };
  // Son propre lien : rien à faire.
  if (!error) redirect(inviter === auth.user.id ? "/amis" : "/amis?bienvenue=1");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-[26px] font-bold tracking-tight">Invitation</h1>
      <p className="rounded-[20px] border border-warn/40 p-[18px] text-sm text-warn">
        Ce lien d&apos;invitation n&apos;est plus valable. Demande-en un nouveau à ton ami.
      </p>
      <Link href="/amis" className="flex h-12 items-center justify-center rounded-xl bg-accent font-semibold text-bg">
        Aller à mes amis
      </Link>
    </div>
  );
}

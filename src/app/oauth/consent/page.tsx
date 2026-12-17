import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const SCOPE_LABELS: Record<string, string> = {
  openid: "Confirmer ton identité",
  email: "Voir ton adresse email",
  profile: "Voir ton profil",
};

export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  const { authorization_id: authorizationId } = await searchParams;
  if (!authorizationId) return <Message title="Lien incomplet" text="Il manque l'identifiant d'autorisation. Relance la connexion depuis Claude." />;

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
  if (error || !data) {
    console.error("oauth consent", authorizationId, error?.message);
    return <Message title="Autorisation introuvable" text="Ce lien a expiré. Relance la connexion depuis Claude." />;
  }
  // Déjà autorisé : on renvoie directement vers l'application cliente.
  if (!("authorization_id" in data)) redirect(data.redirect_url);

  const details = data;
  const clientName = details.client?.name || "Une application";
  const scopes = (details.scope ?? "").split(" ").filter(Boolean);

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5">
      <div>
        <p className="text-sm text-faint">FocusBro</p>
        <h1 className="font-display text-[26px] font-bold leading-tight">
          Autoriser {clientName} à accéder à tes séances ?
        </h1>
      </div>
      <div className="flex flex-col gap-2 rounded-[20px] border border-line bg-surface p-[18px] text-sm text-muted">
        <p className="text-ink">Il pourra :</p>
        <ul className="list-disc pl-5">
          <li>lire tes séances, ton historique et tes progrès ;</li>
          <li>enregistrer, modifier ou supprimer des séances pour toi ;</li>
          {scopes.filter((s) => SCOPE_LABELS[s]).map((s) => (
            <li key={s}>{SCOPE_LABELS[s].toLowerCase()}.</li>
          ))}
        </ul>
        <p className="pt-1 text-xs text-faint">
          Connecté en tant que {auth.user.email}
          {details.redirect_uri ? ` · retour vers ${new URL(details.redirect_uri).host}` : ""}
        </p>
      </div>
      <form action="/oauth/decision" method="post" className="flex flex-col gap-2">
        <input type="hidden" name="authorization_id" value={authorizationId} />
        <button name="decision" value="approve" className="h-12 rounded-xl bg-accent font-semibold text-bg">
          Autoriser
        </button>
        <button name="decision" value="deny" className="h-12 rounded-xl border border-line text-muted">
          Refuser
        </button>
      </form>
    </main>
  );
}

function Message({ title, text }: { title: string; text: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-3 px-5">
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      <p className="text-muted">{text}</p>
    </main>
  );
}

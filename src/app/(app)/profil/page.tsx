import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseEquipment } from "@/lib/workouts/loads";
import { EquipmentForm } from "./EquipmentForm";
import { PasswordForm } from "./PasswordForm";
import { ProfileForm } from "./ProfileForm";

export default async function ProfilePage() {
  const supabase = await createClient();
  // getClaims : jeton vérifié localement, sans aller-retour vers Supabase.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  const user = { id: auth.claims.sub, email: auth.claims.email as string | undefined };

  const columns = "display_name, username, height_cm, weight_kg, weekly_goal, equipment";
  let { data: profile, error } = await supabase.from("profiles").select(columns).eq("id", user.id).maybeSingle();

  // Profil absent (compte créé avant la migration) : on le crée.
  if (!profile && !error) {
    ({ data: profile, error } = await supabase
      .from("profiles")
      .insert({ id: user.id, display_name: user.email?.split("@")[0] ?? "" })
      .select(columns)
      .single());
  }
  if (error) console.error("profil", error.code, error.message);

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="font-display text-[26px] font-bold tracking-tight">Profil</h1>
        <p className="text-sm text-faint">{user.email}</p>
      </header>
      {profile ? (
        <>
          <ProfileForm profile={profile} />
          <EquipmentForm equipment={parseEquipment(profile.equipment)} />
        </>
      ) : (
        <p role="alert" className="rounded-2xl border border-warn/40 p-4 text-sm text-warn">
          Impossible de charger ton profil ({error?.code ?? "inconnu"} : {error?.message ?? "aucune donnée"}).
        </p>
      )}
      <PasswordForm />
      <Link
        href="/historique"
        className="flex h-12 items-center justify-between rounded-xl border border-line bg-surface px-4 font-medium"
      >
        Historique de mes séances
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-faint" aria-hidden="true">
          <path d="M9 6l6 6-6 6" />
        </svg>
      </Link>
      <form action="/auth/signout" method="post">
        <button type="submit" className="h-12 w-full rounded-xl border border-line text-muted">
          Se déconnecter
        </button>
      </form>
    </div>
  );
}

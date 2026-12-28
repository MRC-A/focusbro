import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SubHeader } from "@/components/BackButton";
import { buttonClass } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { parseEquipment } from "@/lib/workouts/loads";
import { EquipmentForm } from "./EquipmentForm";
import { PasswordForm } from "./PasswordForm";
import { ProfileForm } from "./ProfileForm";
import { SessionSettings } from "./SessionSettings";

export const metadata: Metadata = { title: "Profil" };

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
      <SubHeader href="/" back="Aujourd'hui" title="Profil et réglages" sub={user.email} />
      {profile ? (
        <>
          <ProfileForm profile={profile} />
          <EquipmentForm equipment={parseEquipment(profile.equipment)} />
        </>
      ) : (
        <p role="alert" className="text-warn">
          Impossible de charger ton profil ({error?.code ?? "inconnu"} : {error?.message ?? "aucune donnée"}).
        </p>
      )}
      <SessionSettings />
      <PasswordForm />
      <form action="/auth/signout" method="post">
        <button type="submit" className={`${buttonClass.quiet} w-full`}>
          Se déconnecter
        </button>
      </form>
    </div>
  );
}

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./ProfileForm";

export default async function ProfilePage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, username, height_cm, weight_kg, weekly_goal")
    .eq("id", auth.user.id)
    .single();

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="font-display text-[26px] font-bold tracking-tight">Profil</h1>
        <p className="text-sm text-faint">{auth.user.email}</p>
      </header>
      {profile && <ProfileForm profile={profile} />}
      <form action="/auth/signout" method="post">
        <button type="submit" className="h-12 w-full rounded-xl border border-line text-muted">
          Se déconnecter
        </button>
      </form>
    </div>
  );
}

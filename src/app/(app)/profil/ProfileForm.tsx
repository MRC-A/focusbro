"use client";

import { useActionState, useState } from "react";
import { Field, inputClass } from "@/components/Field";
import { buttonClass } from "@/components/ui";
import { saveProfile, type ProfileState } from "./actions";

type Profile = {
  display_name: string;
  username: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  weekly_goal: number;
};


export function ProfileForm({ profile }: { profile: Profile }) {
  // Profil déjà rempli : vue en lecture ; on passe en modification sur demande.
  const [editing, setEditing] = useState(!profile.username);
  const [state, action, pending] = useActionState<ProfileState, FormData>(async (prev, formData) => {
    const result = await saveProfile(prev, formData);
    if (result.status === "saved") setEditing(false);
    return result;
  }, { status: "idle" });

  if (!editing) {
    const rows: [string, string][] = [
      ["Prénom", profile.display_name || "—"],
      ["Pseudo", profile.username ? `@${profile.username}` : "—"],
      ["Taille", profile.height_cm ? `${profile.height_cm} cm` : "—"],
      ["Poids", profile.weight_kg ? `${String(profile.weight_kg).replace(".", ",")} kg` : "—"],
      ["Objectif", `${profile.weekly_goal} séance${profile.weekly_goal > 1 ? "s" : ""} par semaine`],
    ];
    return (
      <section aria-label="Mon profil" className="flex flex-col gap-3 rounded-card bg-surface p-4">
        <h2 className="text-[17px] font-bold">Toi</h2>
        {state.status === "saved" && (
          <p role="status" className="text-[15px] text-good">
            Profil enregistré.
          </p>
        )}
        <dl className="flex flex-col">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-2">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={() => setEditing(true)} className={buttonClass.secondary}>
          Modifier
        </button>
      </section>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4 rounded-card bg-surface p-4">
      <Field label="Prénom" id="display_name">
        <input id="display_name" name="display_name" defaultValue={profile.display_name} required className={inputClass} />
      </Field>
      <Field label="Pseudo (affiché dans le classement)" id="username">
        <input id="username" name="username" defaultValue={profile.username ?? ""} placeholder="alex_m" className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Taille (cm)" id="height_cm">
          <input id="height_cm" name="height_cm" inputMode="decimal" defaultValue={profile.height_cm ?? ""} className={inputClass} />
        </Field>
        <Field label="Poids (kg)" id="weight_kg">
          <input id="weight_kg" name="weight_kg" inputMode="decimal" defaultValue={profile.weight_kg ?? ""} className={inputClass} />
        </Field>
      </div>
      <Field label="Objectif de séances par semaine" id="weekly_goal">
        <input
          id="weekly_goal"
          name="weekly_goal"
          type="number"
          min={1}
          max={14}
          defaultValue={profile.weekly_goal}
          className={inputClass}
        />
      </Field>
      <div className="flex gap-2">
        {profile.username && (
          <button type="button" onClick={() => setEditing(false)} className={`${buttonClass.secondary} h-14 flex-1`}>
            Annuler
          </button>
        )}
        <button type="submit" disabled={pending} className={`${buttonClass.primary} flex-[2]`}>
          {pending ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
      <p role="status" className={`text-sm ${state.status === "error" ? "text-warn" : "text-accent"}`}>
        {state.status === "error" ? state.message : null}
      </p>
    </form>
  );
}

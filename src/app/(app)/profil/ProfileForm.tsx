"use client";

import { useActionState, useState } from "react";
import { saveProfile, type ProfileState } from "./actions";

type Profile = {
  display_name: string;
  username: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  weekly_goal: number;
  default_visibility: "amis" | "prive";
};

const input =
  "h-12 w-full rounded-xl border border-line bg-bg px-4 text-ink placeholder:text-faint focus:border-accent focus:outline-none";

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
      ["Nouvelles séances", profile.default_visibility === "amis" ? "Visibles par mes amis" : "Privées"],
    ];
    return (
      <section aria-label="Mon profil" className="flex flex-col gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
        {state.status === "saved" && (
          <p role="status" className="text-sm text-good">
            Profil enregistré.
          </p>
        )}
        <dl className="flex flex-col divide-y divide-line">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <button type="button" onClick={() => setEditing(true)} className="h-12 rounded-xl border border-line font-semibold">
          Modifier
        </button>
      </section>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
      <Field label="Prénom" id="display_name">
        <input id="display_name" name="display_name" defaultValue={profile.display_name} required className={input} />
      </Field>
      <Field label="Pseudo (pour tes amis)" id="username">
        <input id="username" name="username" defaultValue={profile.username ?? ""} placeholder="alex_m" className={input} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Taille (cm)" id="height_cm">
          <input id="height_cm" name="height_cm" inputMode="decimal" defaultValue={profile.height_cm ?? ""} className={input} />
        </Field>
        <Field label="Poids (kg)" id="weight_kg">
          <input id="weight_kg" name="weight_kg" inputMode="decimal" defaultValue={profile.weight_kg ?? ""} className={input} />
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
          className={input}
        />
      </Field>
      <Field label="Mes nouvelles séances sont" id="default_visibility">
        <select id="default_visibility" name="default_visibility" defaultValue={profile.default_visibility} className={input}>
          <option value="amis">Visibles par mes amis</option>
          <option value="prive">Privées</option>
        </select>
      </Field>
      <p className="-mt-2 text-xs text-faint">
        Modifiable séance par séance. Les sorties importées de Strava restent privées sauf si tu demandes à Claude de les partager.
      </p>
      <div className="flex gap-2">
        {profile.username && (
          <button type="button" onClick={() => setEditing(false)} className="h-12 flex-1 rounded-xl border border-line text-muted">
            Annuler
          </button>
        )}
        <button type="submit" disabled={pending} className="h-12 flex-[2] rounded-xl bg-accent font-semibold text-bg disabled:opacity-60">
          {pending ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
      <p role="status" className={`text-sm ${state.status === "error" ? "text-warn" : "text-accent"}`}>
        {state.status === "error" ? state.message : null}
      </p>
    </form>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

"use client";

import { useActionState, useState } from "react";
import { inputClass } from "@/components/Field";
import { savePassword, type PasswordState } from "./actions";

export function PasswordForm() {
  const [open, setOpen] = useState(false);
  const [state, submit, pending] = useActionState<PasswordState, FormData>(async (prev, data) => {
    const res = await savePassword(prev, data);
    if (res.status === "saved") setOpen(false);
    return res;
  }, { status: "idle" });

  return (
    <section aria-labelledby="password-title" className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]">
      <h2 id="password-title" className="text-[15px] font-semibold">
        Mot de passe
      </h2>
      {state.status === "saved" && !open && (
        <p role="status" className="text-sm text-good">
          Mot de passe enregistré. Tu peux te connecter avec ton email et ce mot de passe.
        </p>
      )}
      {!open ? (
        <>
          <p className="text-sm text-muted">Pour te connecter sans attendre d&apos;email de connexion.</p>
          <button type="button" onClick={() => setOpen(true)} className="h-12 rounded-xl border border-line font-semibold">
            Choisir ou changer mon mot de passe
          </button>
        </>
      ) : (
        <form action={submit} className="flex flex-col gap-3">
          <label htmlFor="new-password" className="text-sm text-muted">
            Nouveau mot de passe
          </label>
          <input id="new-password" name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="8 caractères minimum" className={inputClass} />
          <label htmlFor="confirm-password" className="text-sm text-muted">
            Confirme-le
          </label>
          <input id="confirm-password" name="confirm" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
          {state.status === "error" && (
            <p role="alert" className="text-sm text-warn">
              {state.message}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpen(false)} className="h-12 rounded-xl border border-line text-muted">
              Annuler
            </button>
            <button type="submit" disabled={pending} className="h-12 rounded-xl bg-accent font-semibold text-bg disabled:opacity-60">
              {pending ? "…" : "Enregistrer"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

"use client";

import { useActionState, useState } from "react";
import { inputClass } from "@/components/Field";
import { buttonClass } from "@/components/ui";
import { savePassword, type PasswordState } from "./actions";

export function PasswordForm() {
  const [open, setOpen] = useState(false);
  const [state, submit, pending] = useActionState<PasswordState, FormData>(async (prev, data) => {
    const res = await savePassword(prev, data);
    if (res.status === "saved") setOpen(false);
    return res;
  }, { status: "idle" });

  return (
    <section aria-labelledby="password-title" className="flex flex-col gap-3 rounded-card bg-surface p-4">
      <h2 id="password-title" className="text-[17px] font-bold">
        Mot de passe
      </h2>
      {state.status === "saved" && !open && (
        <p role="status" className="text-[15px] text-good">
          Mot de passe enregistré. Tu peux te connecter avec ton email et ce mot de passe.
        </p>
      )}
      {!open ? (
        <>
          <p className="text-[15px] text-muted">Pour te connecter sans attendre d&apos;email de connexion.</p>
          <button type="button" onClick={() => setOpen(true)} className={buttonClass.secondary}>
            Choisir ou changer mon mot de passe
          </button>
        </>
      ) : (
        <form action={submit} className="flex flex-col gap-3">
          <label htmlFor="new-password" className="text-[15px] text-muted">
            Nouveau mot de passe
          </label>
          <input id="new-password" name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="8 caractères minimum" className={inputClass} />
          <label htmlFor="confirm-password" className="text-[15px] text-muted">
            Confirme-le
          </label>
          <input id="confirm-password" name="confirm" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
          {state.status === "error" && (
            <p role="alert" className="text-[15px] text-warn">
              {state.message}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpen(false)} className={`${buttonClass.secondary} h-14`}>
              Annuler
            </button>
            <button type="submit" disabled={pending} className={buttonClass.primary}>
              {pending ? "…" : "Enregistrer"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

"use client";

import { useActionState } from "react";
import { sendMagicLink, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="rounded-2xl border border-line bg-surface p-5 text-muted" role="status">
        Lien envoyé à <b className="text-ink">{state.message}</b>. Ouvre-le sur cet appareil pour te connecter.
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm text-muted">
        Ton email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        placeholder="toi@exemple.fr"
        className="h-12 rounded-xl border border-line bg-surface px-4 text-ink placeholder:text-faint focus:border-accent focus:outline-none"
      />
      <button
        type="submit"
        disabled={pending}
        className="h-12 rounded-xl bg-accent font-semibold text-bg disabled:opacity-60"
      >
        {pending ? "Envoi…" : "Recevoir un lien de connexion"}
      </button>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-cardio">
          {state.message}
        </p>
      )}
    </form>
  );
}

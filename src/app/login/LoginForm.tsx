"use client";

import { useActionState } from "react";
import { sendCode, verifyCode, type LoginState } from "./actions";

const input =
  "h-12 rounded-xl border border-line bg-surface px-4 text-ink placeholder:text-faint focus:border-accent focus:outline-none";
const button = "h-12 rounded-xl bg-accent font-semibold text-bg disabled:opacity-60";

export function LoginForm() {
  const [sent, send, sending] = useActionState<LoginState, FormData>(sendCode, { step: "email" });

  if (sent.step === "code" && sent.email) return <CodeForm email={sent.email} />;

  return (
    <form action={send} className="flex flex-col gap-3">
      <label htmlFor="email" className="text-sm text-muted">
        Ton email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={sent.email}
        placeholder="toi@exemple.fr"
        className={input}
      />
      <button type="submit" disabled={sending} className={button}>
        {sending ? "Envoi…" : "Recevoir un lien de connexion"}
      </button>
      {sent.error && (
        <p role="alert" className="text-sm text-cardio">
          {sent.error}
        </p>
      )}
    </form>
  );
}

function CodeForm({ email }: { email: string }) {
  const [state, verify, verifying] = useActionState<LoginState, FormData>(verifyCode, { step: "code", email });

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-2xl border border-line bg-surface p-5 text-muted" role="status">
        Lien envoyé à <b className="text-ink">{email}</b>. Ouvre-le sur cet appareil pour te connecter.
      </p>
      <details className="text-sm text-faint" open={Boolean(state.error)}>
        <summary className="cursor-pointer">J&apos;ai reçu un code</summary>
        <form action={verify} className="mt-3 flex flex-col gap-3">
          <label htmlFor="code" className="text-sm text-muted">
            Code reçu par email
          </label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,10}"
            required
            placeholder="123456"
            className={`${input} font-display text-xl tracking-[0.3em]`}
          />
          <button type="submit" disabled={verifying} className={button}>
            {verifying ? "Vérification…" : "Se connecter"}
          </button>
          {state.error && (
            <p role="alert" className="text-sm text-cardio">
              {state.error}
            </p>
          )}
        </form>
      </details>
      <a href="/login" className="text-center text-sm text-faint underline">
        Changer d&apos;email ou renvoyer un lien
      </a>
    </div>
  );
}

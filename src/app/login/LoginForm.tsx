"use client";

import { useActionState, useState } from "react";
import { passwordAuth, sendCode, verifyCode, type LoginState } from "./actions";

const input =
  "h-12 rounded-xl border border-line bg-surface px-4 text-ink placeholder:text-faint focus:border-accent focus:outline-none";
const button = "h-12 rounded-xl bg-accent font-semibold text-bg disabled:opacity-60";

export function LoginForm() {
  const [view, setView] = useState<"password" | "link">("password");
  return view === "password" ? <PasswordForm onLink={() => setView("link")} /> : <LinkForm onPassword={() => setView("password")} />;
}

function PasswordForm({ onLink }: { onLink: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [state, submit, pending] = useActionState<LoginState, FormData>(passwordAuth, { step: "password" });
  const signup = mode === "signup";

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="grid grid-cols-2 rounded-xl border border-line p-1 text-sm">
        {(["login", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`h-10 rounded-lg ${mode === m ? "bg-surface font-semibold text-ink" : "text-faint"}`}
          >
            {m === "login" ? "Se connecter" : "Créer un compte"}
          </button>
        ))}
      </div>
      <form action={submit} className="flex flex-col gap-3">
        <input type="hidden" name="mode" value={mode} />
        <label htmlFor="email" className="text-sm text-muted">
          Ton email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={state.email}
          placeholder="toi@exemple.fr"
          className={input}
        />
        <label htmlFor="password" className="text-sm text-muted">
          {signup ? "Choisis un mot de passe" : "Mot de passe"}
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete={signup ? "new-password" : "current-password"}
          placeholder={signup ? "8 caractères minimum" : "••••••••"}
          className={input}
        />
        <button type="submit" disabled={pending} className={button}>
          {pending ? "Un instant…" : signup ? "Créer mon compte" : "Se connecter"}
        </button>
        {state.error && (
          <p role="alert" className="text-sm text-warn">
            {state.error}
          </p>
        )}
      </form>
      <button type="button" onClick={onLink} className="text-center text-sm text-faint underline">
        Mot de passe oublié ou pas encore de mot de passe ? Recevoir un lien par email
      </button>
    </div>
  );
}

function LinkForm({ onPassword }: { onPassword: () => void }) {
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
        <p role="alert" className="text-sm text-warn">
          {sent.error}
        </p>
      )}
      <p className="text-xs text-faint">Les emails sont limités à quelques-uns par heure. Une fois connecté, choisis un mot de passe dans Profil.</p>
      <button type="button" onClick={onPassword} className="text-center text-sm text-faint underline">
        Revenir à la connexion par mot de passe
      </button>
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
            <p role="alert" className="text-sm text-warn">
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

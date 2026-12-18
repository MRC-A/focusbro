"use server";

import { cookies, headers } from "next/headers";
import { NEXT_COOKIE, safeNext } from "@/lib/next-path";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  step: "email" | "code" | "password";
  email?: string;
  error?: string;
};

/** Messages lisibles pour les erreurs Supabase les plus courantes. */
function explain(code: string | undefined): string {
  switch (code) {
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Trop d'emails envoyés récemment. Attends quelques minutes avant de réessayer.";
    case "signup_disabled":
    case "otp_disabled":
      return "Les inscriptions par email sont désactivées dans Supabase (Authentication > Sign In / Providers > Email).";
    case "otp_expired":
      return "Code expiré ou incorrect. Vérifie le dernier email reçu ou renvoie un code.";
    case "email_address_invalid":
      return "Cette adresse email est refusée.";
    case "invalid_credentials":
      return "Email ou mot de passe incorrect. Pas encore de mot de passe ? Crée ton compte, ou connecte-toi une fois par lien puis choisis-en un dans Profil.";
    case "user_already_exists":
    case "email_exists":
      return "Ce compte existe déjà. Connecte-toi, ou reçois un lien par email si tu n'as pas encore de mot de passe.";
    case "weak_password":
      return "Mot de passe trop faible : 8 caractères minimum.";
    case "email_not_confirmed":
      return "Email pas encore confirmé. Ouvre le lien reçu, ou demande à Alex de désactiver la confirmation d'email dans Supabase.";
    default:
      return `Envoi impossible (${code ?? "inconnu"}). Réessaie dans une minute.`;
  }
}

/** Vérifie les variables d'environnement, pour un message clair si elles manquent. */
function checkConfig(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!url) return "Configuration : NEXT_PUBLIC_SUPABASE_URL est absente de ce déploiement.";
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url))
    return `Configuration : NEXT_PUBLIC_SUPABASE_URL doit ressembler à https://abcd1234.supabase.co (reçu : ${url.slice(0, 60)}).`;
  if (!key) return "Configuration : NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY est absente de ce déploiement.";
  if (!key.startsWith("sb_publishable_") && !key.startsWith("eyJ"))
    return "Configuration : NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ne ressemble pas à une clé publishable (sb_publishable_…).";
  return null;
}

export async function sendCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = z.email().safeParse(String(formData.get("email") ?? "").trim());
  if (!email.success) return { step: "email", error: "Adresse email invalide." };

  const config = checkConfig();
  if (config) return { step: "email", email: email.data, error: config };

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${origin}/auth/callback` },
  });

  if (error) {
    console.error("signInWithOtp", error.status, error.code, error.message);
    // Sans code : Supabase injoignable (URL fausse, projet en pause…).
    const code = error.code ?? (error.status ? `http_${error.status}` : error.name);
    return { step: "email", email: email.data, error: explain(code) };
  }
  return { step: "code", email: email.data };
}

export async function verifyCode(prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = prev.email ?? "";
  const token = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6,8}$/.test(token)) return { ...prev, error: "Le code contient 6 à 8 chiffres." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) {
    console.error("verifyOtp", error.status, error.code, error.message);
    return { ...prev, error: explain(error.code === "otp_expired" ? "otp_expired" : error.code) };
  }
  return finishLogin();
}

const credentials = z.object({
  email: z.email("Adresse email invalide."),
  password: z.string().min(8, "Mot de passe : 8 caractères minimum.").max(72),
});

async function finishLogin(): Promise<never> {
  const store = await cookies();
  const next = safeNext(store.get(NEXT_COOKIE)?.value);
  store.delete(NEXT_COOKIE);
  redirect(next);
}

/** Connexion ou création de compte par mot de passe : aucun email envoyé, donc aucune limite d'envoi. */
export async function passwordAuth(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const mode = formData.get("mode") === "signup" ? "signup" : "login";
  const parsed = credentials.safeParse({
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  });
  const email = String(formData.get("email") ?? "").trim();
  if (!parsed.success) return { step: "password", email, error: parsed.error.issues[0]?.message };

  const config = checkConfig();
  if (config) return { step: "password", email, error: config };

  const supabase = await createClient();
  if (mode === "signup") {
    const origin = (await headers()).get("origin") ?? "";
    const { data, error } = await supabase.auth.signUp({
      ...parsed.data,
      options: { emailRedirectTo: `${origin}/auth/callback` },
    });
    if (error) {
      console.error("signUp", error.status, error.code, error.message);
      return { step: "password", email, error: explain(error.code) };
    }
    // Compte déjà existant (Supabase masque l'info) : aucune identité créée.
    if (data.user && data.user.identities?.length === 0) return { step: "password", email, error: explain("user_already_exists") };
    if (!data.session) return { step: "password", email, error: explain("email_not_confirmed") };
  } else {
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      console.error("signInWithPassword", error.status, error.code, error.message);
      return { step: "password", email, error: explain(error.code) };
    }
  }
  return finishLogin();
}

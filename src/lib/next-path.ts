/** Cookie qui mémorise la page à rouvrir après connexion (ex. l'écran d'autorisation de Claude). */
export const NEXT_COOKIE = "focusbro-next";

const SELF = "https://focusbro.invalid";

/** N'accepte qu'un chemin interne, pour éviter toute redirection vers un autre site. */
export function safeNext(value: string | undefined | null): string {
  if (!value) return "/";
  try {
    const v = decodeURIComponent(value);
    // On juge l'adresse comme le navigateur la lira : elle doit rester sur le même site.
    return v.startsWith("/") && new URL(v, SELF).origin === SELF ? v : "/";
  } catch {
    return "/";
  }
}

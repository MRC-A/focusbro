/** Cookie qui mémorise la page à rouvrir après connexion (ex. l'écran d'autorisation de Claude). */
export const NEXT_COOKIE = "discipline-next";

/** N'accepte qu'un chemin interne, pour éviter toute redirection vers un autre site. */
export function safeNext(value: string | undefined | null): string {
  if (!value) return "/";
  try {
    const v = decodeURIComponent(value);
    return v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/";
  } catch {
    return "/";
  }
}

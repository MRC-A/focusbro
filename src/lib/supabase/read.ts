/**
 * Lecture ratée : on s'arrête, et la page affiche « Impossible de charger » (error.tsx).
 * Rendre une liste vide ferait croire que tout a été effacé.
 */
export function assertRead(what: string, error: { code?: string; message?: string } | null): void {
  if (!error) return;
  console.error(what, error.code, error.message);
  throw new Error(`Lecture impossible (${what}) : ${error.code ?? "?"} ${error.message ?? ""}`);
}

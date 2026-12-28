/** Ressenti en 4 mots, enregistré sur l'échelle 1-10 de la base (que Claude continue de lire). */
export const EFFORTS = [
  { rpe: 4, label: "Facile" },
  { rpe: 6, label: "Bien" },
  { rpe: 8, label: "Dur" },
  { rpe: 10, label: "À fond" },
] as const;

export const effortOf = (rpe: number | null | undefined) => (rpe ? (EFFORTS.find((e) => rpe <= e.rpe) ?? EFFORTS[3]) : null);

/** « Rowing barre (échauffement) » : une série d'échauffement ne se compare pas et ne fait pas de record. */
export const isWarmup = (name: string) => /[ée]chauff|warm.?up/i.test(name);

/**
 * Clé d'un exercice : sans accents, casse, ni pluriel de matériel, pour que deux façons d'écrire
 * le même mouvement partagent un seul historique (« Tractions » et « Tractions Prise large »).
 */
export function normalizeExerciseName(name: string): string {
  let n = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’']/g, " ")
    .replace(/\s*[-–—]\s*/g, " ")
    .replace(/\bhalteres\b/g, "haltere")
    .replace(/\s+/g, " ")
    .trim();
  // La prise large en pronation est la traction classique ; la prise supination reste à part.
  if (/^tractions?\b/.test(n)) {
    n = n
      .replace(/^tractions?/, "tractions")
      .replace(/\b(a la |en )?(prise large|pronation)\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  return n;
}

/** Propositions quand l'historique est vide ou court. */
export const COMMON_EXERCISES = [
  "Développé couché haltères",
  "Développé couché barre",
  "Développé incliné haltères",
  "Pompes",
  "Pompes diamant",
  "Dips",
  "Tractions",
  "Tractions supination",
  "Rowing barre",
  "Rowing unilatéral haltère",
  "Rowing poitrine appuyée haltères",
  "Développé militaire barre",
  "Développé épaules haltères",
  "Élévations latérales",
  "Oiseau haltères",
  "Curl barre",
  "Curl supination haltères",
  "Curl marteau haltères",
  "Extension triceps haltère",
  "Barre au front",
  "Squat barre",
  "Fentes haltères",
  "Soulevé de terre roumain barre",
  "Hip thrust barre",
  "Mollets debout",
  "Gainage",
  "Gainage latéral",
  "Relevés de jambes",
];

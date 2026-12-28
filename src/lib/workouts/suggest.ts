import { agoLabel, addDays, daysBetween, parisDay, parisToday } from "@/lib/paris";
import { CARDIO_LABELS, type CardioType } from "./schema";

type W = {
  id: string;
  category: "muscu" | "cardio";
  cardio_type: CardioType | null;
  title: string;
  performed_at: string;
};

export type Suggestion =
  | { kind: "repos"; reason: string }
  | { kind: "muscu"; title: string; fromId: string | null; reason: string }
  | { kind: "cardio"; type: CardioType; title: string; reason: string };

/** Sports qu'on lance seul quand on veut : le padel ou le foot dépendent des autres, on ne les propose pas. */
const SOLO: CardioType[] = ["course", "velo", "natation", "marche", "randonnee"];

/**
 * Quoi faire aujourd'hui quand rien n'est prévu, d'après les séances récentes (les plus récentes d'abord).
 * Règles simples et explicables : repos après 3 jours d'affilée, sinon la catégorie la moins récente,
 * et en muscu la séance habituelle qui attend depuis le plus longtemps.
 */
export function suggestToday(workouts: W[], now: Date = new Date()): Suggestion {
  const today = parisToday(now);
  if (workouts.length === 0) return { kind: "muscu", title: "Première séance", fromId: null, reason: "Choisis tes exercices, l'app retient le reste." };

  const days = new Set(workouts.map((w) => parisDay(w.performed_at)));
  if (days.has(today)) return { kind: "repos", reason: "Séance déjà faite aujourd'hui. Récupère." };

  let run = 0;
  while (days.has(addDays(today, -1 - run))) run++;
  if (run >= 3) return { kind: "repos", reason: `${run} jours d'entraînement d'affilée. Une journée de repos te fera progresser.` };

  const lastMuscu = workouts.find((w) => w.category === "muscu");
  const lastCardio = workouts.find((w) => w.category === "cardio");
  const age = (w?: W) => (w ? daysBetween(parisDay(w.performed_at), today) : Infinity);

  const fresh = age(lastMuscu) <= 1;
  if (lastCardio && age(lastCardio) > 1 && (fresh || age(lastCardio) > age(lastMuscu) + 2)) {
    const type = workouts.find((w) => w.cardio_type && SOLO.includes(w.cardio_type))?.cardio_type ?? "course";
    return {
      kind: "cardio",
      type,
      title: `${CARDIO_LABELS[type]} facile`,
      reason: fresh
        ? `Muscu ${agoLabel(lastMuscu!.performed_at, now)} : le haut du corps récupère pendant que tu travailles le cardio.`
        : `Pas de cardio depuis ${age(lastCardio)} jours.`,
    };
  }
  if (age(lastMuscu) < 2) return { kind: "repos", reason: "Muscu hier, cardio dans les deux derniers jours. Repos conseillé." };

  // Séances de muscu habituelles (faites au moins 2 fois en 8 semaines) : celle qui attend depuis le plus longtemps.
  const recent = workouts.filter((w) => w.category === "muscu" && w.title && daysBetween(parisDay(w.performed_at), today) <= 56);
  const byTitle = new Map<string, W[]>();
  for (const w of recent) byTitle.set(w.title.toLowerCase(), [...(byTitle.get(w.title.toLowerCase()) ?? []), w]);
  const usual = [...byTitle.values()].filter((l) => l.length >= 2).sort((a, b) => age(b[0]) - age(a[0]));
  const pick = usual[0]?.[0] ?? recent[0] ?? lastMuscu;
  if (!pick) return { kind: "muscu", title: "Séance muscu", fromId: null, reason: "Tu n'as pas encore enregistré de muscu." };
  return {
    kind: "muscu",
    title: pick.title || "Muscu",
    fromId: pick.id,
    reason: usual.length > 1 ? `Dernière fois ${agoLabel(pick.performed_at, now)}, c'est celle qui attend depuis le plus longtemps.` : `Dernière fois ${agoLabel(pick.performed_at, now)}.`,
  };
}

/** Titre de la semaine, en mots. */
export function weekHeadline(done: number, goal: number): string {
  const left = goal - done;
  if (done === 0) return `${goal} séance${goal > 1 ? "s" : ""} à faire cette semaine`;
  if (left > 1) return `Encore ${left} séances cette semaine`;
  if (left === 1) return "Plus qu'une séance";
  return left === 0 ? "Semaine validée" : `Semaine validée, ${-left} en bonus`;
}

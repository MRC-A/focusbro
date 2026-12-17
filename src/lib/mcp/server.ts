import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { pace } from "@/lib/workouts/advice";
import { bestSet, estimated1RM, formatSet, normalizeExerciseName, setCount, volume } from "@/lib/workouts/compare";
import { nextTimeAdvice } from "@/lib/workouts/advice";
import { getWorkout, listWorkouts, recentMuscu, workoutReport, type Supabase } from "@/lib/workouts/queries";
import { CARDIO_TYPES, workoutInputSchema } from "@/lib/workouts/schema";
import { streakWeeks } from "@/lib/workouts/stats";
import { startOfWeek } from "@/lib/workouts/week";
import type { WorkoutDetail } from "@/lib/workouts/types";
import { friendsFeed, friendsList, weeklyBoard } from "@/lib/friends/queries";

type Ctx = { supabase: Supabase; userId: string; appUrl: string };

const text = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }] });
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function summarize(w: WorkoutDetail) {
  const base = {
    id: w.id,
    categorie: w.category,
    type_cardio: w.cardio_type,
    titre: w.title,
    date: w.performed_at,
    duree_min: w.duration_min,
    rpe: w.rpe,
    notes: w.notes || undefined,
    source: w.source,
    visibilite: w.visibility,
  };
  if (w.category === "cardio") {
    return {
      ...base,
      distance_km: w.distance_km,
      denivele_m: w.elevation_m,
      fc_moy: w.avg_hr,
      allure: pace(w.duration_min, w.distance_km),
    };
  }
  return {
    ...base,
    volume_kg: round(volume(w.exercises), 0),
    series: setCount(w.exercises),
    exercices: w.exercises.map((e) => ({ nom: e.name, series: e.sets.map((s) => ({ reps: s.reps, kg: s.weight_kg })) })),
  };
}

async function report(ctx: Ctx, id: string) {
  const w = await getWorkout(ctx.supabase, id);
  if (!w) return null;
  const comparisons = await workoutReport(ctx.supabase, w);
  return {
    seance: summarize(w),
    comparaison: comparisons.map((c) => ({
      exercice: c.name,
      verdict: c.verdict,
      meilleure_serie: formatSet(c.current),
      precedente: c.previous ? formatSet(c.previous) : null,
      detail: c.detail,
      prochaine_fois: nextTimeAdvice(c),
    })),
    lien: `${ctx.appUrl}/seance/${w.id}`,
  };
}

const setShape = z.object({
  reps: z.number().int().min(0).max(500).describe("Répétitions"),
  kg: z.number().min(0).max(1000).nullish().describe("Charge totale en kg ; vide ou null = poids du corps"),
});

const VISIBILITY = z
  .enum(["amis", "prive"])
  .describe("amis = visible par ses amis dans FocusBro, prive = visible par lui seul. Absent : son réglage par défaut.");

const CARDIO_HELP =
  "course (Run, TrailRun, VirtualRun), velo (Ride, VirtualRide, MountainBikeRide), padel (Padel), foot (Soccer), " +
  "natation (Swim), marche (Walk), randonnee (Hike), autre (tout le reste).";

export function createMcpServer(ctx: Ctx) {
  const server = new McpServer(
    { name: "focusbro", version: "1.0.0" },
    {
      instructions:
        "FocusBro est l'app de suivi sportif de l'utilisateur : séances Muscu (exercices, séries, charges) et Cardio " +
        "(course, padel, foot, vélo…). Les jours de repos ne sont jamais enregistrés. Avant de dire « progrès » ou « recul », " +
        "appuie-toi sur le champ `comparaison` renvoyé par enregistrer_seance ou bilan_seance. Pour importer des sorties Strava, " +
        "lis-les avec le connecteur Strava puis utilise importer_sorties_strava (sans doublon grâce à l'ID Strava).",
    },
  );

  server.registerTool(
    "profil_et_semaine",
    {
      title: "Profil et semaine en cours",
      description: "Profil (taille, poids, objectif hebdo), séances de la semaine en cours (lundi → dimanche), série de semaines à l'objectif, derniers muscu et cardio.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      const { data: profile } = await ctx.supabase
        .from("profiles")
        .select("display_name, height_cm, weight_kg, weekly_goal")
        .eq("id", ctx.userId)
        .maybeSingle();
      const since = new Date(startOfWeek(new Date()).getTime() - 52 * 7 * 86_400_000);
      const workouts = await listWorkouts(ctx.supabase, { userId: ctx.userId, since, limit: 1000 });
      const weekStart = startOfWeek(new Date()).getTime();
      const thisWeek = workouts.filter((w) => new Date(w.performed_at).getTime() >= weekStart);
      const goal = profile?.weekly_goal ?? 4;
      const last = (c: "muscu" | "cardio") => workouts.find((w) => w.category === c);
      return text({
        profil: profile,
        semaine: {
          debut: new Date(weekStart).toISOString(),
          seances: thisWeek.length,
          objectif: goal,
          muscu: thisWeek.filter((w) => w.category === "muscu").length,
          cardio: thisWeek.filter((w) => w.category === "cardio").length,
        },
        semaines_consecutives_a_objectif: streakWeeks(workouts, goal),
        derniere_muscu: last("muscu") ?? null,
        dernier_cardio: last("cardio") ?? null,
      });
    },
  );

  server.registerTool(
    "lister_seances",
    {
      title: "Lister les séances",
      description: "Séances des N derniers jours, les plus récentes d'abord (résumé : catégorie, type, titre, date, durée, distance, RPE).",
      inputSchema: {
        jours: z.number().int().min(1).max(730).default(30).describe("Nombre de jours en arrière"),
        categorie: z.enum(["muscu", "cardio"]).optional(),
        limite: z.number().int().min(1).max(200).default(50),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ jours, categorie, limite }) => {
      const since = new Date(Date.now() - jours * 86_400_000);
      const list = await listWorkouts(ctx.supabase, { userId: ctx.userId, since, category: categorie, limit: limite });
      return text({ nombre: list.length, seances: list });
    },
  );

  server.registerTool(
    "bilan_seance",
    {
      title: "Bilan d'une séance",
      description:
        "Détail complet d'une séance (exercices et séries, ou métriques cardio) et, pour la muscu, la comparaison de chaque exercice avec sa dernière occurrence (progres / stagne / recul / nouveau) et un conseil pour la prochaine fois.",
      inputSchema: { id: z.uuid() },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const r = await report(ctx, id);
      return r ? text(r) : fail("Séance introuvable.");
    },
  );

  server.registerTool(
    "historique_exercice",
    {
      title: "Historique d'un exercice",
      description: "Dernières occurrences d'un exercice de muscu (nom insensible à la casse), avec meilleure série et 1RM estimé (Epley).",
      inputSchema: {
        nom: z.string().min(1).max(80),
        limite: z.number().int().min(1).max(50).default(10),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ nom, limite }) => {
      const key = normalizeExerciseName(nom);
      const workouts = await recentMuscu(ctx.supabase, { userId: ctx.userId, limit: 300 });
      const occurrences = workouts
        .flatMap((w) =>
          w.exercises
            .filter((e) => normalizeExerciseName(e.name) === key)
            .map((e) => {
              const best = bestSet(e.sets);
              const orm = best ? estimated1RM(best) : null;
              return {
                date: w.performed_at,
                seance: w.title,
                series: e.sets.map((s) => ({ reps: s.reps, kg: s.weight_kg })),
                meilleure_serie: formatSet(best),
                un_rm_estime_kg: orm ? round(orm) : null,
              };
            }),
        )
        .slice(0, limite);
      const known = [...new Set(workouts.flatMap((w) => w.exercises.map((e) => e.name)))];
      return text(
        occurrences.length
          ? { exercice: nom, occurrences }
          : { exercice: nom, occurrences: [], exercices_connus: known.slice(0, 60) },
      );
    },
  );

  server.registerTool(
    "enregistrer_seance",
    {
      title: "Enregistrer une séance",
      description:
        "Enregistre une séance terminée. Muscu : `exercices` avec leurs séries (reps, kg total ; kg vide = poids du corps). " +
        `Cardio : \`type_cardio\` obligatoire parmi ${CARDIO_HELP} ` +
        "Renvoie la séance enregistrée et, pour la muscu, la comparaison avec la dernière fois. Ne jamais enregistrer un jour de repos.",
      inputSchema: {
        categorie: z.enum(["muscu", "cardio"]),
        type_cardio: z.enum(CARDIO_TYPES).optional(),
        titre: z.string().max(120).optional().describe("Ex. : Dos et triceps, Footing facile, Match au club"),
        date: z.iso.datetime({ offset: true }).optional().describe("Début de la séance (ISO 8601 avec fuseau). Par défaut : maintenant."),
        duree_min: z.number().int().min(0).max(1440).optional(),
        distance_km: z.number().min(0).max(1000).optional(),
        denivele_m: z.number().int().min(0).max(20000).optional(),
        fc_moy: z.number().int().min(30).max(250).optional(),
        rpe: z.number().int().min(1).max(10).optional().describe("Intensité ressentie de 1 à 10"),
        notes: z.string().max(4000).optional(),
        visibilite: VISIBILITY.optional(),
        exercices: z
          .array(z.object({ nom: z.string().min(1).max(80), series: z.array(setShape).min(1).max(50) }))
          .max(30)
          .optional(),
      },
    },
    async (a) => {
      const parsed = workoutInputSchema.safeParse({
        category: a.categorie,
        cardio_type: a.type_cardio,
        title: a.titre,
        performed_at: a.date,
        duration_min: a.duree_min,
        distance_km: a.distance_km,
        elevation_m: a.denivele_m,
        avg_hr: a.fc_moy,
        rpe: a.rpe,
        notes: a.notes,
        visibility: a.visibilite,
        source: "claude",
        exercises: a.exercices?.map((e) => ({ name: e.nom, sets: e.series.map((s) => ({ reps: s.reps, weight_kg: s.kg ?? null })) })) ?? [],
      });
      if (!parsed.success) {
        const i = parsed.error.issues[0];
        return fail(`Séance invalide (${i?.path.join(".") || "?"}) : ${i?.message}`);
      }
      if (parsed.data.category === "muscu" && parsed.data.exercises.length === 0) {
        return fail("Une séance muscu doit contenir au moins un exercice avec une série.");
      }
      const { data: id, error } = await ctx.supabase.rpc("save_workout", { payload: parsed.data });
      if (error || !id) return fail(`Enregistrement impossible : ${error?.message ?? "erreur inconnue"}`);
      return text({ enregistree: true, ...(await report(ctx, id)) });
    },
  );

  server.registerTool(
    "importer_sorties_strava",
    {
      title: "Importer des sorties Strava",
      description:
        "Ajoute des activités lues avec le connecteur Strava comme séances Cardio. L'ID Strava évite les doublons : une activité déjà importée est mise à jour, pas dupliquée. " +
        `Correspondance des sports Strava : ${CARDIO_HELP} Les séances de musculation Strava ne passent pas par ici : utilise enregistrer_seance avec le détail des séries.`,
      inputSchema: {
        sorties: z
          .array(
            z.object({
              strava_id: z.union([z.string(), z.number()]).transform(String),
              type_cardio: z.enum(CARDIO_TYPES),
              titre: z.string().max(120).optional(),
              date: z.iso.datetime({ offset: true }),
              duree_min: z.number().min(0).max(1440).describe("Temps de déplacement en minutes"),
              distance_km: z.number().min(0).max(1000).optional(),
              denivele_m: z.number().min(0).max(20000).optional(),
              fc_moy: z.number().min(30).max(250).optional(),
              rpe: z.number().int().min(1).max(10).optional(),
              notes: z.string().max(4000).optional(),
            }),
          )
          .min(1)
          .max(50),
        visibilite: VISIBILITY.optional().describe(
          "Absent : les sorties restent privées (et une sortie déjà importée garde sa visibilité). « amis » seulement si l'utilisateur le demande.",
        ),
      },
    },
    async ({ sorties, visibilite }) => {
      const ids = sorties.map((s) => s.strava_id);
      const { data: existing } = await ctx.supabase
        .from("workouts")
        .select("external_id")
        .eq("user_id", ctx.userId)
        .eq("source", "strava")
        .in("external_id", ids);
      const known = new Set((existing ?? []).map((e) => e.external_id));
      const results = [];
      for (const s of sorties) {
        const payload = {
          category: "cardio" as const,
          cardio_type: s.type_cardio,
          title: s.titre,
          performed_at: s.date,
          duration_min: Math.round(s.duree_min),
          distance_km: s.distance_km,
          elevation_m: s.denivele_m === undefined ? undefined : Math.round(s.denivele_m),
          avg_hr: s.fc_moy === undefined ? undefined : Math.round(s.fc_moy),
          rpe: s.rpe,
          notes: s.notes,
          source: "strava" as const,
          external_id: s.strava_id,
          visibility: visibilite,
        };
        const parsed = workoutInputSchema.safeParse(payload);
        if (!parsed.success) {
          results.push({ strava_id: s.strava_id, statut: "refusee", raison: parsed.error.issues[0]?.message });
          continue;
        }
        const { data: id, error } = await ctx.supabase.rpc("save_workout", { payload: parsed.data });
        results.push(
          error
            ? { strava_id: s.strava_id, statut: "erreur", raison: error.message }
            : { strava_id: s.strava_id, statut: known.has(s.strava_id) ? "mise_a_jour" : "ajoutee", id },
        );
      }
      return text({
        ajoutees: results.filter((r) => r.statut === "ajoutee").length,
        mises_a_jour: results.filter((r) => r.statut === "mise_a_jour").length,
        erreurs: results.filter((r) => r.statut === "erreur" || r.statut === "refusee").length,
        details: results,
      });
    },
  );

  server.registerTool(
    "amis_et_classement",
    {
      title: "Amis et classement",
      description:
        "Classement de régularité de la semaine (nombre de séances de l'utilisateur et de ses amis), demandes d'amis en attente et séances partagées par ses amis ces 7 derniers jours.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      const friendsP = friendsList(ctx.supabase);
      const [friends, board, feed] = await Promise.all([
        friendsP,
        weeklyBoard(ctx.supabase, startOfWeek(new Date())),
        friendsFeed(ctx.supabase, { userId: ctx.userId, friends: friendsP, days: 7, limit: 30 }),
      ]);
      return text({
        classement_semaine: board.map((r) => ({ nom: r.is_me ? "moi" : r.display_name || r.username, seances: r.sessions })),
        demandes_recues: friends.filter((f) => f.status === "en_attente" && !f.requested_by_me).map((f) => f.display_name),
        seances_amis: feed.map((w) => ({
          ami: w.author,
          categorie: w.category,
          type_cardio: w.cardio_type,
          titre: w.title,
          date: w.performed_at,
          duree_min: w.duration_min,
          distance_km: w.distance_km,
          bravos: w.kudos,
        })),
        lien: `${ctx.appUrl}/amis`,
      });
    },
  );

  server.registerTool(
    "supprimer_seance",
    {
      title: "Supprimer une séance",
      description: "Supprime définitivement une séance (et ses exercices). Demande confirmation à l'utilisateur avant.",
      inputSchema: { id: z.uuid() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      const { data, error } = await ctx.supabase
        .from("workouts")
        .delete()
        .eq("id", id)
        .eq("user_id", ctx.userId)
        .select("id, title, performed_at");
      if (error) return fail(`Suppression impossible : ${error.message}`);
      return data?.length ? text({ supprimee: data[0] }) : fail("Séance introuvable.");
    },
  );

  return server;
}

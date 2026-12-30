import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { pace } from "@/lib/workouts/advice";
import { bestSet, estimated1RM, formatSet, normalizeExerciseName, setCount, volume } from "@/lib/workouts/compare";
import { nextTimeAdvice } from "@/lib/workouts/advice";
import { getWorkout, listWorkouts, recentMuscu, workoutReport, type Supabase } from "@/lib/workouts/queries";
import { CARDIO_TYPES, workoutInputSchema } from "@/lib/workouts/schema";
import { LOAD_TYPES, describeEquipment, equipmentSchema, feasibleLoads, loadTypeOf, parseEquipment } from "@/lib/workouts/loads";
import { flat10kMinutes } from "@/lib/workouts/run-score";
import { streakWeeks } from "@/lib/workouts/stats";
import { startOfWeek } from "@/lib/workouts/week";
import type { WorkoutDetail } from "@/lib/workouts/types";
import { globalFeed, leaderboard, publicProfiles } from "@/lib/community/queries";
import { BOARD_METRICS, BOARD_PERIODS, formatMetric, metricValue, periodStart, sortBoard } from "@/lib/community/ranking";
import { parisToday } from "@/lib/paris";
import { planInputSchema, planRow, upcomingPlans, type Plan } from "@/lib/workouts/plans";

type Ctx = { supabase: Supabase; userId: string; appUrl: string };

const text = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 1) }] });
const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function summarize(w: WorkoutDetail) {
  const flat10k = flat10kMinutes(w);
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
  };
  if (w.category === "cardio") {
    return {
      ...base,
      distance_km: w.distance_km,
      denivele_m: w.elevation_m,
      fc_moy: w.avg_hr,
      allure: pace(w.duration_min, w.distance_km),
      equivalent_10km_plat_min: flat10k === null ? undefined : round(flat10k, 0),
    };
  }
  return {
    ...base,
    volume_kg: round(volume(w.exercises), 0),
    series: setCount(w.exercises),
    exercices: w.exercises.map((e) => ({ nom: e.name, type_charge: e.load_type ?? undefined, series: e.sets.map((s) => ({ reps: s.reps, kg: s.weight_kg })) })),
  };
}

async function report(ctx: Ctx, id: string) {
  const w = await getWorkout(ctx.supabase, id);
  if (!w) return null;
  const [comparisons, { data: profile }] = await Promise.all([
    workoutReport(ctx.supabase, w),
    ctx.supabase.from("profiles").select("equipment").eq("id", ctx.userId).maybeSingle(),
  ]);
  const equipment = parseEquipment(profile?.equipment);
  const byName = new Map(w.exercises.map((e) => [e.name, e]));
  return {
    seance: summarize(w),
    comparaison: comparisons.map((c) => ({
      exercice: c.name,
      verdict: c.verdict,
      meilleure_serie: formatSet(c.current),
      precedente: c.previous ? formatSet(c.previous) : null,
      detail: c.detail,
      record: c.record || undefined,
      prochaine_fois: nextTimeAdvice(c, { sets: byName.get(c.name)?.sets, loadType: loadTypeOf(byName.get(c.name) ?? c), equipment }),
    })),
    lien: `${ctx.appUrl}/seance/${w.id}`,
  };
}

const setShape = z.object({
  reps: z.number().int().min(0).max(500).describe("Répétitions"),
  kg: z.number().min(0).max(1000).nullish().describe("Charge totale en kg ; vide ou null = poids du corps"),
});

const loadTypeShape = z
  .enum(LOAD_TYPES)
  .optional()
  .describe("barre (kg = total avec la barre), halteres (kg = par haltère), pdc (kg = lest éventuel), temps (gainage… : reps = secondes tenues), autre (machine, poulie…)");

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
        "lis-les avec le connecteur Strava puis utilise importer_sorties_strava (sans doublon grâce à l'ID Strava). " +
        "Strava ne sert qu'à remplir les métriques de FocusBro : date, sport, durée, distance et dénivelé positif (l'allure et le score de course en découlent). " +
        "Pour comparer des courses différentes, utilise `equivalent_10km_plat_min` de bilan_seance : temps estimé sur 10 km plat à effort égal, en minutes, plus bas = mieux, à partir de 3 km. C'est une estimation, à une ou deux minutes près. " +
        "Si l'utilisateur envoie une capture d'écran d'un récap (Strava ou autre), lis-y ces valeurs, montre-les-lui, puis utilise enregistrer_seance. " +
        "Pour préparer une séance à l'avance, regarde d'abord l'historique (historique_exercice, lister_seances) et le matériel (profil_et_semaine → materiel), " +
        "ne propose que des charges faisables avec ses disques, propose la séance à l'utilisateur, " +
        "puis enregistre-la avec preparer_seance : elle apparaît sur l'accueil de l'app et il la lance avec le formulaire pré-rempli. " +
        "Une séance prévue n'est pas une séance faite : ne l'enregistre jamais avec enregistrer_seance.",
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
        .select("display_name, height_cm, weight_kg, weekly_goal, equipment")
        .eq("id", ctx.userId)
        .maybeSingle();
      const since = new Date(startOfWeek(new Date()).getTime() - 52 * 7 * 86_400_000);
      const workouts = await listWorkouts(ctx.supabase, { userId: ctx.userId, since, limit: 1000 });
      const weekStart = startOfWeek(new Date()).getTime();
      const thisWeek = workouts.filter((w) => new Date(w.performed_at).getTime() >= weekStart);
      const goal = profile?.weekly_goal ?? 4;
      const last = (c: "muscu" | "cardio") => workouts.find((w) => w.category === c);
      const equipment = parseEquipment(profile?.equipment);
      return text({
        profil: profile
          ? {
              display_name: profile.display_name,
              height_cm: profile.height_cm,
              weight_kg: profile.weight_kg,
              weekly_goal: profile.weekly_goal,
            }
          : null,
        materiel: equipment
          ? {
              ...equipment,
              resume: describeEquipment(equipment),
              regle:
                "Barre : total = barre + 2 × disques d'un côté (la moitié du stock par côté). Haltères : charge par haltère = poignée + 2 × disques d'un côté, la paire se partageant le stock (un quart par côté). Ne propose que des charges faisables et donne le chargement par côté.",
            }
          : null,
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
      description: "Séances des N derniers jours, les plus récentes d'abord (résumé : catégorie, type, titre, date, durée, distance, dénivelé, RPE).",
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
        "Détail complet d'une séance (exercices et séries, ou métriques cardio) et, pour la muscu, la comparaison de chaque exercice avec sa dernière occurrence (progres / stagne = niveau tenu / recul / nouveau, plus `record`) et une cible pour la prochaine fois. Le verdict juge le niveau, pas la quantité : une série de moins à charge et reps égales n'est pas un recul. Les échauffements ne sont pas comparés.",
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
        exercices: z
          .array(z.object({ nom: z.string().min(1).max(80), type_charge: loadTypeShape, series: z.array(setShape).min(1).max(50) }))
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
        source: "claude",
        exercises:
          a.exercices?.map((e) => ({
            name: e.nom,
            load_type: e.type_charge,
            sets: e.series.map((s) => ({ reps: s.reps, weight_kg: s.kg ?? null })),
          })) ?? [],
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
      // La séance est enregistrée : un bilan illisible ne doit pas passer pour un échec, sinon Claude la renverrait.
      const bilan = await report(ctx, id).catch(() => ({ id, bilan: "indisponible pour l'instant, ne renvoie pas la séance" }));
      return text({ enregistree: true, ...bilan });
    },
  );

  server.registerTool(
    "importer_sorties_strava",
    {
      title: "Importer des sorties Strava",
      description:
        "Ajoute des activités lues avec le connecteur Strava comme séances Cardio. Seules la date, le sport, la durée, la distance et le dénivelé positif sont gardés : n'envoie rien d'autre. Donne toujours le dénivelé des courses, il sert au score. L'ID Strava évite les doublons : une activité déjà importée voit ces valeurs mises à jour, sans toucher au titre, aux notes ni au ressenti. " +
        `Correspondance des sports Strava : ${CARDIO_HELP} Les séances de musculation Strava ne passent pas par ici : utilise enregistrer_seance avec le détail des séries.`,
      inputSchema: {
        sorties: z
          .array(
            z.object({
              strava_id: z.union([z.string(), z.number()]).transform(String),
              type_cardio: z.enum(CARDIO_TYPES),
              date: z.iso.datetime({ offset: true }),
              duree_min: z.number().min(0).max(1440).describe("Temps de déplacement en minutes"),
              distance_km: z.number().min(0).max(1000).optional(),
              denivele_m: z.number().min(0).max(20000).optional().describe("Dénivelé positif en mètres (elevation_gain)"),
            }),
          )
          .min(1)
          .max(50),
      },
    },
    async ({ sorties }) => {
      const ids = sorties.map((s) => s.strava_id);
      const { data: existing, error: readError } = await ctx.supabase
        .from("workouts")
        .select("id, external_id")
        .eq("user_id", ctx.userId)
        .eq("source", "strava")
        .in("external_id", ids);
      if (readError) return fail(`Import impossible : ${readError.message}`);
      const known = new Map((existing ?? []).map((e) => [e.external_id, e.id]));
      const results = [];
      for (const s of sorties) {
        const payload = {
          category: "cardio" as const,
          cardio_type: s.type_cardio,
          performed_at: s.date,
          duration_min: Math.round(s.duree_min),
          distance_km: s.distance_km,
          elevation_m: s.denivele_m === undefined ? undefined : Math.round(s.denivele_m),
          source: "strava" as const,
          external_id: s.strava_id,
        };
        const parsed = workoutInputSchema.safeParse(payload);
        if (!parsed.success) {
          results.push({ strava_id: s.strava_id, statut: "refusee", raison: parsed.error.issues[0]?.message });
          continue;
        }
        // Déjà importée : on ne change que les valeurs reçues, save_workout effacerait titre, notes et ressenti.
        const knownId = known.get(s.strava_id);
        const { cardio_type, performed_at, duration_min, distance_km, elevation_m } = payload;
        const { data: id, error } = knownId
          ? {
              data: knownId,
              error: (await ctx.supabase
                .from("workouts")
                .update({ cardio_type, performed_at, duration_min, ...(distance_km !== undefined && { distance_km }), ...(elevation_m !== undefined && { elevation_m }) })
                .eq("id", knownId)
                .eq("user_id", ctx.userId)).error,
            }
          : await ctx.supabase.rpc("save_workout", { payload: parsed.data });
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
    "classement",
    {
      title: "Classement global",
      description:
        "Classement de tous les utilisateurs FocusBro sur la semaine, le mois ou l'année. Mesure principale : la régularité " +
        "(jours actifs) ; variantes : séances, temps, kilomètres, tonnage muscu. Inclut les séances des autres ces 7 derniers jours.",
      inputSchema: {
        periode: z.enum(BOARD_PERIODS.map((p) => p.id) as ["semaine", "mois", "annee"]).default("semaine"),
        mesure: z.enum(BOARD_METRICS.map((m) => m.id) as ["regularite", "seances", "temps", "km", "tonnage"]).default("regularite"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ periode, mesure }) => {
      const [rows, feed] = await Promise.all([
        leaderboard(ctx.supabase, periodStart(periode)),
        globalFeed(ctx.supabase, { userId: ctx.userId, people: publicProfiles(ctx.supabase), days: 7, limit: 30 }),
      ]);
      return text({
        periode,
        mesure,
        classement: sortBoard(rows, mesure).map((r, i) => ({
          rang: i + 1,
          nom: r.is_me ? "moi" : r.username || r.display_name || "Anonyme",
          valeur: formatMetric(metricValue(r, mesure), mesure),
          jours_actifs: r.active_days,
          seances: r.sessions,
        })),
        seances_des_autres: feed.map((w) => ({
          qui: w.author,
          categorie: w.category,
          type_cardio: w.cardio_type,
          titre: w.title,
          date: w.performed_at,
          duree_min: w.duration_min,
          distance_km: w.distance_km,
          bravos: w.kudos,
        })),
        lien: `${ctx.appUrl}/classement`,
      });
    },
  );

  const planSummary = (p: Plan) => ({
    id: p.id,
    date_prevue: p.planned_for,
    categorie: p.category,
    type_cardio: p.cardio_type,
    titre: p.title,
    duree_min: p.duration_min,
    distance_km: p.distance_km,
    notes: p.notes || undefined,
    exercices: p.category === "muscu" ? p.exercises.map((e) => ({ nom: e.name, notes: e.notes, type_charge: e.load_type ?? undefined, series: e.sets.map((s) => ({ reps: s.reps, kg: s.weight_kg })) })) : undefined,
    lien: `${ctx.appUrl}/seance/nouvelle/${p.category}?plan=${p.id}`,
  });

  server.registerTool(
    "preparer_seance",
    {
      title: "Préparer une séance à l'avance",
      description:
        "Enregistre une séance PRÉVUE (pas encore faite). Elle s'affiche sur l'accueil de FocusBro avec un bouton Commencer qui ouvre le formulaire pré-rempli ; " +
        "quand l'utilisateur l'enregistre, elle devient une vraie séance. Elle ne compte ni dans les stats ni dans le calendrier, et les autres utilisateurs ne la voient pas. " +
        "Muscu : `exercices` avec les séries cibles (reps, kg total ; kg vide = poids du corps) et, en `notes` d'exercice, le chargement par côté ou une consigne. " +
        `Cardio : \`type_cardio\` obligatoire parmi ${CARDIO_HELP} avec durée / distance cibles et le détail (ex. fractionné) dans \`notes\`. ` +
        "Passe `id` pour modifier une séance prévue existante au lieu d'en créer une.",
      inputSchema: {
        id: z.uuid().optional().describe("Séance prévue à modifier (sinon création)"),
        date: z.iso.date().describe("Jour prévu, AAAA-MM-JJ (heure de Paris)"),
        categorie: z.enum(["muscu", "cardio"]),
        type_cardio: z.enum(CARDIO_TYPES).optional(),
        titre: z.string().max(120).optional().describe("Ex. : Haut du corps, Fractionné 6 × 400 m"),
        duree_min: z.number().int().min(0).max(1440).optional(),
        distance_km: z.number().min(0).max(1000).optional(),
        notes: z.string().max(4000).optional().describe("Consignes générales : échauffement, repos, allure…"),
        exercices: z
          .array(
            z.object({
              nom: z.string().min(1).max(80),
              notes: z.string().max(1000).optional().describe("Ex. : 2 × 5 kg + 1 kg par côté, repos 2 min"),
              type_charge: loadTypeShape,
              series: z.array(setShape).min(1).max(50),
            }),
          )
          .max(30)
          .optional(),
      },
    },
    async (a) => {
      const parsed = planInputSchema.safeParse({
        category: a.categorie,
        cardio_type: a.type_cardio,
        title: a.titre,
        planned_for: a.date,
        duration_min: a.duree_min,
        distance_km: a.distance_km,
        notes: a.notes,
        exercises: a.exercices?.map((e) => ({ name: e.nom, notes: e.notes, load_type: e.type_charge, sets: e.series.map((s) => ({ reps: s.reps, weight_kg: s.kg ?? null })) })),
      });
      if (!parsed.success) {
        const i = parsed.error.issues[0];
        return fail(`Séance prévue invalide (${i?.path.join(".") || "?"}) : ${i?.message}`);
      }
      const row = planRow(parsed.data);
      const query = a.id
        ? ctx.supabase.from("planned_workouts").update(row).eq("id", a.id).eq("user_id", ctx.userId).select("id")
        : ctx.supabase.from("planned_workouts").insert({ ...row, user_id: ctx.userId }).select("id");
      const { data, error } = await query;
      if (error) return fail(`Enregistrement impossible : ${error.message}`);
      if (!data?.length) return fail("Séance prévue introuvable.");
      const id = data[0].id;
      return text({
        preparee: true,
        id,
        date_prevue: row.planned_for,
        lien: `${ctx.appUrl}/seance/nouvelle/${row.category}?plan=${id}`,
        accueil: ctx.appUrl,
      });
    },
  );

  server.registerTool(
    "seances_prevues",
    {
      title: "Séances prévues",
      description: "Séances préparées à l'avance et pas encore faites (jusqu'à 3 jours de retard), les plus proches d'abord.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      const plans = await upcomingPlans(ctx.supabase, { userId: ctx.userId, limit: 30 });
      return text({ aujourd_hui: parisToday(), nombre: plans.length, seances_prevues: plans.map(planSummary) });
    },
  );

  server.registerTool(
    "supprimer_seance_prevue",
    {
      title: "Supprimer une séance prévue",
      description: "Retire une séance prévue (pas une séance faite). Demande confirmation à l'utilisateur avant.",
      inputSchema: { id: z.uuid() },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      const { data, error } = await ctx.supabase
        .from("planned_workouts")
        .delete()
        .eq("id", id)
        .eq("user_id", ctx.userId)
        .select("id, title, planned_for");
      if (error) return fail(`Suppression impossible : ${error.message}`);
      return data?.length ? text({ supprimee: data[0] }) : fail("Séance prévue introuvable.");
    },
  );

  server.registerTool(
    "enregistrer_materiel",
    {
      title: "Enregistrer le matériel",
      description:
        "Enregistre (en remplaçant l'ancien) le matériel de musculation de l'utilisateur : poids de la barre à vide, d'un haltère à vide, " +
        "et la liste des disques avec leur nombre TOTAL (tous côtés confondus, ex. 4 disques de 10 kg). " +
        "L'app s'en sert pour ne proposer que des charges faisables et afficher le chargement par côté. Montre le matériel à l'utilisateur avant de l'enregistrer.",
      inputSchema: {
        barre_kg: z.number().min(0).max(50).nullable().describe("Barre à vide en kg ; null si pas de barre"),
        haltere_kg: z.number().min(0).max(30).nullable().describe("Un haltère à vide (poignée) en kg ; null si pas d'haltères"),
        disques: z
          .array(z.object({ kg: z.number().positive().max(50), nombre: z.number().int().min(1).max(40) }))
          .min(1)
          .max(12),
      },
      annotations: { idempotentHint: true },
    },
    async ({ barre_kg, haltere_kg, disques }) => {
      const parsed = equipmentSchema.safeParse({
        bar_kg: barre_kg,
        dumbbell_kg: haltere_kg,
        plates: disques.map((d) => ({ kg: d.kg, count: d.nombre })).sort((a, b) => b.kg - a.kg),
      });
      if (!parsed.success) return fail(`Matériel invalide : ${parsed.error.issues[0]?.message}`);
      const { error } = await ctx.supabase.from("profiles").update({ equipment: parsed.data }).eq("id", ctx.userId);
      if (error) return fail(`Enregistrement impossible : ${error.message}`);
      const range = (t: "barre" | "halteres") => {
        const l = feasibleLoads(parsed.data, t);
        return l && l.length ? `${l[0]} à ${l.at(-1)} kg (${l.length} charges possibles)` : null;
      };
      return text({
        enregistre: true,
        materiel: describeEquipment(parsed.data),
        charges_barre: parsed.data.bar_kg !== null ? range("barre") : null,
        charges_par_haltere: parsed.data.dumbbell_kg !== null ? range("halteres") : null,
        lien: `${ctx.appUrl}/profil`,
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

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SubHeader } from "@/components/BackButton";
import { KudosButton } from "@/components/KudosButton";
import { buttonClass } from "@/components/ui";
import { formatMinutes, workoutLabel } from "@/components/WorkoutList";
import { kudosFor, nameOf, publicProfiles } from "@/lib/community/queries";
import { kudosSentence } from "@/lib/community/wall";
import { effortOf } from "@/lib/effort";
import { formatDay, formatNumber, formatShortDay } from "@/lib/format";
import { createClient, getUserId } from "@/lib/supabase/server";
import { nextTimeAdvice, pace, speed } from "@/lib/workouts/advice";
import { fmt, formatSets, setCount, volume, type Verdict } from "@/lib/workouts/compare";
import { loadTypeOf, parseEquipment } from "@/lib/workouts/loads";
import { getWorkout, listWorkouts, workoutReport } from "@/lib/workouts/queries";
import { isScorable, neighbours, rankRuns } from "@/lib/workouts/run-score";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import { deleteWorkout } from "../actions";

const VERDICT: Record<Verdict, { label: string; className: string }> = {
  progres: { label: "Progrès", className: "bg-good/15 text-good" },
  stagne: { label: "Tenu", className: "bg-raised text-muted" },
  recul: { label: "En dessous", className: "bg-warn/15 text-warn" },
  nouveau: { label: "Première fois", className: "bg-raised text-muted" },
};

const SOURCE: Record<string, string> = { manuel: "Saisie dans l'app", claude: "Envoyée par Claude", strava: "Importée de Strava" };

/** La séance résumée en une phrase, sans enjoliver. */
function headline(verdicts: Verdict[], records: number): string {
  const n = (v: Verdict) => verdicts.filter((x) => x === v).length;
  const [up, same, down, fresh] = [n("progres"), n("stagne"), n("recul"), n("nouveau")];
  if (up + same + down === 0) return fresh > 0 ? "Point de départ posé" : "Séance enregistrée";
  const parts = [up && `${up} progrès`, same && `${same} tenu${same > 1 ? "s" : ""}`, down && `${down} en dessous`].filter(Boolean).join(", ");
  return records > 0 ? `${parts}, dont ${records} record${records > 1 ? "s" : ""}` : parts;
}

export default async function WorkoutPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nouvelle?: string; de?: string }> }) {
  const [{ id }, { nouvelle, de }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const [w, kudos, people, { data: me }] = await Promise.all([
    getWorkout(supabase, id),
    kudosFor(supabase, id),
    publicProfiles(supabase),
    supabase.from("profiles").select("equipment").eq("id", userId).maybeSingle(),
  ]);
  if (!w) notFound();

  const mine = w.user_id === userId;
  const isMuscu = w.category === "muscu";
  const report = await workoutReport(supabase, w);
  const equipment = mine ? parseEquipment(me?.equipment) : null;
  // Équivalent 10 km plat : visible par l'auteur seulement.
  const scorable = mine && isScorable(w);
  const ranked = scorable && w.elevation_m !== null ? rankRuns(await listWorkouts(supabase, { userId, category: "cardio", limit: 1000 })) : [];
  const rank = ranked.findIndex((r) => r.id === w.id);
  const effort = effortOf(w.rpe);
  const author = mine ? null : nameOf(people, w.user_id);
  const type = CARDIO_LABELS[w.cardio_type ?? "autre"];

  const facts = (
    isMuscu
      ? [
          ["Durée", w.duration_min && formatMinutes(w.duration_min)],
          ["Séries", String(setCount(w.exercises))],
          ["Soulevé", volume(w.exercises) > 0 && `${formatNumber(Math.round(volume(w.exercises)))} kg`],
          ["Ressenti", effort?.label],
        ]
      : [
          ["Durée", w.duration_min && formatMinutes(w.duration_min)],
          ["Distance", w.distance_km && `${fmt(w.distance_km)} km`],
          [w.cardio_type === "velo" ? "Vitesse" : "Allure", w.cardio_type === "velo" ? speed(w.duration_min, w.distance_km) : pace(w.duration_min, w.distance_km)],
          ["Dénivelé", w.elevation_m && `${w.elevation_m} m`],
          ["FC moyenne", w.avg_hr && `${w.avg_hr} bpm`],
          ["Ressenti", effort?.label],
        ]
  ).filter((f): f is [string, string] => Boolean(f[1]));

  return (
    <div className="flex flex-col gap-6">
      <SubHeader
        href={de === "mur" ? "/classement/mur" : mine ? "/historique" : "/classement"}
        title={workoutLabel(w)}
        sub={[author, !isMuscu && w.title && type, formatDay(w.performed_at)].filter(Boolean).join(" · ")}
        action={
          mine && (
            <Link href={`/seance/${w.id}/modifier`} className="press flex h-11 items-center px-1 text-[15px] font-semibold text-muted">
              Corriger
            </Link>
          )
        }
      />

      <section aria-label="Résumé" className={nouvelle ? "animate-rise" : undefined}>
        {nouvelle && (
          <p role="status" className="mb-1 font-semibold text-good">
            Séance enregistrée
          </p>
        )}
        {isMuscu && (
          <p className="font-display mb-4 text-[28px] font-extrabold leading-[1.1] tracking-[-0.015em] text-balance">
            {headline(report.map((c) => c.verdict), report.filter((c) => c.record).length)}
          </p>
        )}
        <dl className={`grid gap-x-4 gap-y-4 ${isMuscu ? "grid-cols-4" : "grid-cols-2"}`}>
          {facts.map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="text-sm text-faint">{label}</dt>
              <dd className={`font-extrabold leading-tight tabular-nums ${isMuscu ? "text-[17px]" : "font-display text-[28px]"}`}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {rank >= 0 && (
        <section aria-labelledby="score-title" className="rounded-card bg-surface p-4">
          <h2 id="score-title" className="text-[15px] text-muted">
            Équivalent 10 km plat, estimation
          </h2>
          <p className="font-display text-[34px] font-extrabold leading-tight tabular-nums text-cardio">{Math.round(ranked[rank].flat10k)} min</p>
          {ranked.length > 1 && (
            <p className="text-[15px] text-muted">
              {rank === 0 ? "Ta meilleure course" : `Ta ${rank + 1}e meilleure course`} sur {ranked.length}
            </p>
          )}
          {ranked.length > 1 && (
            <ol aria-label="Tes courses les plus proches" className="mt-3">
              {neighbours(ranked, w.id).map((r) => (
                <li key={r.id} aria-current={r.id === w.id || undefined} className="border-t border-raised">
                  <Link href={`/seance/${r.id}`} className={`press flex min-h-14 items-center gap-3 py-2 ${r.id === w.id ? "text-cardio" : ""}`}>
                    <span className={`w-5 shrink-0 text-center font-extrabold tabular-nums ${r.id === w.id ? "" : "text-faint"}`}>{r.rank}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{[`${formatNumber(r.distance_km!)} km`, r.elevation_m! > 0 && `${r.elevation_m} m D+`].filter(Boolean).join(" · ")}</span>
                      <span className="block truncate text-sm text-faint">
                        {formatShortDay(r.performed_at)} · {pace(r.duration_min, r.distance_km)}
                      </span>
                    </span>
                    <span className="whitespace-nowrap font-display text-[19px] font-extrabold tabular-nums">{Math.round(r.flat10k)} min</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {scorable && w.elevation_m === null && (
        <Link href={`/seance/${w.id}/modifier`} className="press rounded-card bg-surface p-4 text-[15px] text-muted">
          <b className="font-semibold text-ink">Ajoute le dénivelé</b> pour comparer cette course aux autres.
        </Link>
      )}

      {isMuscu && (
        <ul className="flex flex-col">
          {w.exercises.map((e, i) => {
            const c = report.find((r) => r.name === e.name);
            const loadType = loadTypeOf(e);
            return (
              <li key={i} className="border-t border-surface py-4 first:border-t-0 first:pt-0">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-bold leading-snug">{e.name}</h2>
                  {c && (
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[13px] font-semibold leading-none ${c.record ? "bg-accent text-on-accent" : VERDICT[c.verdict].className}`}>
                      {c.record ? "Record" : VERDICT[c.verdict].label}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[17px] tabular-nums">{formatSets(e.sets, loadType)}</p>
                {c && c.verdict !== "nouveau" && <p className="text-[15px] text-faint">{c.detail}</p>}
                {e.notes && <p className="text-[15px] text-faint">{e.notes}</p>}
                {mine && c && (
                  <p className="mt-1.5 text-[15px] leading-snug text-muted">
                    <b className="font-semibold text-ink">Prochaine fois :</b> {nextTimeAdvice(c, { sets: e.sets, loadType, equipment })}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {w.notes && (
        <section aria-labelledby="notes-title">
          <h2 id="notes-title" className="mb-1 text-[17px] font-bold">
            Notes
          </h2>
          <p className="whitespace-pre-line text-muted">{w.notes}</p>
        </section>
      )}

      {mine ? (
        kudos.length > 0 && <p className="text-[15px] text-muted">{kudosSentence(kudos, people, userId)}</p>
      ) : (
        <div className="flex flex-col items-center gap-2">
          {kudos.length > 0 && <p className="text-center text-[15px] text-muted">{kudosSentence(kudos, people, userId)}</p>}
          <KudosButton workoutId={w.id} active={kudos.includes(userId)} />
        </div>
      )}

      {mine && (
        <div className="flex flex-col gap-1">
          {nouvelle ? (
            <Link href="/" className={buttonClass.primary}>
              Terminé
            </Link>
          ) : (
            isMuscu && (
              <Link href={`/seance/nouvelle/muscu?depuis=${w.id}`} className={buttonClass.secondary}>
                Refaire cette séance
              </Link>
            )
          )}
          <details>
            <summary className="press flex h-12 cursor-pointer list-none items-center justify-center text-[15px] text-faint [&::-webkit-details-marker]:hidden">Supprimer la séance</summary>
            <form action={deleteWorkout}>
              <input type="hidden" name="id" value={w.id} />
              <button type="submit" className={`${buttonClass.secondary} w-full text-warn`}>
                Supprimer définitivement
              </button>
            </form>
          </details>
          <p className="mt-1 text-center text-sm text-faint">{SOURCE[w.source]}</p>
        </div>
      )}
    </div>
  );
}

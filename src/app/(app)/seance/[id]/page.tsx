import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BackButton } from "@/components/BackButton";
import { workoutLabel } from "@/components/WorkoutList";
import { formatDay, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { nextTimeAdvice, pace, speed } from "@/lib/workouts/advice";
import { fmt, formatSet, setCount, volume, type Verdict } from "@/lib/workouts/compare";
import { getWorkout, workoutReport } from "@/lib/workouts/queries";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import { KudosButton } from "@/components/KudosButton";
import { friendsList, kudosFor, nameOf } from "@/lib/friends/queries";
import { deleteWorkout, setVisibility } from "../actions";

const VERDICT: Record<Verdict, { label: string; className: string }> = {
  progres: { label: "Progrès", className: "text-accent" },
  stagne: { label: "Stagne", className: "text-warn" },
  recul: { label: "Recul", className: "text-warn" },
  nouveau: { label: "Nouveau", className: "text-faint" },
};

const SOURCE: Record<string, string> = { manuel: "Saisie manuelle", claude: "Envoyée par Claude", strava: "Importée de Strava" };

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-surface p-3">
      <div className="text-xs text-faint">{label}</div>
      <div className="font-display text-xl font-bold">{value}</div>
    </div>
  );
}

export default async function WorkoutPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ nouvelle?: string }>;
}) {
  const [{ id }, { nouvelle }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const w = await getWorkout(supabase, id);
  if (!w) notFound();

  const mine = w.user_id === auth.user.id;
  const isMuscu = w.category === "muscu";
  const [comparisons, kudos, friends] = await Promise.all([workoutReport(supabase, w), kudosFor(supabase, w.id), friendsList(supabase)]);
  const author = mine ? null : nameOf(friends, w.user_id);

  const tiles: [string, string][] = isMuscu
    ? [
        ["Volume", `${formatNumber(Math.round(volume(w.exercises)))} kg`],
        ["Séries", String(setCount(w.exercises))],
        ["Durée", w.duration_min ? `${w.duration_min} min` : "—"],
      ]
    : (
        [
          ["Durée", w.duration_min ? `${w.duration_min} min` : null],
          ["Distance", w.distance_km ? `${fmt(w.distance_km)} km` : null],
          ["Allure", w.cardio_type === "velo" ? speed(w.duration_min, w.distance_km) : pace(w.duration_min, w.distance_km)],
          ["D+", w.elevation_m ? `${w.elevation_m} m` : null],
          ["FC moy.", w.avg_hr ? `${w.avg_hr} bpm` : null],
          ["Intensité", w.rpe ? `${w.rpe}/10` : null],
        ] as [string, string | null][]
      ).filter((t): t is [string, string] => t[1] !== null);
  if (isMuscu && w.rpe) tiles.push(["Intensité", `${w.rpe}/10`]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <BackButton href={!mine ? "/amis" : nouvelle ? "/" : "/historique"} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[22px] font-bold">{workoutLabel(w)}</h1>
          <p className="text-xs text-faint">
            {author && <span className="font-semibold text-muted">{author} · </span>}
            {isMuscu ? "Muscu" : `Cardio · ${CARDIO_LABELS[w.cardio_type ?? "autre"]}`} · {formatDay(w.performed_at)}
          </p>
        </div>
      </div>

      {nouvelle && (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-accent p-4 font-semibold text-bg">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12l5 5L20 7" />
          </svg>
          Séance enregistrée
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        {tiles.map(([label, value]) => (
          <Tile key={label} label={label} value={value} />
        ))}
      </div>

      {isMuscu && comparisons.length > 0 && (
        <section aria-labelledby="report-title" className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-4">
          <h2 id="report-title" className="text-[15px] font-semibold">
            Comparé à la dernière fois
          </h2>
          <ul className="flex flex-col gap-3">
            {comparisons.map((c) => (
              <li key={c.name} className="flex flex-col gap-0.5 text-sm leading-snug">
                <p>
                  <span className={`font-semibold ${VERDICT[c.verdict].className}`}>{VERDICT[c.verdict].label}</span> · {c.name} :{" "}
                  {formatSet(c.current)}
                  {c.previous && <span className="text-faint"> (avant : {formatSet(c.previous)})</span>}
                </p>
                <p className="text-faint">
                  {c.verdict !== "nouveau" && `${c.detail}. `}
                  Prochaine fois : {nextTimeAdvice(c)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {isMuscu &&
        w.exercises.map((e) => (
          <section key={e.name} aria-label={e.name} className="rounded-[18px] border border-line bg-surface p-4">
            <h2 className="mb-2 font-semibold">{e.name}</h2>
            <ol className="flex flex-col gap-1 text-sm text-muted">
              {e.sets.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-6 text-faint">{i + 1}</span>
                  <span>{formatSet(s)}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}

      {w.notes && (
        <section aria-labelledby="notes-title" className="rounded-[18px] border border-line bg-surface p-4">
          <h2 id="notes-title" className="mb-1 text-sm text-faint">
            Notes
          </h2>
          <p className="whitespace-pre-line">{w.notes}</p>
        </section>
      )}

      {mine ? (
        <section aria-label="Partage" className="flex flex-col gap-2 rounded-[18px] border border-line bg-surface p-4">
          <form action={setVisibility} className="flex items-center gap-3">
            <input type="hidden" name="id" value={w.id} />
            <input type="hidden" name="visibility" value={w.visibility === "amis" ? "prive" : "amis"} />
            <div className="flex-1 text-sm">
              <p className="font-medium">{w.visibility === "amis" ? "Visible par tes amis" : "Privée"}</p>
              <p className="text-xs text-faint">
                {w.visibility === "amis" ? "Elle apparaît dans leur fil." : "Seul le nombre de séances compte dans le classement."}
              </p>
            </div>
            <button type="submit" className="h-11 shrink-0 rounded-xl border border-line px-3 text-sm">
              {w.visibility === "amis" ? "Rendre privée" : "Partager"}
            </button>
          </form>
          {kudos.length > 0 && (
            <p className="text-sm text-accent">
              Bravo de {kudos.map((id) => nameOf(friends, id)).join(", ")}
            </p>
          )}
        </section>
      ) : (
        <div className="flex items-center justify-center gap-3">
          <KudosButton workoutId={w.id} count={kudos.length} active={kudos.includes(auth.user.id)} />
        </div>
      )}

      <p className="text-center text-xs text-faint">{SOURCE[w.source]}</p>

      {mine && isMuscu && (
        <Link href={`/seance/nouvelle/muscu?depuis=${w.id}`} className="flex h-12 items-center justify-center rounded-xl border border-line bg-surface font-medium">
          Refaire cette séance
        </Link>
      )}

      {mine && (
        <details className="text-sm">
          <summary className="flex h-11 cursor-pointer items-center justify-center text-faint">Supprimer la séance</summary>
          <form action={deleteWorkout} className="mt-2">
            <input type="hidden" name="id" value={w.id} />
            <button type="submit" className="h-12 w-full rounded-xl border border-warn/50 font-medium text-warn">
              Confirmer la suppression
            </button>
          </form>
        </details>
      )}
    </div>
  );
}

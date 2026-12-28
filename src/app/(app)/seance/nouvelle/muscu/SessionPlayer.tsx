"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { buttonClass, Icon } from "@/components/ui";
import { readDraft, useDraft, writeDraft } from "@/lib/draft-store";
import { armSound, defaultRest, useWakeLock } from "@/lib/session-device";
import { formatSets } from "@/lib/workouts/compare";
import { LOAD_LABELS, LOAD_TYPES, type Equipment, type LoadType } from "@/lib/workouts/loads";
import { isWarmup, normalizeExerciseName } from "@/lib/workouts/names";
import {
  mountedPlates,
  newDraft,
  newExercise,
  nextExercise,
  progressOf,
  toDraftSets,
  type Draft,
  type DraftExercise,
  type Template,
} from "@/lib/workouts/session";
import type { SetRow } from "@/lib/workouts/types";
import { AddExercise } from "./AddExercise";
import { FinishView } from "./FinishView";
import { Programme } from "./Programme";
import { RestBar } from "./RestBar";
import { SetPanel } from "./SetPanel";

const RESTS = [60, 90, 120, 150, 180, 240];
const clock = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}` : `${Math.floor(s / 60)} min`);
const restLabel = (s: number) => (s % 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s / 60} min`);

type Props = {
  template?: Template;
  planId?: string;
  /** Vrai si l'utilisateur a demandé une séance vierge (et pas de reprendre celle en cours). */
  blank: boolean;
  lastSets: Record<string, SetRow[]>;
  knownExercises: string[];
  loadTypes: Record<string, LoadType>;
  equipment: Equipment | null;
};

export function SessionPlayer(props: Props) {
  const { template, planId, blank, loadTypes } = props;
  const draft = useDraft();
  const [conflict, setConflict] = useState(false);
  const started = useRef(false);

  // À l'ouverture : reprendre la séance en cours, ou en commencer une (sans jamais écraser des séries faites).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const saved = readDraft();
    const wantsNew = Boolean(template) || blank;
    if (saved && (!wantsNew || (planId && saved.planId === planId))) return;
    if (saved && progressOf(saved).done > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- dépend du stockage local, lu une fois au montage
      setConflict(true);
      return;
    }
    writeDraft(newDraft(loadTypes, template, planId));
  }, [template, planId, blank, loadTypes]);

  if (!draft) return <div className="min-h-dvh" aria-busy="true" />;

  if (conflict) {
    const { done } = progressOf(draft);
    return (
      <div className="flex min-h-dvh flex-col justify-center gap-5">
        <div>
          <h1 className="font-display text-[28px] font-extrabold leading-tight">Tu as déjà une séance en cours</h1>
          <p className="mt-2 text-muted">
            {draft.title || "Séance muscu"}, {done} série{done > 1 ? "s" : ""} faite{done > 1 ? "s" : ""}. Elle n&apos;est pas encore enregistrée.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" onClick={() => setConflict(false)} className={buttonClass.primary}>
            La reprendre
          </button>
          <button
            type="button"
            onClick={() => {
              writeDraft(newDraft(loadTypes, template, planId));
              setConflict(false);
            }}
            className={buttonClass.secondary}
          >
            L&apos;effacer et commencer la nouvelle
          </button>
        </div>
      </div>
    );
  }
  return <Player {...props} draft={draft} />;
}

function Player({ draft, lastSets, knownExercises, loadTypes, equipment }: Props & { draft: Draft }) {
  const router = useRouter();
  const [sheet, setSheet] = useState<"programme" | "add" | "replace" | "options" | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** Série choisie à la main ; sinon la première pas encore faite. */
  const [picked, setPicked] = useState<number | null>(null);
  const [holdStart, setHoldStart] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useWakeLock(!finishing);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), holdStart ? 200 : 5000);
    return () => clearInterval(id);
  }, [holdStart]);

  const patch = (p: Partial<Draft>) => writeDraft({ ...draft, ...p });
  const update = (fn: (d: Draft) => void) => {
    const d = structuredClone(draft);
    fn(d);
    writeDraft(d);
  };

  if (leaving) return <div className="flex min-h-dvh items-center justify-center text-muted">Séance enregistrée</div>;

  const add = (
    <AddExercise
      open={sheet === "add" || sheet === "replace"}
      title={sheet === "replace" ? "Remplacer par" : "Ajouter un exercice"}
      onClose={() => setSheet(null)}
      known={knownExercises}
      lastSets={lastSets}
      onPick={(name) => {
        const key = normalizeExerciseName(name);
        const ex = newExercise(name, { sets: lastSets[key], loadType: loadTypes[key] });
        update((d) => {
          if (sheet === "replace") d.exercises[d.current] = ex;
          else {
            d.exercises.push(ex);
            d.current = d.exercises.length - 1;
          }
        });
        setPicked(null);
        setSheet(null);
      }}
    />
  );

  const { done, total } = progressOf(draft);

  if (draft.exercises.length === 0) {
    return (
      <div className="flex min-h-dvh flex-col justify-center gap-5">
        <div>
          <h1 className="font-display text-[28px] font-extrabold leading-tight">Séance libre</h1>
          <p className="mt-2 text-muted">Ajoute un premier exercice. Tes dernières charges se remplissent toutes seules.</p>
        </div>
        <button type="button" onClick={() => setSheet("add")} className={buttonClass.primary}>
          <Icon name="plus" /> Choisir un exercice
        </button>
        <Link href="/" className={buttonClass.quiet}>
          Annuler
        </Link>
        {add}
      </div>
    );
  }

  if (finishing) {
    return (
      <FinishView
        draft={draft}
        onPatch={patch}
        onBack={() => setFinishing(false)}
        onSaved={(id) => {
          setLeaving(true);
          writeDraft(null);
          router.replace(`/seance/${id}?nouvelle=1`);
        }}
      />
    );
  }

  const ex = draft.exercises[draft.current];
  const firstTodo = ex.sets.findIndex((s) => !s.done);
  const index = picked !== null && picked < ex.sets.length ? picked : firstTodo >= 0 ? firstTodo : ex.sets.length - 1;
  const set = ex.sets[index];
  const last = lastSets[normalizeExerciseName(ex.name)];
  const isTime = ex.loadType === "temps";
  const held = holdStart ? Math.max(0, Math.round((now - holdStart) / 1000)) : 0;
  const mutate = (fn: (e: DraftExercise) => void) => update((d) => fn(d.exercises[d.current]));

  const go = (i: number) => {
    patch({ current: i });
    setPicked(null);
    setHoldStart(null);
    setSheet(null);
    window.scrollTo({ top: 0 });
  };

  function complete(reps?: number) {
    armSound();
    const d = structuredClone(draft);
    const e = d.exercises[d.current];
    const s = e.sets[index];
    if (reps !== undefined) s.reps = String(reps);
    const wasDone = s.done;
    s.done = true;
    s.doneAt ??= Date.now();
    setPicked(null);
    setHoldStart(null);
    if (!wasDone) {
      const next = e.sets.some((x) => !x.done) ? d.current : nextExercise(d, d.current + 1);
      if (next === -1) {
        d.resting = null;
        writeDraft(d);
        setFinishing(true);
        window.scrollTo({ top: 0 });
        return;
      }
      d.current = next;
      // Après un échauffement, on enchaîne : pas de repos complet.
      const rest = isWarmup(e.name) ? Math.min(45, e.rest ?? 45) : (e.rest ?? defaultRest());
      d.resting = { end: Date.now() + rest * 1000, total: rest };
    }
    writeDraft(d);
  }

  function setKg(v: string) {
    mutate((e) => {
      const before = e.sets[index].kg;
      // Changer la charge vaut aussi pour les séries suivantes prévues à la même charge.
      e.sets.forEach((s, j) => {
        if (j === index || (j > index && !s.done && s.kg === before)) s.kg = v;
      });
    });
  }

  const reminder = (
    <div className="text-[15px] leading-snug">
      {last ? (
        <p>
          <span className="text-faint">Dernière fois</span> <span className="font-semibold">{formatSets(last, ex.loadType)}</span>
        </p>
      ) : (
        <p className="text-faint">Première fois : pars léger, garde 2 reps en réserve.</p>
      )}
      {ex.hint && <p className="mt-0.5 text-muted">{ex.hint}</p>}
    </div>
  );
  const elapsed = Math.floor((now - draft.startedAt) / 1000);
  const canComplete = Number.parseInt(set?.reps ?? "", 10) > 0;

  return (
    <div className="flex min-h-dvh flex-col pt-[env(safe-area-inset-top)]">
      <header className="-mx-2 flex h-14 items-center justify-between">
        <Link href="/" aria-label="Quitter l'écran, la séance reste en cours" className="press flex h-11 w-11 items-center justify-center rounded-full text-muted">
          <Icon name="close" size={22} />
        </Link>
        <p className="min-w-0 truncate px-2 text-[15px] text-faint">
          {draft.title || "Séance muscu"}
          {elapsed >= 60 && elapsed < 6 * 3600 && <span className="tabular-nums"> · {clock(elapsed)}</span>}
        </p>
        <button type="button" onClick={() => setFinishing(true)} disabled={done === 0} className="press h-11 rounded-full px-3 text-[15px] font-semibold disabled:text-faint">
          Terminer
        </button>
      </header>

      <div className="flex gap-1" role="img" aria-label={`Exercice ${draft.current + 1} sur ${draft.exercises.length}, ${done} séries sur ${total}`}>
        {draft.exercises.map((e, i) => (
          <span key={e.key} className={`h-1.5 flex-1 overflow-hidden rounded-full ${i === draft.current ? "bg-line" : "bg-raised"}`}>
            <span className="block h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: e.skipped ? 0 : `${(e.sets.filter((s) => s.done).length / Math.max(1, e.sets.length)) * 100}%` }} />
          </span>
        ))}
      </div>

      <div key={ex.key} className="animate-rise flex flex-1 flex-col">
        <div className="mt-4 flex items-start gap-2">
          <h1 className="font-display min-w-0 flex-1 text-[25px] font-extrabold leading-[1.12] tracking-[-0.015em] text-balance">{ex.name}</h1>
          <button type="button" onClick={() => setSheet("options")} aria-label={`Options de ${ex.name}`} className="press -mt-1.5 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted">
            <Icon name="more" size={24} />
          </button>
        </div>
        {/* Le repos prend la place du rappel, juste au-dessus de la série qui vient : rien ne bouge à l'écran. */}
        <div className="mt-3 flex min-h-16 flex-col justify-center">
          {draft.resting ? (
            <RestBar
              end={draft.resting.end}
              total={draft.resting.total}
              onAdjust={(s) => {
                armSound();
                const r = draft.resting!;
                patch({ resting: { end: Math.max(Date.now(), r.end + s * 1000), total: Math.max(15, r.total + s) } });
              }}
              onDone={() => patch({ resting: null })}
            />
          ) : (
            reminder
          )}
        </div>

        <ol className="no-scrollbar -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5" aria-label="Séries">
          {ex.sets.map((s, j) => (
            <li key={j} className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPicked(j);
                  setHoldStart(null);
                }}
                aria-current={j === index ? "step" : undefined}
                aria-label={`Série ${j + 1} : ${s.kg ? `${s.kg} kg, ` : ""}${s.reps} ${isTime ? "secondes" : "reps"}${s.done ? ", faite" : ""}`}
                className={`press flex h-12 min-w-[62px] items-center justify-center gap-1 rounded-control px-3 text-[15px] font-semibold tabular-nums ${
                  j === index ? "bg-ink text-bg" : s.done ? "bg-accent-dim text-ink" : "bg-surface text-faint"
                }`}
              >
                {s.done && <Icon name="check" size={16} className={j === index ? "" : "text-accent"} />}
                {s.kg && !isTime ? `${s.kg}×${s.reps || "–"}` : `${s.reps || "–"}${isTime ? " s" : ""}`}
              </button>
            </li>
          ))}
          <li className="shrink-0">
            <button
              type="button"
              aria-label="Ajouter une série"
              onClick={() => mutate((e) => e.sets.push({ kg: e.sets.at(-1)?.kg ?? "", reps: e.sets.at(-1)?.reps ?? "10", done: false }))}
              className="press flex h-12 w-12 items-center justify-center rounded-control bg-surface text-faint"
            >
              <Icon name="plus" size={18} />
            </button>
          </li>
        </ol>

        <div className="mt-3 min-h-10">{draft.resting && reminder}</div>

        <div className="flex flex-1 flex-col justify-center pb-4">
          {holdStart ? (
            <div className="flex flex-col items-center gap-1 py-10" role="timer">
              <span className="font-display text-[96px] font-extrabold leading-none tabular-nums">{held}</span>
              <span className="text-muted">secondes, objectif {set.reps}</span>
            </div>
          ) : (
            <SetPanel
              exercise={ex}
              index={index}
              equipment={equipment}
              mounted={mountedPlates(draft, equipment, draft.current, index)}
              onKg={setKg}
              onReps={(v) => mutate((e) => (e.sets[index].reps = v))}
            />
          )}
          {set.done && (
            <div className="mt-3 flex justify-center">
              <button
                type="button"
                className={buttonClass.quiet}
                onClick={() => {
                  mutate((e) => {
                    e.sets[index].done = false;
                    delete e.sets[index].doneAt;
                  });
                  setPicked(null);
                }}
              >
                Marquer comme non faite
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 -mx-5 flex gap-2 bg-bg px-5 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
        <button type="button" onClick={() => setSheet("programme")} aria-label="Voir le programme" className="press flex h-16 w-[72px] shrink-0 flex-col items-center justify-center rounded-control bg-raised">
          <Icon name="list" size={22} />
          <span className="mt-0.5 text-[13px] text-muted tabular-nums">
            {draft.current + 1}/{draft.exercises.length}
          </span>
        </button>
        {isTime && !set.done ? (
          <button
            type="button"
            onClick={() => {
              armSound();
              if (holdStart) complete(Math.max(1, held));
              else {
                setNow(Date.now());
                setHoldStart(Date.now());
              }
            }}
            className={`${buttonClass.primary} h-16 flex-1 text-[19px]`}
          >
            {holdStart ? "Stop" : "Démarrer le chrono"}
          </button>
        ) : (
          <button type="button" onClick={() => (set.done ? setPicked(null) : complete())} disabled={!canComplete} className={`${set.done ? buttonClass.secondary : buttonClass.primary} h-16 flex-1 text-[19px]`}>
            {set.done ? "OK" : `Série ${index + 1} faite`}
          </button>
        )}
      </div>

      <Programme
        open={sheet === "programme"}
        draft={draft}
        onClose={() => setSheet(null)}
        onGo={go}
        onMove={(i, dir) =>
          update((d) => {
            const k = i + dir;
            const key = d.exercises[d.current].key;
            [d.exercises[i], d.exercises[k]] = [d.exercises[k], d.exercises[i]];
            d.current = d.exercises.findIndex((e) => e.key === key);
          })
        }
        onAdd={() => setSheet("add")}
        onCheckAll={() => {
          update((d) => {
            d.exercises.forEach((e) => !e.skipped && e.sets.forEach((s) => (s.done = true)));
            d.resting = null;
          });
          setSheet(null);
          setFinishing(true);
        }}
        onDiscard={() => {
          writeDraft(null);
          router.replace("/");
        }}
      />

      <Sheet open={sheet === "options"} onClose={() => setSheet(null)} title={ex.name}>
        <div className="flex flex-col gap-5">
          <fieldset>
            <legend className="mb-2 text-[15px] text-muted">Repos après chaque série</legend>
            <div className="grid grid-cols-6 gap-1.5">
              {RESTS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={(ex.rest ?? defaultRest()) === r}
                  onClick={() => mutate((e) => (e.rest = r))}
                  className={`press h-11 rounded-[11px] text-[14px] font-semibold ${(ex.rest ?? defaultRest()) === r ? "bg-ink text-bg" : "bg-raised text-muted"}`}
                >
                  {restLabel(r)}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-[15px] text-muted">Type de charge</legend>
            <div className="flex flex-wrap gap-1.5">
              {LOAD_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={ex.loadType === t}
                  onClick={() => mutate((e) => (e.loadType = t))}
                  className={`press h-11 rounded-[11px] px-3.5 text-[15px] font-semibold ${ex.loadType === t ? "bg-ink text-bg" : "bg-raised text-muted"}`}
                >
                  {LOAD_LABELS[t]}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-col gap-2">
            {last && !ex.sets.some((s) => s.done) && (
              <button
                type="button"
                className={buttonClass.secondary}
                onClick={() => {
                  mutate((e) => (e.sets = toDraftSets(last)));
                  setSheet(null);
                }}
              >
                Reprendre les séries de la dernière fois
              </button>
            )}
            {!set.done && ex.sets.length > 1 && (
              <button
                type="button"
                className={buttonClass.secondary}
                onClick={() => {
                  mutate((e) => e.sets.splice(index, 1));
                  setPicked(null);
                  setSheet(null);
                }}
              >
                Supprimer la série {index + 1}
              </button>
            )}
            <button type="button" className={buttonClass.secondary} onClick={() => setSheet("replace")}>
              Remplacer l&apos;exercice
            </button>
            <button
              type="button"
              className={buttonClass.secondary}
              onClick={() => {
                const d = structuredClone(draft);
                const e = d.exercises[d.current];
                e.skipped = !e.skipped;
                if (e.skipped) {
                  const n = nextExercise(d, d.current + 1);
                  if (n >= 0) d.current = n;
                }
                writeDraft(d);
                setPicked(null);
                setSheet(null);
              }}
            >
              {ex.skipped ? "Reprendre cet exercice" : "Passer cet exercice"}
            </button>
          </div>
        </div>
      </Sheet>
      {add}
    </div>
  );
}


"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Field, RpeInput, inputClass } from "@/components/Field";
import Link from "next/link";
import { formatSet, normalizeExerciseName } from "@/lib/workouts/compare";
import {
  LOAD_LABELS,
  LOAD_SHORT,
  LOAD_TYPES,
  describeLoading,
  guessLoadType,
  nearestLoads,
  platesPerSide,
  stepLoad,
  type Equipment,
  type LoadType,
} from "@/lib/workouts/loads";
import { fromLocalInput, parseDecimal, toLocalInput } from "@/lib/datetime";
import type { ExerciseRow, SetRow } from "@/lib/workouts/types";
import { saveWorkout } from "../../actions";

type DraftSet = { kg: string; reps: string; done: boolean };
type DraftExercise = {
  key: number;
  name: string;
  sets: DraftSet[];
  hint?: string;
  loadType: LoadType;
  /** Type choisi à la main : on ne le devine plus d'après le nom. */
  typeChosen?: boolean;
  skipped?: boolean;
};
type Template = { title: string; exercises: (ExerciseRow & { notes?: string })[] };
type Draft = {
  title: string;
  performedAt: string;
  startedAt: number;
  exercises: DraftExercise[];
  notes: string;
  rpe: number | null;
  /** Séance prévue d'origine, pour la marquer comme faite. */
  planId?: string;
};

const DRAFT_KEY = "focusbro:brouillon-muscu";
const REST_SECONDS = 90;

const fmtKg = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));
const LOADED: LoadType[] = ["barre", "halteres"];
const toDraftSets = (sets: SetRow[]): DraftSet[] =>
  sets.map((s) => ({ kg: fmtKg(s.weight_kg), reps: String(s.reps), done: false }));

let nextKey = 1;

type LoadTypes = Record<string, LoadType>;

const loadTypeFor = (name: string, known: LoadTypes) => known[normalizeExerciseName(name)] ?? guessLoadType(name);

function newDraft(known: LoadTypes, template?: Template, planId?: string): Draft {
  return {
    title: template?.title ?? "",
    performedAt: toLocalInput(),
    startedAt: Date.now(),
    exercises: (template?.exercises ?? []).map((e) => ({
      key: nextKey++,
      name: e.name,
      sets: toDraftSets(e.sets),
      loadType: e.load_type ?? loadTypeFor(e.name, known),
      ...(e.load_type ? { typeChosen: true } : {}),
      ...(e.notes ? { hint: e.notes } : {}),
    })),
    notes: "",
    rpe: null,
    planId,
  };
}

export function MuscuLogger({
  template,
  planId,
  lastSets,
  knownExercises,
  loadTypes,
  equipment,
}: {
  template?: Template;
  planId?: string;
  lastSets: Record<string, SetRow[]>;
  knownExercises: string[];
  loadTypes: LoadTypes;
  equipment: Equipment | null;
}) {
  const [draft, setDraft] = useState<Draft>(() => newDraft(loadTypes, template, planId));
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const loaded = useRef(false);

  // Brouillon : on reprend une séance en cours si la page a été fermée.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    // Avec un modèle, on ne reprend le brouillon que s'il vient de la même séance prévue.
    if (template && !planId) return;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Draft;
      if (planId && saved.planId !== planId) return;
      if (Date.now() - saved.startedAt < 12 * 3600_000 && saved.exercises.length > 0) {
        saved.exercises.forEach((e) => {
          e.key = nextKey++;
          e.loadType ??= loadTypeFor(e.name, loadTypes);
        });
        // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture unique du stockage local au montage
        setDraft(saved);
        setRestoredAt(saved.startedAt);
      }
    } catch {
      /* brouillon illisible : on l'ignore */
    }
  }, [template, planId, loadTypes]);

  useEffect(() => {
    if (!loaded.current) return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  }, [draft]);

  useEffect(() => {
    if (restEnd === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [restEnd]);

  const restLeft = restEnd === null ? 0 : Math.max(0, Math.ceil((restEnd - now) / 1000));
  const allSets = draft.exercises.filter((e) => !e.skipped).flatMap((e) => e.sets);
  const doneCount = allSets.filter((s) => s.done).length;

  const update = (fn: (d: Draft) => Draft) => setDraft((d) => fn(structuredClone(d)));

  const setExercise = (i: number, fn: (e: DraftExercise) => void) =>
    update((d) => {
      fn(d.exercises[i]);
      return d;
    });

  function fillFromHistory(i: number) {
    const ex = draft.exercises[i];
    const hist = lastSets[normalizeExerciseName(ex.name)];
    const empty = ex.sets.every((s) => !s.kg && !s.reps);
    setExercise(i, (e) => {
      if (hist && empty) e.sets = toDraftSets(hist);
      if (!e.typeChosen && e.name.trim()) e.loadType = loadTypeFor(e.name, loadTypes);
    });
  }

  function bumpKg(i: number, j: number, dir: 1 | -1) {
    setExercise(i, (e) => {
      const next = stepLoad(equipment, e.loadType, parseDecimal(e.sets[j].kg), dir);
      e.sets[j].kg = fmtKg(next);
    });
  }

  function moveExercise(i: number, dir: 1 | -1) {
    update((d) => {
      const k = i + dir;
      if (k < 0 || k >= d.exercises.length) return d;
      [d.exercises[i], d.exercises[k]] = [d.exercises[k], d.exercises[i]];
      return d;
    });
  }

  function toggleDone(i: number, j: number) {
    const willBeDone = !draft.exercises[i].sets[j].done;
    setExercise(i, (e) => (e.sets[j].done = willBeDone));
    if (willBeDone) {
      setNow(Date.now());
      setRestEnd(Date.now() + REST_SECONDS * 1000);
    }
  }

  function discard() {
    localStorage.removeItem(DRAFT_KEY);
    setDraft(newDraft(loadTypes, template, planId));
    setRestoredAt(null);
    setRestEnd(null);
  }

  function submit() {
    setError(null);
    const anyDone = doneCount > 0;
    const exercises = draft.exercises
      .filter((e) => !e.skipped)
      .map((e) => ({
        name: e.name.trim(),
        load_type: e.loadType,
        sets: e.sets
          .filter((s) => (anyDone ? s.done : true))
          .map((s) => ({ reps: Number.parseInt(s.reps, 10), weight_kg: parseDecimal(s.kg) }))
          .filter((s) => Number.isFinite(s.reps) && s.reps > 0),
      }))
      .filter((e) => e.name && e.sets.length > 0);

    if (exercises.length === 0) {
      setError("Ajoute au moins un exercice avec une série (reps > 0).");
      return;
    }

    const elapsed = Math.round((Date.now() - draft.startedAt) / 60_000);
    startSaving(async () => {
      const res = await saveWorkout({
        category: "muscu",
        title: draft.title.trim() || undefined,
        performed_at: fromLocalInput(draft.performedAt),
        duration_min: elapsed > 0 && elapsed < 300 ? elapsed : null,
        rpe: draft.rpe,
        notes: draft.notes.trim() || undefined,
        exercises,
      }, draft.planId);
      // Pas de retour = redirection vers le bilan : on vide le brouillon.
      if (res?.error) setError(res.error);
      else localStorage.removeItem(DRAFT_KEY);
    });
  }

  const suggestions = useMemo(() => knownExercises.slice(0, 200), [knownExercises]);

  return (
    <div className="flex flex-col gap-4">
      {restoredAt && (
        <div role="status" className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-sm text-muted">
          <span className="flex-1">Séance en cours reprise.</span>
          <button type="button" onClick={discard} className="h-11 rounded-xl border border-line px-3 text-ink">
            Recommencer
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4">
        <Field label="Nom de la séance" id="title">
          <input
            id="title"
            value={draft.title}
            onChange={(e) => update((d) => ({ ...d, title: e.target.value }))}
            placeholder="Ex. : Dos et triceps"
            className={inputClass}
          />
        </Field>
        <Field label="Date et heure" id="performedAt">
          <input
            id="performedAt"
            type="datetime-local"
            value={draft.performedAt}
            onChange={(e) => update((d) => ({ ...d, performedAt: e.target.value }))}
            className={inputClass}
          />
        </Field>
        <p className="text-xs text-faint">
          {doneCount}/{allSets.length} séries faites. Coche une série pour lancer le repos ({REST_SECONDS} s).
        </p>
        {!equipment && (
          <p className="text-xs text-faint">
            <Link href="/profil" className="text-accent underline underline-offset-2">
              Renseigne ton matériel
            </Link>{" "}
            pour que − et + ne proposent que des charges faisables avec tes disques.
          </p>
        )}
      </div>

      {restEnd !== null && restLeft > 0 && (
        <div
          role="timer"
          aria-live="off"
          className="sticky top-[calc(8px+env(safe-area-inset-top))] z-10 flex items-center gap-3 rounded-2xl border border-line bg-surface/95 px-4 py-3 backdrop-blur"
        >
          <span className="flex-1 text-muted">Repos</span>
          <span className="font-display text-2xl font-bold tabular-nums">
            {Math.floor(restLeft / 60)}:{String(restLeft % 60).padStart(2, "0")}
          </span>
          <button
            type="button"
            onClick={() => setRestEnd((r) => (r ?? Date.now()) + 30_000)}
            className="h-11 rounded-xl border border-line bg-bg px-3 text-sm"
          >
            +30 s
          </button>
          <button type="button" onClick={() => setRestEnd(null)} className="h-11 rounded-xl border border-line bg-bg px-3 text-sm">
            Passer
          </button>
        </div>
      )}

      <datalist id="exercices-connus">
        {suggestions.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      {draft.exercises.map((ex, i) => {
        const hist = lastSets[normalizeExerciseName(ex.name)];
        const label = ex.name || `l'exercice ${i + 1}`;
        const menuOpen = menuFor === ex.key;
        const loaded = LOADED.includes(ex.loadType);
        return (
          <section
            key={ex.key}
            aria-label={ex.name || `Exercice ${i + 1}`}
            className={`flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-4 ${ex.skipped ? "opacity-60" : ""}`}
          >
            <div className="flex items-center gap-2">
              <label htmlFor={`ex-${ex.key}`} className="sr-only">
                Nom de l&apos;exercice
              </label>
              <input
                id={`ex-${ex.key}`}
                list="exercices-connus"
                value={ex.name}
                onChange={(e) => setExercise(i, (x) => (x.name = e.target.value))}
                onBlur={() => fillFromHistory(i)}
                placeholder="Nom de l'exercice"
                className={`${inputClass} font-semibold`}
              />
              <button
                type="button"
                aria-label={`Options de ${label}`}
                aria-expanded={menuOpen}
                onClick={() => setMenuFor(menuOpen ? null : ex.key)}
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                  menuOpen ? "border-accent text-accent" : "border-line text-faint"
                }`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
              </button>
            </div>

            {menuOpen && (
              <div className="grid grid-cols-4 gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={i === 0}
                  onClick={() => moveExercise(i, -1)}
                  className="h-11 rounded-xl border border-line disabled:opacity-40"
                >
                  ↑ Monter
                </button>
                <button
                  type="button"
                  disabled={i === draft.exercises.length - 1}
                  onClick={() => moveExercise(i, 1)}
                  className="h-11 rounded-xl border border-line disabled:opacity-40"
                >
                  ↓ Descendre
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExercise(i, (x) => (x.skipped = !x.skipped));
                    setMenuFor(null);
                  }}
                  className="h-11 rounded-xl border border-line"
                >
                  {ex.skipped ? "Reprendre" : "Passer"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    update((d) => ({ ...d, exercises: d.exercises.filter((_, k) => k !== i) }));
                    setMenuFor(null);
                  }}
                  className="h-11 rounded-xl border border-warn/50 text-warn"
                >
                  Supprimer
                </button>
              </div>
            )}

            {ex.skipped ? (
              <div className="flex items-center gap-3 text-sm text-muted">
                <span className="flex-1">Exercice passé : il ne sera pas enregistré.</span>
                <button
                  type="button"
                  onClick={() => setExercise(i, (x) => (x.skipped = false))}
                  className="h-11 rounded-xl border border-line px-3 text-ink"
                >
                  Reprendre
                </button>
              </div>
            ) : (
              <>
                <div role="radiogroup" aria-label={`Type de charge de ${label}`} className="flex gap-1.5">
                  {LOAD_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={ex.loadType === t}
                      title={LOAD_LABELS[t]}
                      onClick={() =>
                        setExercise(i, (x) => {
                          x.loadType = t;
                          x.typeChosen = true;
                        })
                      }
                      className={`h-9 flex-1 rounded-full border text-xs ${
                        ex.loadType === t ? "border-accent bg-accent-dim font-semibold text-accent" : "border-line text-muted"
                      }`}
                    >
                      {LOAD_SHORT[t]}
                    </button>
                  ))}
                </div>
                {ex.hint && <p className="text-xs text-muted">{ex.hint}</p>}
                {hist && (
                  <p className="rounded-lg bg-accent-dim px-3 py-1.5 text-xs text-accent">
                    Dernière fois : {hist.map((s) => formatSet(s, ex.loadType)).join(" · ")}
                  </p>
                )}

                <div className="grid grid-cols-[18px_1fr_64px_44px_24px] items-center gap-1.5 text-[11px] uppercase tracking-wide text-faint">
                  <span>#</span>
                  <span className="text-center">
                    {ex.loadType === "halteres" ? "Kg / haltère" : ex.loadType === "pdc" || ex.loadType === "temps" ? "Lest (kg)" : "Kg"}
                  </span>
                  <span>{ex.loadType === "temps" ? "Sec." : "Reps"}</span>
                  <span className="sr-only">Faite</span>
                  <span className="sr-only">Supprimer</span>
                </div>
                {ex.sets.map((s, j) => {
                  const kg = parseDecimal(s.kg);
                  const prevKg = j > 0 ? parseDecimal(ex.sets[j - 1].kg) : undefined;
                  const plates = loaded && kg !== null ? platesPerSide(equipment, ex.loadType, kg) : null;
                  const near = loaded && equipment && kg !== null && !plates ? nearestLoads(equipment, ex.loadType, kg) : null;
                  const showLoading = plates && kg !== prevKg;
                  return (
                    <div key={j} className="flex flex-col gap-1">
                      <div className="grid grid-cols-[18px_1fr_64px_44px_24px] items-center gap-1.5">
                        <span className="text-faint">{j + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Baisser la charge de la série ${j + 1}`}
                            onClick={() => bumpKg(i, j, -1)}
                            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-lg text-muted"
                          >
                            −
                          </button>
                          <input
                            aria-label={`Charge série ${j + 1}`}
                            inputMode="decimal"
                            value={s.kg}
                            onChange={(e) => setExercise(i, (x) => (x.sets[j].kg = e.target.value))}
                            placeholder={ex.loadType === "pdc" ? "PDC" : "—"}
                            className={`h-11 w-full min-w-0 rounded-xl border bg-bg px-1 text-center font-semibold placeholder:font-normal placeholder:text-faint focus:border-accent focus:outline-none ${
                              near ? "border-warn" : "border-line"
                            }`}
                          />
                          <button
                            type="button"
                            aria-label={`Monter la charge de la série ${j + 1}`}
                            onClick={() => bumpKg(i, j, 1)}
                            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl border border-line text-lg text-muted"
                          >
                            +
                          </button>
                        </div>
                        <input
                          aria-label={ex.loadType === "temps" ? `Secondes série ${j + 1}` : `Répétitions série ${j + 1}`}
                          inputMode="numeric"
                          value={s.reps}
                          onChange={(e) => setExercise(i, (x) => (x.sets[j].reps = e.target.value))}
                          className="h-11 w-full rounded-xl border border-line bg-bg px-1 text-center font-semibold focus:border-accent focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={`Série ${j + 1} faite`}
                          aria-pressed={s.done}
                          onClick={() => toggleDone(i, j)}
                          className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                            s.done ? "border-accent bg-accent text-bg" : "border-line text-faint"
                          }`}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M5 12l5 5L20 7" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          aria-label={`Supprimer la série ${j + 1}`}
                          onClick={() => setExercise(i, (x) => x.sets.splice(j, 1))}
                          className="flex h-11 w-6 items-center justify-center text-faint"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" />
                          </svg>
                        </button>
                      </div>
                      {near && (
                        <p className="flex flex-wrap items-center gap-1.5 pl-6 text-xs text-warn">
                          Pas pile avec tes disques :
                          {[near.below, near.above]
                            .filter((v): v is number => v !== undefined)
                            .map((v) => (
                              <button
                                key={v}
                                type="button"
                                onClick={() => setExercise(i, (x) => (x.sets[j].kg = fmtKg(v)))}
                                className="h-8 rounded-full border border-warn/60 px-2.5 font-semibold"
                              >
                                {fmtKg(v)} kg
                              </button>
                            ))}
                        </p>
                      )}
                      {showLoading && <p className="pl-6 text-xs text-faint">{describeLoading(ex.loadType, plates)}</p>}
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() =>
                    setExercise(i, (x) => {
                      const last = x.sets.at(-1);
                      x.sets.push({ kg: last?.kg ?? "", reps: last?.reps ?? "", done: false });
                    })
                  }
                  className="h-11 rounded-xl border border-dashed border-line text-sm text-muted"
                >
                  + Série
                </button>
              </>
            )}
          </section>
        );
      })}

      <button
        type="button"
        onClick={() =>
          update((d) => ({ ...d, exercises: [...d.exercises, { key: nextKey++, name: "", loadType: "autre", sets: [{ kg: "", reps: "", done: false }] }] }))
        }
        className="h-12 rounded-xl border border-line bg-surface font-medium"
      >
        + Ajouter un exercice
      </button>

      <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4">
        <RpeInput value={draft.rpe} onChange={(rpe) => update((d) => ({ ...d, rpe }))} />
        <Field label="Ressenti de la séance" id="notes">
          <textarea
            id="notes"
            rows={2}
            value={draft.notes}
            onChange={(e) => update((d) => ({ ...d, notes: e.target.value }))}
            placeholder="Ex. : épaule ok, dernière série dure"
            className={`${inputClass} h-auto py-3`}
          />
        </Field>
      </div>

      {error && (
        <p role="alert" className="text-sm text-warn">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={saving}
        className="h-13 rounded-[14px] bg-accent py-3.5 text-base font-bold text-bg disabled:opacity-60"
      >
        {saving ? "Enregistrement…" : "Terminer et enregistrer"}
      </button>
      {doneCount > 0 && doneCount < allSets.length && (
        <p className="-mt-2 text-center text-xs text-faint">Seules les séries cochées seront enregistrées.</p>
      )}
    </div>
  );
}

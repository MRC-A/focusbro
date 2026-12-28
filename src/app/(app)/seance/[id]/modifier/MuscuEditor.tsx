"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EffortInput, Field, inputClass } from "@/components/Field";
import { buttonClass, Icon } from "@/components/ui";
import { fromLocalInput, parseDecimal, toLocalInput } from "@/lib/datetime";
import { loadTypeOf } from "@/lib/workouts/loads";
import { normalizeExerciseName } from "@/lib/workouts/names";
import { fmtInput } from "@/lib/workouts/session";
import type { ExerciseRow, SetRow, WorkoutDetail } from "@/lib/workouts/types";
import { updateWorkout } from "../../actions";
import { AddExercise } from "../../nouvelle/muscu/AddExercise";

type Row = { kg: string; reps: string; rpe?: number | null };
type Ex = { key: string; name: string; load_type: ExerciseRow["load_type"]; notes?: string; sets: Row[] };

const toRows = (sets: SetRow[]): Row[] => sets.map((s) => ({ kg: fmtInput(s.weight_kg), reps: String(s.reps), rpe: s.rpe }));
const cell = "h-12 w-full rounded-[11px] bg-bg text-center text-[17px] font-semibold text-ink tabular-nums placeholder:text-faint focus:outline-2 focus:outline-ink";

/** Correction d'une séance enregistrée : tout est modifiable d'un coup, comme un tableau. */
export function MuscuEditor({ workout: w, known, lastSets }: { workout: WorkoutDetail; known: string[]; lastSets: Record<string, SetRow[]> }) {
  const router = useRouter();
  const [exercises, setExercises] = useState<Ex[]>(() =>
    w.exercises.map((e, i) => ({ key: String(i), name: e.name, load_type: e.load_type, notes: e.notes, sets: toRows(e.sets) })),
  );
  const [title, setTitle] = useState(w.title);
  const [when, setWhen] = useState(() => toLocalInput(new Date(w.performed_at)));
  const [minutes, setMinutes] = useState(w.duration_min ? String(w.duration_min) : "");
  const [rpe, setRpe] = useState(w.rpe);
  const [notes, setNotes] = useState(w.notes);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const edit = (i: number, fn: (e: Ex) => Ex) => setExercises((l) => l.map((e, k) => (k === i ? fn(e) : e)));

  function save() {
    setError(null);
    const rows = exercises
      .map((e) => ({
        name: e.name,
        load_type: e.load_type ?? null,
        ...(e.notes ? { notes: e.notes } : {}),
        sets: e.sets
          .map((s) => ({ reps: Math.round(parseDecimal(s.reps) ?? 0), weight_kg: parseDecimal(s.kg), ...(s.rpe ? { rpe: s.rpe } : {}) }))
          .filter((s) => s.reps > 0),
      }))
      .filter((e) => e.sets.length > 0);
    if (rows.length === 0) return setError("Il faut au moins une série. Pour tout effacer, supprime la séance.");
    startSaving(async () => {
      try {
        const res = await updateWorkout(w.id, {
          category: "muscu",
          title: title.trim() || undefined,
          performed_at: fromLocalInput(when),
          duration_min: minutes ? Number(minutes) : null,
          rpe,
          notes: notes.trim() || undefined,
          exercises: rows,
        });
        if ("error" in res) setError(res.error);
        else router.replace(`/seance/${w.id}`);
      } catch {
        setError("Pas de réseau. Reste sur cette page et réessaie dès que ça capte.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Field label="Nom de la séance" id="title">
          <input id="title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>
        <div className="grid grid-cols-[1fr_104px] gap-3">
          <Field label="Début" id="when">
            <input id="when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={`${inputClass} px-3`} />
          </Field>
          <Field label="Durée (min)" id="minutes">
            <input id="minutes" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} placeholder="—" className={inputClass} />
          </Field>
        </div>
      </div>

      {exercises.map((e, i) => {
        const time = loadTypeOf(e) === "temps";
        return (
          <section key={e.key} aria-label={e.name} className="rounded-card bg-surface p-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-bold leading-snug">{e.name}</h2>
              <button type="button" onClick={() => setExercises((l) => l.filter((_, k) => k !== i))} className="press -mt-2.5 -mr-2 h-11 shrink-0 px-2 text-sm text-faint">
                Retirer
              </button>
            </div>
            <div className="mt-1 grid grid-cols-[20px_1fr_1fr_40px] items-center gap-2 text-sm text-faint">
              <span />
              <span className="text-center">kg</span>
              <span className="text-center">{time ? "secondes" : "reps"}</span>
              <span />
              {e.sets.map((s, j) => {
                const set = (p: Partial<Row>) => edit(i, (x) => ({ ...x, sets: x.sets.map((r, k) => (k === j ? { ...r, ...p } : r)) }));
                return (
                  <div key={j} className="contents">
                    <span>{j + 1}</span>
                    <input aria-label={`${e.name}, série ${j + 1}, kg`} inputMode="decimal" value={s.kg} placeholder="—" onFocus={(ev) => ev.target.select()} onChange={(ev) => set({ kg: ev.target.value })} className={cell} />
                    <input
                      aria-label={`${e.name}, série ${j + 1}, ${time ? "secondes" : "reps"}`}
                      inputMode="numeric"
                      value={s.reps}
                      onFocus={(ev) => ev.target.select()}
                      onChange={(ev) => set({ reps: ev.target.value.replace(/\D/g, "") })}
                      className={cell}
                    />
                    <button
                      type="button"
                      aria-label={`Supprimer la série ${j + 1} de ${e.name}`}
                      onClick={() => edit(i, (x) => ({ ...x, sets: x.sets.filter((_, k) => k !== j) }))}
                      className="press flex h-11 w-10 items-center justify-center text-faint"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => edit(i, (x) => ({ ...x, sets: [...x.sets, { kg: x.sets.at(-1)?.kg ?? "", reps: x.sets.at(-1)?.reps ?? "10" }] }))}
              className={`${buttonClass.quiet} mx-auto -mb-2`}
            >
              <Icon name="plus" size={16} /> Série
            </button>
          </section>
        );
      })}
      <button type="button" onClick={() => setAdding(true)} className={buttonClass.secondary}>
        <Icon name="plus" /> Ajouter un exercice
      </button>

      <EffortInput value={rpe} onChange={setRpe} />
      <Field label="Notes" id="notes">
        <textarea id="notes" rows={3} value={notes} maxLength={4000} onChange={(e) => setNotes(e.target.value)} className={`${inputClass} h-auto py-3`} />
      </Field>

      <div className="sticky bottom-0 -mx-5 flex flex-col gap-2 bg-bg px-5 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))]">
        {error && (
          <p role="alert" className="text-center text-[15px] text-warn">
            {error}
          </p>
        )}
        <button type="button" onClick={save} disabled={saving || !when} className={buttonClass.primary}>
          {saving ? "Enregistrement…" : "Enregistrer les corrections"}
        </button>
      </div>

      <AddExercise
        open={adding}
        onClose={() => setAdding(false)}
        known={known}
        lastSets={lastSets}
        onPick={(name) => {
          const last = lastSets[normalizeExerciseName(name)];
          setExercises((l) => [...l, { key: crypto.randomUUID(), name, load_type: loadTypeOf({ name }), sets: last ? toRows(last) : [{ kg: "", reps: "10" }] }]);
          setAdding(false);
        }}
      />
    </div>
  );
}

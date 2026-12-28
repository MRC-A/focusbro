"use client";

import { useState, useTransition } from "react";
import { EffortInput, Field, inputClass } from "@/components/Field";
import { buttonClass } from "@/components/ui";
import { fromLocalInput, parseDecimal } from "@/lib/datetime";
import { formatNumber } from "@/lib/format";
import { volume } from "@/lib/workouts/compare";
import { completedExercises, measuredMinutes, progressOf, startInput, type Draft } from "@/lib/workouts/session";
import { saveWorkout } from "../../actions";

/** Fin de séance : on vérifie, on dit comment c'était, on enregistre. */
export function FinishView({
  draft,
  onPatch,
  onBack,
  onSaved,
}: {
  draft: Draft;
  onPatch: (p: Partial<Draft>) => void;
  onBack: () => void;
  onSaved: (id: string) => void;
}) {
  const exercises = completedExercises(draft);
  const { done, total } = progressOf(draft);
  const [minutes, setMinutes] = useState(() => String(measuredMinutes(draft) ?? ""));
  const [start, setStart] = useState(() => startInput(draft));
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const vol = Math.round(volume(exercises));

  function save() {
    setError(null);
    const min = parseDecimal(minutes);
    startSaving(async () => {
      try {
        const res = await saveWorkout(
          {
            category: "muscu",
            title: draft.title.trim() || undefined,
            performed_at: fromLocalInput(start),
            duration_min: min ? Math.round(min) : null,
            rpe: draft.rpe ?? null,
            notes: draft.notes?.trim() || undefined,
            external_id: draft.id,
            exercises,
          },
          draft.planId,
        );
        if ("error" in res) setError(res.error);
        else onSaved(res.id);
      } catch {
        setError("Pas de réseau. Ta séance est gardée sur ce téléphone : réessaie dès que ça capte.");
      }
    });
  }

  return (
    <div className="flex min-h-dvh flex-col gap-5 pt-[calc(20px+env(safe-area-inset-top))] pb-[calc(20px+env(safe-area-inset-bottom))]">
      <header>
        <h1 className="font-display text-[30px] font-extrabold leading-tight">{done === total ? "Tout est fait" : "On s'arrête là ?"}</h1>
        <p className="mt-1 text-muted">
          {done} série{done > 1 ? "s" : ""}
          {vol > 0 && ` · ${formatNumber(vol)} kg soulevés`}
          {done < total && ` · ${total - done} non faite${total - done > 1 ? "s" : ""}, pas enregistrée${total - done > 1 ? "s" : ""}`}
        </p>
      </header>

      <EffortInput value={draft.rpe ?? null} onChange={(rpe) => onPatch({ rpe })} />

      <Field label="Une note pour la prochaine fois" id="notes">
        <textarea
          id="notes"
          rows={2}
          value={draft.notes ?? ""}
          onChange={(e) => onPatch({ notes: e.target.value })}
          placeholder="Ex. : épaule ok, dernière série dure"
          className={`${inputClass} h-auto py-3`}
        />
      </Field>

      <div className="flex flex-col gap-3 rounded-card bg-surface p-4">
        <Field label="Nom de la séance" id="title">
          <input id="title" value={draft.title} maxLength={120} onChange={(e) => onPatch({ title: e.target.value })} placeholder="Ex. : Dos et triceps" className={inputClass} />
        </Field>
        <div className="grid grid-cols-[1fr_104px] gap-3">
          <Field label="Début" id="start">
            <input id="start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={`${inputClass} px-3`} />
          </Field>
          <Field label="Durée (min)" id="minutes">
            <input id="minutes" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} placeholder="—" className={inputClass} />
          </Field>
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        {error && (
          <p role="alert" className="text-center text-[15px] text-warn">
            {error}
          </p>
        )}
        <button type="button" onClick={save} disabled={saving || exercises.length === 0 || !start} className={buttonClass.primary}>
          {saving ? "Enregistrement…" : "Enregistrer la séance"}
        </button>
        <button type="button" onClick={onBack} disabled={saving} className={buttonClass.quiet}>
          Revenir à la séance
        </button>
      </div>
    </div>
  );
}

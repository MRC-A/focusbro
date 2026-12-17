"use client";

import { useState, useTransition } from "react";
import { Field, RpeInput, inputClass } from "@/components/Field";
import { fromLocalInput, parseDecimal, toLocalInput } from "@/lib/datetime";
import { CARDIO_LABELS, CARDIO_TYPES, type CardioType } from "@/lib/workouts/schema";
import { saveWorkout } from "../../actions";

const WITH_DISTANCE: CardioType[] = ["course", "velo", "natation", "marche", "randonnee", "autre"];
const WITH_ELEVATION: CardioType[] = ["course", "velo", "randonnee", "marche"];

type PlanDefaults = { id: string; title: string; duration_min: number | null; distance_km: number | null };

const fmt = (n: number | null) => (n === null ? undefined : String(n).replace(".", ","));

export function CardioForm({ initialType, plan }: { initialType: CardioType; plan?: PlanDefaults }) {
  const [type, setType] = useState<CardioType>(initialType);
  const [rpe, setRpe] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const [defaultDate] = useState(() => toLocalInput());

  function submit(form: FormData) {
    setError(null);
    const get = (k: string) => String(form.get(k) ?? "");
    const int = (k: string) => {
      const n = parseDecimal(get(k));
      return n === null ? null : Math.round(n);
    };
    const duration = int("duration_min");
    if (!duration) {
      setError("Indique au moins la durée.");
      return;
    }
    startSaving(async () => {
      const res = await saveWorkout({
        category: "cardio",
        cardio_type: type,
        title: get("title").trim() || undefined,
        performed_at: fromLocalInput(get("performed_at")),
        duration_min: duration,
        distance_km: WITH_DISTANCE.includes(type) ? parseDecimal(get("distance_km")) : null,
        elevation_m: WITH_ELEVATION.includes(type) ? int("elevation_m") : null,
        avg_hr: int("avg_hr"),
        rpe,
        notes: get("notes").trim() || undefined,
      }, plan?.id);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <form action={submit} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted">Activité</legend>
        <div className="flex flex-wrap gap-2">
          {CARDIO_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setType(t)}
              className={`h-11 rounded-full border px-4 text-sm ${
                type === t ? "border-cardio bg-cardio text-bg font-semibold" : "border-line bg-surface text-muted"
              }`}
            >
              {CARDIO_LABELS[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4">
        <Field label="Titre (optionnel)" id="title">
          <input
            id="title"
            name="title"
            defaultValue={plan?.title || undefined}
            placeholder={type === "padel" ? "Ex. : Match au club" : "Ex. : Footing facile"}
            className={inputClass}
          />
        </Field>
        <Field label="Date et heure" id="performed_at">
          <input id="performed_at" name="performed_at" type="datetime-local" defaultValue={defaultDate} required className={inputClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Durée (min)" id="duration_min">
            <input
              id="duration_min"
              name="duration_min"
              inputMode="numeric"
              required
              defaultValue={fmt(plan?.duration_min ?? null)}
              className={inputClass}
            />
          </Field>
          {WITH_DISTANCE.includes(type) && (
            <Field label="Distance (km)" id="distance_km">
              <input
                id="distance_km"
                name="distance_km"
                inputMode="decimal"
                defaultValue={fmt(plan?.distance_km ?? null)}
                className={inputClass}
              />
            </Field>
          )}
          {WITH_ELEVATION.includes(type) && (
            <Field label="Dénivelé + (m)" id="elevation_m">
              <input id="elevation_m" name="elevation_m" inputMode="numeric" className={inputClass} />
            </Field>
          )}
          <Field label="FC moyenne" id="avg_hr">
            <input id="avg_hr" name="avg_hr" inputMode="numeric" className={inputClass} />
          </Field>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4">
        <RpeInput value={rpe} onChange={setRpe} />
        <Field label="Notes" id="notes">
          <textarea id="notes" name="notes" rows={2} placeholder="Ex. : jambes lourdes, bon rythme" className={`${inputClass} h-auto py-3`} />
        </Field>
      </div>

      {error && (
        <p role="alert" className="text-sm text-warn">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className="rounded-[14px] bg-accent py-3.5 text-base font-bold text-bg disabled:opacity-60">
        {saving ? "Enregistrement…" : "Enregistrer"}
      </button>
    </form>
  );
}

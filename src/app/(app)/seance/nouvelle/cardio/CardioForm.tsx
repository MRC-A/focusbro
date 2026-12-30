"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { EffortInput, Field, inputClass } from "@/components/Field";
import { buttonClass } from "@/components/ui";
import { fromLocalInput, parseDecimal, toLocalInput } from "@/lib/datetime";
import { pace, speed } from "@/lib/workouts/advice";
import { CARDIO_LABELS, type CardioType } from "@/lib/workouts/schema";
import { saveWorkout, updateWorkout } from "../../actions";

const WITH_DISTANCE: CardioType[] = ["course", "velo", "natation", "marche", "randonnee", "autre"];
const WITH_ELEVATION: CardioType[] = ["course", "velo", "randonnee", "marche"];

export type CardioValues = {
  type: CardioType;
  title: string;
  duration_min: number | null;
  distance_km: number | null;
  performed_at?: string;
  elevation_m?: number | null;
  avg_hr?: number | null;
  rpe?: number | null;
  notes?: string;
};

const str = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
const big = `${inputClass} font-display h-[72px] text-[30px] font-extrabold`;

export function CardioForm({ order, initial, planId, editId }: { order: CardioType[]; initial: CardioValues; planId?: string; editId?: string }) {
  const router = useRouter();
  const [type, setType] = useState(initial.type);
  const [duration, setDuration] = useState(str(initial.duration_min));
  const [distance, setDistance] = useState(str(initial.distance_km));
  const [elevation, setElevation] = useState(str(initial.elevation_m));
  const [rpe, setRpe] = useState<number | null>(initial.rpe ?? null);
  const [allTypes, setAllTypes] = useState(false);
  const [when, setWhen] = useState(() => toLocalInput(initial.performed_at ? new Date(initial.performed_at) : new Date()));
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  // Un seul identifiant par saisie : renvoyer après une coupure réseau ne crée pas de doublon.
  const [externalId] = useState(() => crypto.randomUUID());

  const withDistance = WITH_DISTANCE.includes(type);
  const min = parseDecimal(duration);
  const km = withDistance ? parseDecimal(distance) : null;
  const rate = type === "velo" ? speed(min, km) : pace(min, km);
  const visible = allTypes ? order : [...new Set([...order.slice(0, 3), type])];
  const more = Boolean(initial.title || initial.notes || (initial.elevation_m && initial.type !== "course") || initial.avg_hr);

  function submit(form: FormData) {
    setError(null);
    const get = (k: string) => String(form.get(k) ?? "").trim();
    const int = (k: string) => {
      const n = parseDecimal(get(k));
      return n === null ? null : Math.round(n);
    };
    const climb = parseDecimal(elevation);
    if (!min) return setError("Indique au moins la durée.");
    const input = {
      category: "cardio" as const,
      cardio_type: type,
      title: get("title") || undefined,
      performed_at: fromLocalInput(when),
      duration_min: Math.round(min),
      distance_km: km,
      elevation_m: WITH_ELEVATION.includes(type) ? (climb === null ? null : Math.round(climb)) : null,
      avg_hr: int("avg_hr"),
      rpe,
      notes: get("notes") || undefined,
    };
    startSaving(async () => {
      try {
        const res = editId ? await updateWorkout(editId, input) : await saveWorkout({ ...input, external_id: externalId }, planId);
        if ("error" in res) setError(res.error);
        else router.replace(`/seance/${res.id}${editId ? "" : "?nouvelle=1"}`);
      } catch {
        setError("Pas de réseau. Reste sur cette page et réessaie dès que ça capte.");
      }
    });
  }

  // En course, le dénivelé sert au score : il est à côté de la distance plutôt que replié.
  const elevationField = (
    <Field label="Dénivelé + (m)" id="elevation_m">
      <input id="elevation_m" inputMode="numeric" value={elevation} onChange={(e) => setElevation(e.target.value)} className={inputClass} />
    </Field>
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(new FormData(e.currentTarget));
      }}
      className="flex flex-col gap-6"
    >
      <fieldset>
        <legend className="sr-only">Activité</legend>
        <div className="flex flex-wrap gap-2">
          {visible.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setType(t)}
              className={`press h-11 rounded-full px-4 text-[15px] font-semibold ${type === t ? "bg-cardio text-bg" : "bg-surface text-muted"}`}
            >
              {CARDIO_LABELS[t]}
            </button>
          ))}
          {!allTypes && (
            <button type="button" onClick={() => setAllTypes(true)} className="press h-11 rounded-full px-3 text-[15px] text-muted">
              Autres…
            </button>
          )}
        </div>
      </fieldset>

      <div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Durée (min)" id="duration_min">
            <input id="duration_min" inputMode="decimal" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="0" className={big} />
          </Field>
          {withDistance && (
            <Field label="Distance (km)" id="distance_km">
              <input id="distance_km" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="0" className={big} />
            </Field>
          )}
        </div>
        {withDistance && (
          <p className="mt-2 h-6 text-[15px] text-muted" aria-live="polite">
            {rate && (
              <>
                {type === "velo" ? "Vitesse" : "Allure"} <b className="text-ink">{rate}</b>
              </>
            )}
          </p>
        )}
      </div>

      {type === "course" && elevationField}

      <EffortInput value={rpe} onChange={setRpe} />

      <Field label="Quand" id="performed_at">
        <input id="performed_at" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required className={inputClass} />
      </Field>

      <details open={more || undefined} className="group">
        <summary className="press flex h-11 cursor-pointer list-none items-center text-[15px] font-semibold text-muted [&::-webkit-details-marker]:hidden">
          Titre, notes{WITH_ELEVATION.includes(type) && type !== "course" ? ", dénivelé" : ""}, fréquence cardiaque
        </summary>
        <div className="mt-2 flex flex-col gap-4">
          <Field label="Titre" id="title">
            <input id="title" name="title" maxLength={120} defaultValue={initial.title} placeholder={type === "padel" ? "Ex. : Match au club" : "Ex. : Footing facile"} className={inputClass} />
          </Field>
          <Field label="Notes" id="notes">
            <textarea id="notes" name="notes" rows={2} defaultValue={initial.notes} placeholder="Ex. : jambes lourdes, bon rythme" className={`${inputClass} h-auto py-3`} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            {WITH_ELEVATION.includes(type) && type !== "course" && elevationField}
            <Field label="FC moyenne" id="avg_hr">
              <input id="avg_hr" name="avg_hr" inputMode="numeric" defaultValue={str(initial.avg_hr)} className={inputClass} />
            </Field>
          </div>
        </div>
      </details>

      <div className="flex flex-col gap-2">
        {error && (
          <p role="alert" className="text-center text-[15px] text-warn">
            {error}
          </p>
        )}
        <button type="submit" disabled={saving || !when} className={buttonClass.primary}>
          {saving ? "Enregistrement…" : editId ? "Enregistrer les corrections" : "Enregistrer"}
        </button>
      </div>
    </form>
  );
}

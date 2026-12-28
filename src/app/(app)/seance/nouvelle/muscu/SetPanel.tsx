"use client";

import { Icon } from "@/components/ui";
import { PlateStack } from "@/components/PlateStack";
import { parseDecimal } from "@/lib/datetime";
import { nearestLoads, plateDiff, platesPerSide, stepLoad, type Equipment, type LoadType } from "@/lib/workouts/loads";
import { fmtInput, type DraftExercise } from "@/lib/workouts/session";

const list = (plates: number[]) => plates.map((p) => fmtInput(p)).join(" + ");

function Stepper({
  label,
  unit,
  value,
  placeholder,
  decimal,
  warn,
  onChange,
  onStep,
}: {
  label: string;
  unit?: string;
  value: string;
  placeholder?: string;
  decimal?: boolean;
  warn?: boolean;
  onChange: (v: string) => void;
  onStep: (dir: 1 | -1) => void;
}) {
  const btn = "press flex h-16 w-[72px] shrink-0 items-center justify-center rounded-control bg-raised text-ink";
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label={`Baisser : ${label}`} onClick={() => onStep(-1)} className={btn}>
        <Icon name="minus" size={26} />
      </button>
      <label className="flex min-w-0 flex-1 flex-col items-center">
        <span className="text-[13px] text-faint">{label}</span>
        <span className="flex w-full items-baseline justify-center">
          <input
            aria-label={label}
            inputMode={decimal ? "decimal" : "numeric"}
            value={value}
            placeholder={placeholder}
            onFocus={(e) => e.target.select()}
            onChange={(e) => onChange(e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, ""))}
            style={{ width: `${Math.max(1.4, [...(value || placeholder || "")].reduce((w, c) => w + (/[.,]/.test(c) ? 0.34 : 0.72), 0.12))}em` }}
            className={`font-display min-w-0 rounded-lg bg-transparent p-0 text-center font-extrabold leading-[1.05] tabular-nums placeholder:text-faint focus:outline-none focus-visible:outline-2 ${
              value ? "text-[46px]" : "text-[21px]"
            } ${warn ? "text-warn" : ""}`}
          />
          {unit && value && <span className="text-[17px] font-semibold text-faint">{unit}</span>}
        </span>
      </label>
      <button type="button" aria-label={`Monter : ${label}`} onClick={() => onStep(1)} className={btn}>
        <Icon name="plus" size={26} />
      </button>
    </div>
  );
}

/** La série en cours : charge, disques à monter, reps. */
export function SetPanel({
  exercise,
  index,
  equipment,
  mounted,
  onKg,
  onReps,
}: {
  exercise: DraftExercise;
  index: number;
  equipment: Equipment | null;
  /** Disques déjà sur la barre ou les haltères, d'après la dernière série faite. */
  mounted: number[] | null;
  onKg: (v: string) => void;
  onReps: (v: string) => void;
}) {
  const set = exercise.sets[index];
  const type: LoadType = exercise.loadType;
  const kg = parseDecimal(set.kg);
  const loaded = type === "barre" || type === "halteres";
  const plates = loaded && kg !== null ? platesPerSide(equipment, type, kg) : null;
  const near = loaded && equipment && kg !== null && !plates ? nearestLoads(equipment, type, kg) : null;
  const diff = plates && mounted ? plateDiff(mounted, plates) : null;
  const same = diff && diff.add.length === 0 && diff.remove.length === 0;
  const where = type === "halteres" ? "de chaque côté des haltères" : "de chaque côté";

  const stepReps = (dir: 1 | -1) => {
    const n = Number.parseInt(set.reps || "0", 10);
    const by = type === "temps" ? 5 : 1;
    onReps(String(Math.max(0, n + dir * by)));
  };

  return (
    <div className="flex flex-col gap-4">
      <Stepper
        label={type === "halteres" ? "Par haltère" : loaded || type === "autre" ? "Charge" : "Lest"}
        unit="kg"
        value={set.kg}
        placeholder={type === "pdc" || type === "temps" ? "Poids du corps" : "0"}
        decimal
        warn={Boolean(near)}
        onChange={onKg}
        onStep={(dir) => onKg(fmtInput(stepLoad(equipment, type, kg, dir)))}
      />

      {plates && (
        <div className="flex items-center gap-4 rounded-control bg-surface px-4 py-1.5">
          <PlateStack plates={plates} added={diff && !same ? diff.add : []} />
          <p className="min-w-0 flex-1 text-[15px] leading-snug">
            {plates.length === 0 ? (
              <b className="font-bold">{type === "barre" ? "Barre seule" : "Haltères à vide"}</b>
            ) : (
              <>
                <b className="font-bold">{list(plates)}</b> <span className="text-muted">{where}</span>
              </>
            )}
            {diff && (
              <span className={`block ${same ? "text-faint" : "text-warn"}`}>
                {same
                  ? "Déjà en place"
                  : [diff.remove.length && `Enlève ${list(diff.remove)}`, diff.add.length && `${diff.remove.length ? "ajoute" : "Ajoute"} ${list(diff.add)}`]
                      .filter(Boolean)
                      .join(", ")}
              </span>
            )}
          </p>
        </div>
      )}

      {near && (
        <div className="flex items-center gap-2 rounded-control bg-surface px-4 py-3 text-[15px]">
          <span className="flex-1 text-muted">Impossible avec tes disques. Choisis :</span>
          {[near.below, near.above]
            .filter((v): v is number => v !== undefined)
            .map((v) => (
              <button key={v} type="button" onClick={() => onKg(fmtInput(v))} className="press h-11 rounded-[11px] bg-raised px-3 font-bold tabular-nums">
                {fmtInput(v)} kg
              </button>
            ))}
        </div>
      )}

      <Stepper
        label={type === "temps" ? "Secondes" : "Répétitions"}
        value={set.reps}
        placeholder="0"
        onChange={onReps}
        onStep={stepReps}
      />
    </div>
  );
}

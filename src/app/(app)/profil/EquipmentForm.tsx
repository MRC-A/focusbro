"use client";

import { useState, useTransition } from "react";
import { inputClass } from "@/components/Field";
import { buttonClass, Icon } from "@/components/ui";
import { parseDecimal } from "@/lib/datetime";
import { describeEquipment, type Equipment } from "@/lib/workouts/loads";
import { saveEquipment } from "./actions";

type Row = { kg: string; count: string };

const fmt = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
const DEFAULT_PLATES: Row[] = [
  { kg: "10", count: "" },
  { kg: "5", count: "" },
  { kg: "2", count: "" },
  { kg: "1", count: "" },
];

export function EquipmentForm({ equipment }: { equipment: Equipment | null }) {
  const [editing, setEditing] = useState(false);
  const [bar, setBar] = useState(fmt(equipment?.bar_kg));
  const [dumbbell, setDumbbell] = useState(fmt(equipment?.dumbbell_kg));
  const [plates, setPlates] = useState<Row[]>(
    equipment?.plates.length ? equipment.plates.map((p) => ({ kg: fmt(p.kg), count: String(p.count) })) : DEFAULT_PLATES,
  );
  const [message, setMessage] = useState<{ tone: "good" | "warn"; text: string } | null>(null);
  const [saving, startSaving] = useTransition();

  function submit() {
    setMessage(null);
    const payload = {
      bar_kg: parseDecimal(bar),
      dumbbell_kg: parseDecimal(dumbbell),
      plates: plates
        .map((p) => ({ kg: parseDecimal(p.kg), count: Number.parseInt(p.count || "0", 10) }))
        .filter((p): p is { kg: number; count: number } => p.kg !== null && p.kg > 0 && Number.isFinite(p.count)),
    };
    startSaving(async () => {
      const res = await saveEquipment(payload);
      if (res.status === "saved") {
        setEditing(false);
        setMessage({ tone: "good", text: "Matériel enregistré." });
      } else setMessage({ tone: "warn", text: res.message ?? "Enregistrement impossible." });
    });
  }

  if (!editing) {
    return (
      <section aria-labelledby="equipment-title" className="flex flex-col gap-3 rounded-card bg-surface p-4">
        <h2 id="equipment-title" className="text-[17px] font-bold">
          Mon matériel
        </h2>
        {message && (
          <p role="status" className={`text-sm ${message.tone === "good" ? "text-good" : "text-warn"}`}>
            {message.text}
          </p>
        )}
        <p className="text-[15px] text-muted">
          {equipment
            ? describeEquipment(equipment)
            : "Indique ta barre, tes haltères et tes disques : la saisie te proposera seulement des charges faisables, avec le chargement par côté."}
        </p>
        <button type="button" onClick={() => setEditing(true)} className={buttonClass.secondary}>
          {equipment ? "Modifier" : "Renseigner mon matériel"}
        </button>
      </section>
    );
  }

  return (
    <section aria-labelledby="equipment-title" className="flex flex-col gap-4 rounded-card bg-surface p-4">
      <h2 id="equipment-title" className="text-[17px] font-bold">
        Mon matériel
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bar_kg" className="text-[15px] text-muted">
            Barre à vide (kg)
          </label>
          <input id="bar_kg" inputMode="decimal" value={bar} onChange={(e) => setBar(e.target.value)} placeholder="Ex. : 8,7" className={inputClass} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="dumbbell_kg" className="text-[15px] text-muted">
            Haltère à vide (kg)
          </label>
          <input
            id="dumbbell_kg"
            inputMode="decimal"
            value={dumbbell}
            onChange={(e) => setDumbbell(e.target.value)}
            placeholder="Ex. : 2"
            className={inputClass}
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[15px] text-muted">Disques (nombre total, tous côtés confondus)</legend>
        {plates.map((p, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_44px] items-center gap-2">
            <input
              aria-label={`Poids du disque ${i + 1} (kg)`}
              inputMode="decimal"
              value={p.kg}
              onChange={(e) => setPlates((rows) => rows.map((r, k) => (k === i ? { ...r, kg: e.target.value } : r)))}
              placeholder="kg"
              className={inputClass}
            />
            <input
              aria-label={`Nombre de disques de ${p.kg || "?"} kg`}
              inputMode="numeric"
              value={p.count}
              onChange={(e) => setPlates((rows) => rows.map((r, k) => (k === i ? { ...r, count: e.target.value } : r)))}
              placeholder="nombre"
              className={inputClass}
            />
            <button
              type="button"
              aria-label={`Retirer les disques de ${p.kg || "?"} kg`}
              onClick={() => setPlates((rows) => rows.filter((_, k) => k !== i))}
              className="press flex h-11 w-11 items-center justify-center text-faint"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setPlates((rows) => [...rows, { kg: "", count: "" }])}
          className={buttonClass.quiet}
        >
          + Disque
        </button>
      </fieldset>

      {message?.tone === "warn" && (
        <p role="alert" className="text-[15px] text-warn">
          {message.text}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" onClick={() => setEditing(false)} className={`${buttonClass.secondary} h-14 flex-1`}>
          Annuler
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={saving}
          className={`${buttonClass.primary} flex-[2]`}
        >
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
    </section>
  );
}

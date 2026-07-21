"use client";

import type { MusculationExercice, MusculationMetrics } from "@/lib/types";

function emptyExercice(): MusculationExercice {
  return { nom: "", series: 1, repetitions: undefined, poids: undefined, dureeSecondes: undefined };
}

export function MusculationFields({
  value,
  onChange,
}: {
  value: MusculationMetrics;
  onChange: (metrics: MusculationMetrics) => void;
}) {
  function updateExercice(index: number, changes: Partial<MusculationExercice>) {
    const exercices = value.exercices.map((exercice, i) =>
      i === index ? { ...exercice, ...changes } : exercice,
    );
    onChange({ exercices });
  }

  function removeExercice(index: number) {
    onChange({ exercices: value.exercices.filter((_, i) => i !== index) });
  }

  function addExercice() {
    onChange({ exercices: [...value.exercices, emptyExercice()] });
  }

  return (
    <div className="flex flex-col gap-4">
      {value.exercices.map((exercice, index) => (
        <div
          key={index}
          className="flex flex-col gap-2 rounded-lg border border-neutral-300 p-3"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Exercice (ex: développé couché)"
              value={exercice.nom}
              onChange={(e) => updateExercice(index, { nom: e.target.value })}
              className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => removeExercice(index)}
              className="rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-500 hover:border-red-400 hover:text-red-500"
              aria-label="Supprimer l'exercice"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-neutral-500">
              Séries
              <input
                type="number"
                min={1}
                value={exercice.series}
                onChange={(e) =>
                  updateExercice(index, { series: Number(e.target.value || 0) })
                }
                className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-neutral-500">
              Répétitions
              <input
                type="number"
                min={0}
                value={exercice.repetitions ?? ""}
                onChange={(e) =>
                  updateExercice(index, {
                    repetitions: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-neutral-500">
              Poids (kg)
              <input
                type="number"
                min={0}
                value={exercice.poids ?? ""}
                onChange={(e) =>
                  updateExercice(index, {
                    poids: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-neutral-500">
              Temps (sec, gainage)
              <input
                type="number"
                min={0}
                value={exercice.dureeSecondes ?? ""}
                onChange={(e) =>
                  updateExercice(index, {
                    dureeSecondes: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
                className="rounded-lg border border-neutral-300 px-3 py-2 text-sm"
              />
            </label>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={addExercice}
        className="rounded-lg border border-dashed border-neutral-400 py-2 text-sm text-neutral-600 hover:border-neutral-600"
      >
        + Ajouter un exercice
      </button>
    </div>
  );
}

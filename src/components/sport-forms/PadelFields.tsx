"use client";

import { DureeInput } from "@/components/DureeInput";
import type { PadelMetrics } from "@/lib/types";

export function PadelFields({
  value,
  onChange,
}: {
  value: PadelMetrics;
  onChange: (metrics: PadelMetrics) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <DureeInput
        value={value.dureeMinutes}
        onChange={(dureeMinutes) => onChange({ ...value, dureeMinutes })}
      />
      <div>
        <label className="mb-2 block text-sm font-medium text-neutral-700">
          Score (optionnel)
        </label>
        <input
          type="text"
          placeholder="ex: 6-4 6-2"
          value={value.score ?? ""}
          onChange={(e) =>
            onChange({ ...value, score: e.target.value || undefined })
          }
          className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
      </div>
    </div>
  );
}

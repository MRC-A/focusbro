"use client";

import { SPORT_LABELS } from "@/lib/constants";
import type { Sport } from "@/lib/types";

const SPORTS = Object.entries(SPORT_LABELS) as [Sport, string][];

export function SportSelector({
  value,
  onChange,
}: {
  value: Sport;
  onChange: (sport: Sport) => void;
}) {
  return (
    <div className="flex gap-2">
      {SPORTS.map(([sport, label]) => (
        <button
          key={sport}
          type="button"
          onClick={() => onChange(sport)}
          className={`flex-1 rounded-lg border px-4 py-3 text-sm font-medium transition-colors ${
            value === sport
              ? "border-neutral-900 bg-neutral-900 text-white"
              : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

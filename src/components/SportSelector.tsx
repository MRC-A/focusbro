"use client";

import type { Sport } from "@/lib/types";

const SPORTS: { value: Sport; label: string }[] = [
  { value: "padel", label: "Padel" },
  { value: "musculation", label: "Musculation" },
  { value: "futsal", label: "Futsal" },
];

export function SportSelector({
  value,
  onChange,
}: {
  value: Sport;
  onChange: (sport: Sport) => void;
}) {
  return (
    <div className="flex gap-2">
      {SPORTS.map((sport) => (
        <button
          key={sport.value}
          type="button"
          onClick={() => onChange(sport.value)}
          className={`flex-1 rounded-lg border px-4 py-3 text-sm font-medium transition-colors ${
            value === sport.value
              ? "border-neutral-900 bg-neutral-900 text-white"
              : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-400"
          }`}
        >
          {sport.label}
        </button>
      ))}
    </div>
  );
}

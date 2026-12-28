"use client";

import { useMemo, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { Icon } from "@/components/ui";
import { formatSets } from "@/lib/workouts/compare";
import { COMMON_EXERCISES, isWarmup, normalizeExerciseName } from "@/lib/workouts/names";
import type { SetRow } from "@/lib/workouts/types";

/** Choisir un exercice : les tiens d'abord, puis les classiques, ou un nom libre. */
export function AddExercise({
  open,
  onClose,
  onPick,
  known,
  lastSets,
  title = "Ajouter un exercice",
}: {
  open: boolean;
  onClose: () => void;
  onPick: (name: string) => void;
  known: string[];
  lastSets: Record<string, SetRow[]>;
  title?: string;
}) {
  const [query, setQuery] = useState("");
  const all = useMemo(() => {
    const seen = new Set<string>();
    return [...known.filter((n) => !isWarmup(n)), ...COMMON_EXERCISES].filter((n) => {
      const k = normalizeExerciseName(n);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [known]);
  const words = normalizeExerciseName(query).split(" ").filter(Boolean);
  const matches = all.filter((n) => words.every((w) => normalizeExerciseName(n).includes(w)));
  const exact = matches.some((n) => normalizeExerciseName(n) === normalizeExerciseName(query));

  const pick = (name: string) => {
    onPick(name);
    setQuery("");
  };

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="sticky top-0 z-10 bg-surface pb-3">
        <label className="flex h-12 items-center gap-2 rounded-control bg-bg px-4 text-faint focus-within:outline-2 focus-within:outline-ink">
          <Icon name="search" />
          <input
            aria-label="Chercher un exercice"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={80}
            autoComplete="off"
            enterKeyHint="search"
            placeholder="Chercher ou écrire un nom"
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] text-ink placeholder:text-faint focus:outline-none"
          />
        </label>
      </div>
      <ul className="min-h-[46dvh]">
        {query.trim() && !exact && (
          <li>
            <button type="button" onClick={() => pick(query.trim())} className="press flex min-h-14 w-full items-center gap-3 text-left font-semibold">
              <Icon name="plus" className="text-accent" />
              Créer « {query.trim()} »
            </button>
          </li>
        )}
        {matches.map((n) => {
          const last = lastSets[normalizeExerciseName(n)];
          return (
            <li key={n} className="border-t border-raised first:border-t-0">
              <button type="button" onClick={() => pick(n)} className="press flex min-h-14 w-full flex-col justify-center py-2 text-left">
                <span className="font-semibold">{n}</span>
                {last && <span className="text-sm text-faint">{formatSets(last)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

"use client";

import { useState } from "react";
import { SportSelector } from "@/components/SportSelector";
import { RessentiSelector } from "@/components/RessentiSelector";
import { PadelFields } from "@/components/sport-forms/PadelFields";
import { MusculationFields } from "@/components/sport-forms/MusculationFields";
import { FutsalFields } from "@/components/sport-forms/FutsalFields";
import { useToast } from "@/components/Toast";
import { addEntry } from "@/lib/entries";
import type {
  EntryMetrics,
  FutsalMetrics,
  MusculationMetrics,
  PadelMetrics,
  Sport,
} from "@/lib/types";

function defaultMetrics(sport: Sport): EntryMetrics {
  switch (sport) {
    case "padel":
      return { dureeMinutes: 0 } satisfies PadelMetrics;
    case "musculation":
      return { exercices: [] } satisfies MusculationMetrics;
    case "futsal":
      return { dureeMinutes: 0 } satisfies FutsalMetrics;
  }
}

export function EntryForm() {
  const { showToast } = useToast();
  const [sport, setSport] = useState<Sport>("padel");
  const [metrics, setMetrics] = useState<EntryMetrics>(defaultMetrics("padel"));
  const [ressenti, setRessenti] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  function handleSportChange(newSport: Sport) {
    setSport(newSport);
    setMetrics(defaultMetrics(newSport));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await addEntry({
        sport,
        date: new Date().toISOString(),
        ressenti,
        metrics,
      });
      showToast("Séance enregistrée ✓");
      setMetrics(defaultMetrics(sport));
      setRessenti(undefined);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <SportSelector value={sport} onChange={handleSportChange} />

      {sport === "padel" && (
        <PadelFields value={metrics as PadelMetrics} onChange={setMetrics} />
      )}
      {sport === "musculation" && (
        <MusculationFields
          value={metrics as MusculationMetrics}
          onChange={setMetrics}
        />
      )}
      {sport === "futsal" && (
        <FutsalFields value={metrics as FutsalMetrics} onChange={setMetrics} />
      )}

      <RessentiSelector value={ressenti} onChange={setRessenti} />

      <button
        type="submit"
        disabled={saving}
        className="rounded-lg bg-neutral-900 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {saving ? "Enregistrement..." : "Enregistrer"}
      </button>
    </form>
  );
}

"use client";

import { DureeInput } from "@/components/DureeInput";
import type { FutsalMetrics } from "@/lib/types";

export function FutsalFields({
  value,
  onChange,
}: {
  value: FutsalMetrics;
  onChange: (metrics: FutsalMetrics) => void;
}) {
  return (
    <DureeInput
      value={value.dureeMinutes}
      onChange={(dureeMinutes) => onChange({ ...value, dureeMinutes })}
    />
  );
}

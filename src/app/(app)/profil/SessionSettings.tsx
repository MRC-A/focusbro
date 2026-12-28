"use client";

import { useSyncExternalStore } from "react";
import { armSound, beep, defaultRest, setDefaultRest, setSoundOn, soundOn, subscribeSettings } from "@/lib/session-device";

const RESTS = [60, 90, 120, 180];
const label = (s: number) => (s % 60 ? `${Math.floor(s / 60)} min ${s % 60}` : `${s / 60} min`);

/** Réglages gardés sur l'appareil : son de fin de repos, durée de repos par défaut. */
export function SessionSettings() {
  const sound = useSyncExternalStore(subscribeSettings, soundOn, () => true);
  const rest = useSyncExternalStore(subscribeSettings, defaultRest, () => 90);
  return (
    <section aria-labelledby="session-title" className="flex flex-col gap-4 rounded-card bg-surface p-4">
      <h2 id="session-title" className="text-[17px] font-bold">
        Pendant la séance
      </h2>
      <button
        type="button"
        role="switch"
        aria-checked={sound}
        onClick={() => {
          setSoundOn(!sound);
          if (!sound) {
            armSound();
            setTimeout(beep, 80);
          }
        }}
        className="flex min-h-11 items-center justify-between gap-3 text-left"
      >
        <span>
          <span className="block font-semibold">Bip de fin de repos</span>
          <span className="block text-sm text-faint">Se mélange à ta musique, muet si l&apos;iPhone est en silencieux</span>
        </span>
        <span aria-hidden="true" className={`flex h-8 w-[52px] shrink-0 rounded-full p-1 transition-colors ${sound ? "bg-good" : "bg-line"}`}>
          <span className={`h-6 w-6 rounded-full bg-ink transition-transform ${sound ? "translate-x-5" : ""}`} />
        </span>
      </button>
      <fieldset>
        <legend className="mb-2 font-semibold">Repos par défaut</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {RESTS.map((r) => (
            <button key={r} type="button" aria-pressed={rest === r} onClick={() => setDefaultRest(r)} className={`press h-11 rounded-[11px] text-[14px] font-semibold ${rest === r ? "bg-ink text-bg" : "bg-raised text-muted"}`}>
              {label(r)}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-faint">Un exercice peut avoir son propre repos, il passe avant.</p>
      </fieldset>
    </section>
  );
}

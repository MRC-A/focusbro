"use client";

import { useEffect, useRef, useState } from "react";
import { beep } from "@/lib/session-device";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Chrono de repos, juste au-dessus de la série qui vient. */
export function RestBar({
  end,
  total,
  onAdjust,
  onDone,
}: {
  end: number;
  total: number;
  onAdjust: (seconds: number) => void;
  onDone: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const rang = useRef(false);

  useEffect(() => {
    rang.current = Date.now() >= end;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= end && !rang.current) {
        rang.current = true;
        if (t - end < 3000) beep();
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [end]);

  const left = Math.max(0, Math.ceil((end - now) / 1000));
  const over = left === 0;
  const small = "press h-11 rounded-[11px] px-2.5 text-[15px] font-semibold";

  return (
    <div className={`relative flex h-16 items-center gap-1.5 overflow-hidden rounded-control pr-2 pl-4 ${over ? "bg-good text-bg" : "bg-raised"}`}>
      {!over && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 bg-line transition-[width] duration-300 ease-linear"
          style={{ width: `${Math.min(100, ((end - now) / (total * 1000)) * 100)}%` }}
        />
      )}
      <span role="timer" aria-label={over ? "Repos terminé" : `Repos, encore ${left} secondes`} className="relative flex flex-1 items-baseline gap-2">
        {over ? (
          <span className="text-[17px] font-bold">Repos fini, à toi</span>
        ) : (
          <>
            <span className="font-display text-[32px] font-extrabold leading-none tabular-nums">{clock(left)}</span>
            <span className="text-sm text-muted">repos</span>
          </>
        )}
      </span>
      {!over && (
        <>
          <button type="button" onClick={() => onAdjust(-15)} aria-label="Enlever 15 secondes" className={`relative ${small}`}>
            −15
          </button>
          <button type="button" onClick={() => onAdjust(15)} aria-label="Ajouter 15 secondes" className={`relative ${small}`}>
            +15
          </button>
        </>
      )}
      <button type="button" onClick={onDone} className={`relative ${small}`}>
        {over ? "OK" : "Passer"}
      </button>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type WeekSession = { id: string; title: string; day: string; value: string; cat: "muscu" | "cardio" };

export type WeekBar = {
  value: number;
  /** Valeur affichée au-dessus de la barre ("2,1"). */
  short: string;
  /** Valeur complète ("2,1 t"). */
  long: string;
  /** Libellé sous la barre ("8 déc.", "en cours" ou ""). */
  tick: string;
  /** "du 8 au 14 déc." */
  range: string;
  sessions: WeekSession[];
};

type Props = {
  title: string;
  bars: WeekBar[];
  max: number;
  goal: number | null;
  color: string;
};

export function WeeklyBars({ title, bars, max, goal, color }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const week = selected === null ? null : bars[selected];

  useEffect(() => {
    if (selected === null) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative flex h-[136px] items-end gap-1" role="group" aria-label={`${title}, touche une barre pour le détail`}>
        {goal !== null && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-faint/60"
            style={{ bottom: `${(goal / max) * 120}px` }}
          />
        )}
        {bars.map((b, i) => {
          const active = i === selected;
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSelected(active ? null : i)}
              aria-haspopup="dialog"
              aria-expanded={active}
              aria-label={`Semaine ${b.range} : ${b.long}`}
              className="flex h-full flex-1 flex-col items-center justify-end gap-0.5 outline-none"
            >
              {b.value > 0 && (
                <span className={`text-[10px] leading-none tabular-nums ${active ? "font-semibold text-ink" : "text-muted"}`}>{b.short}</span>
              )}
              <span
                className={`block w-full rounded-t-[4px] rounded-b-[2px] transition-opacity ${b.value ? color : "bg-line"} ${
                  b.value && selected !== null && !active ? "opacity-45" : b.value && selected === null && i < bars.length - 1 ? "opacity-70" : ""
                }`}
                style={{ height: `${Math.max(3, Math.round((b.value / max) * 120))}px` }}
              />
            </button>
          );
        })}
      </div>
      <div className="flex gap-1 text-[10px] text-faint" aria-hidden="true">
        {bars.map((b, i) => (
          <span key={i} className={`flex flex-1 justify-center whitespace-nowrap ${i === selected && b.tick ? "font-semibold text-ink" : ""}`}>
            {b.tick}
          </span>
        ))}
      </div>

      {week && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-labelledby="week-detail-title">
          <button type="button" aria-label="Fermer" onClick={() => setSelected(null)} className="absolute inset-0 bg-black/60" />
          <div className="relative flex max-h-[70vh] w-full max-w-md flex-col gap-3 rounded-t-[24px] border border-line bg-surface px-5 pt-3 pb-[calc(20px+env(safe-area-inset-bottom))]">
            <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h3 id="week-detail-title" className="text-[16px] font-semibold">
                  Semaine {week.range}
                </h3>
                <span className="text-xs text-muted">
                  {week.sessions.length} séance{week.sessions.length > 1 ? "s" : ""}
                  {week.value > 0 && week.sessions.length > 0 ? ` · ${week.long}` : ""}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Fermer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-line text-muted"
              >
                ✕
              </button>
            </div>
            {week.sessions.length === 0 ? (
              <p className="pb-2 text-sm text-faint">Aucune séance cette semaine.</p>
            ) : (
              <ul className="flex flex-col overflow-y-auto">
                {week.sessions.map((s) => (
                  <li key={s.id}>
                    <Link href={`/seance/${s.id}`} className="flex items-center gap-2.5 border-t border-line py-3 text-sm first:border-t-0 active:opacity-70">
                      <i className={`h-2 w-2 shrink-0 rounded-full ${s.cat === "muscu" ? "bg-accent" : "bg-cardio"}`} />
                      <span className="w-[52px] shrink-0 text-faint">{s.day}</span>
                      <span className="min-w-0 flex-1 truncate">{s.title}</span>
                      <span className="shrink-0 tabular-nums text-muted">{s.value}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";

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
  const [selected, setSelected] = useState(bars.length - 1);
  const week = bars[selected];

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
              onClick={() => setSelected(i)}
              aria-pressed={active}
              aria-label={`Semaine ${b.range} : ${b.long}`}
              className="flex h-full flex-1 flex-col items-center justify-end gap-0.5 outline-none"
            >
              {b.value > 0 && (
                <span className={`text-[10px] leading-none tabular-nums ${active ? "font-semibold text-ink" : "text-muted"}`}>{b.short}</span>
              )}
              <span
                className={`block w-full rounded-t-[4px] rounded-b-[2px] transition-opacity ${b.value ? color : "bg-line"} ${
                  b.value && !active ? "opacity-45" : ""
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

      <div className="flex flex-col gap-2 rounded-2xl border border-line bg-bg p-3" aria-live="polite">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] font-semibold">Semaine {week.range}</span>
          <span className="shrink-0 text-xs text-muted">
            {week.sessions.length} séance{week.sessions.length > 1 ? "s" : ""}
            {week.value > 0 && week.sessions.length > 0 ? ` · ${week.long}` : ""}
          </span>
        </div>
        {week.sessions.length === 0 ? (
          <p className="text-xs text-faint">Aucune séance cette semaine.</p>
        ) : (
          <ul className="flex flex-col">
            {week.sessions.map((s) => (
              <li key={s.id}>
                <Link href={`/seance/${s.id}`} className="flex items-center gap-2 border-t border-line py-2 text-xs first:border-t-0 active:opacity-70">
                  <i className={`h-2 w-2 shrink-0 rounded-full ${s.cat === "muscu" ? "bg-accent" : "bg-cardio"}`} />
                  <span className="w-[46px] shrink-0 text-faint">{s.day}</span>
                  <span className="min-w-0 flex-1 truncate">{s.title}</span>
                  <span className="shrink-0 tabular-nums text-muted">{s.value}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

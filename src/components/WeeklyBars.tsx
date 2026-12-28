"use client";

import Link from "next/link";
import { useState } from "react";
import { Sheet } from "./Sheet";
import { catBg } from "./ui";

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
  /** Barre découpée en blocs, un par séance (rouge muscu, bleu cardio), au lieu d'une couleur unie. */
  blocks?: ("muscu" | "cardio")[];
};

const HEIGHT = 128;

export function WeeklyBars({ title, bars, goal, color = "bg-muted" }: { title: string; bars: WeekBar[]; goal: number | null; color?: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const max = Math.max(...bars.map((b) => b.value), goal ?? 0, 1);
  const week = selected === null ? null : bars[selected];
  const h = (v: number) => Math.round((v / max) * HEIGHT);

  return (
    <div>
      <div className="relative flex items-end gap-1.5" style={{ height: HEIGHT + 20 }} role="group" aria-label={title}>
        {bars.map((b, i) => (
          <button
            key={i}
            type="button"
            onClick={() => {
              setSelected(i);
              setOpen(true);
            }}
            aria-haspopup="dialog"
            aria-label={`Semaine ${b.range} : ${b.long}`}
            className="press flex h-full flex-1 origin-bottom flex-col items-center justify-end gap-1"
          >
            {b.value > 0 && (
              <span className={`text-[13px] leading-none tabular-nums ${goal !== null && b.value >= goal ? "font-extrabold text-ink" : "text-faint"}`}>{b.short}</span>
            )}
            {b.blocks?.length ? (
              <span className="flex w-full flex-col-reverse gap-[3px]" style={{ height: h(b.value) }}>
                {b.blocks.map((c, k) => (
                  <span key={k} className={`w-full flex-1 rounded-[5px] ${catBg(c)} ${goal !== null && b.value < goal && i < bars.length - 1 ? "opacity-45" : ""}`} />
                ))}
              </span>
            ) : (
              <span
                className={`block w-full rounded-[5px] ${b.value ? color : "bg-raised"} ${b.value && i < bars.length - 1 ? "opacity-60" : ""}`}
                style={{ height: Math.max(4, h(b.value)) }}
              />
            )}
          </button>
        ))}
        {goal !== null && <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t-2 border-dotted border-ink/50" style={{ bottom: h(goal) }} />}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-[12px] text-faint" aria-hidden="true">
        {bars.map((b, i) => (
          <span key={i} className={`flex w-0 flex-1 whitespace-nowrap ${i === 0 ? "justify-start" : i === bars.length - 1 ? "justify-end" : "justify-center"}`}>
            {b.tick}
          </span>
        ))}
      </div>

      <Sheet
        open={open && week !== null}
        onClose={() => setOpen(false)}
        title={`Semaine ${week?.range ?? ""}`}
        sub={week ? `${week.sessions.length} séance${week.sessions.length > 1 ? "s" : ""}${week.long.includes("séance") || !week.value ? "" : `, ${week.long}`}` : undefined}
      >
        {week?.sessions.length ? (
          <ul>
            {week.sessions.map((s) => (
              <li key={s.id} className="border-t border-raised first:border-t-0">
                <Link href={`/seance/${s.id}`} className="press flex min-h-14 items-center gap-3 py-2 text-[15px]">
                  <span aria-hidden="true" className={`h-7 w-1.5 shrink-0 rounded-full ${catBg(s.cat)}`} />
                  <span className="w-[58px] shrink-0 text-faint">{s.day}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{s.title}</span>
                  <span className="shrink-0 tabular-nums text-muted">{s.value}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Aucune séance cette semaine-là.</p>
        )}
      </Sheet>
    </div>
  );
}

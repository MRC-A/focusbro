"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "./ui";

/** Une course et son temps estimé sur 10 km plat, textes prêts à afficher. */
export type ScorePoint = { id: string; flat10k: number; date: string; day: string; detail: string };

const W = 353;
const H = 210;
const PAD = { top: 14, right: 10, bottom: 26, left: 34 };
const min = (n: number) => `${Math.round(n)} min`;

/**
 * Équivalent 10 km plat de chaque course, de la plus ancienne à la plus récente, espacées régulièrement. Plus haut = plus rapide.
 */
export function RunScoreChart({ points }: { points: ScorePoint[] }) {
  const n = points.length;
  const [selected, setSelected] = useState(n - 1);
  const cur = points[selected] ?? points[n - 1];
  const times = points.map((p) => p.flat10k);
  const best = Math.min(...times);
  const worst = Math.max(...times);
  const record = times.indexOf(best);
  const delta = Math.round(times[n - 1]) - Math.round(times[0]);

  const step = worst - best > 25 ? 10 : worst - best > 6 ? 5 : 2;
  const top = Math.max(0, Math.floor((best - 0.5) / step) * step);
  const bottom = Math.ceil((worst + 0.5) / step) * step;
  const ticks = Array.from({ length: (bottom - top) / step + 1 }, (_, i) => top + i * step);
  const x = (i: number) => (n === 1 ? (PAD.left + W - PAD.right) / 2 : PAD.left + 6 + (i / (n - 1)) * (W - PAD.left - PAD.right - 12));
  const y = (v: number) => PAD.top + ((v - top) / (bottom - top)) * (H - PAD.top - PAD.bottom);
  // Au plus 4 dates affichées, comme sur la courbe d'un exercice.
  const k = Math.min(n, 4);
  const labelled = new Set(Array.from({ length: k }, (_, j) => (k === 1 ? 0 : Math.round((j * (n - 1)) / (k - 1)))));
  const slot = n === 1 ? W : x(1) - x(0);

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Dernière", min(times[n - 1]), ""],
          ["Record", min(best), ""],
          ["Depuis le début", n < 2 ? "—" : delta === 0 ? "=" : `${delta > 0 ? "+" : "−"}${Math.abs(delta)} min`, delta < 0 ? "text-good" : ""],
        ].map(([label, value, tone]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-faint">{label}</dt>
            <dd className={`font-display whitespace-nowrap text-[22px] font-extrabold leading-tight tabular-nums ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <div className="relative" role="group" aria-label="Équivalent 10 km plat de chaque course">
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" aria-hidden="true">
            {ticks.map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--color-raised)" />
                <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--color-faint)">
                  {v}
                </text>
              </g>
            ))}
            <line x1={x(selected)} x2={x(selected)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--color-line)" />
            {n > 1 && (
              <polyline points={times.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke="var(--color-cardio)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            )}
            {times.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={i === record || i === selected ? 5.5 : 3.5} fill={i === record ? "var(--color-ink)" : "var(--color-cardio)"} stroke="var(--color-bg)" strokeWidth="2" />
            ))}
            {points.map((p, i) =>
              labelled.has(i) ? (
                <text key={i} x={x(i)} y={H - 6} textAnchor={n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="12" fill="var(--color-faint)">
                  {p.date}
                </text>
              ) : null,
            )}
          </svg>
          {points.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={i === selected}
              aria-label={`${p.day} : ${min(p.flat10k)}, ${p.detail}`}
              onClick={() => setSelected(i)}
              className="absolute inset-y-0"
              style={{ left: `${((x(i) - slot / 2) / W) * 100}%`, width: `${(slot / W) * 100}%` }}
            />
          ))}
        </div>
        <p className="mt-1 text-sm text-faint">Estimation. Plus haut = plus rapide. Record en blanc.</p>
      </div>
      <Link href={`/seance/${cur.id}`} className="press flex min-h-16 items-center gap-3 rounded-card bg-surface px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-faint">{cur.day}</span>
          <span className="block truncate font-semibold tabular-nums">{cur.detail}</span>
        </span>
        <span className="font-display text-[22px] font-extrabold tabular-nums">{min(cur.flat10k)}</span>
        <Icon name="chevron" size={18} className="text-faint" />
      </Link>
    </div>
  );
}

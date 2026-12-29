import { METRIC_LABELS, trendLabel, type ExerciseProgress } from "@/lib/workouts/progress";

const W = 353;
const H = 190;
const PAD = { top: 14, right: 10, bottom: 26, left: 34 };
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const num = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);

/** Petite courbe sans axes, pour une liste. */
export function Sparkline({ values }: { values: number[] }) {
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo;
  const x = (i: number) => (values.length === 1 ? 68 : 4 + (i / (values.length - 1)) * 64);
  const y = (v: number) => (span === 0 ? 14 : 24 - ((v - lo) / span) * 20);
  return (
    <svg viewBox="0 0 72 28" className="h-7 w-[72px]" aria-hidden="true">
      {values.length > 1 && (
        <polyline points={values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} fill="none" stroke="var(--color-faint)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      )}
      <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r="3.5" fill="var(--color-ink)" />
    </svg>
  );
}

export function ProgressChart({ progress }: { progress: ExerciseProgress }) {
  const { points, metric } = progress;
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.max(1, hi * 0.1);
  const yMin = Math.max(0, Math.floor(lo - span * 0.15));
  const yMax = Math.ceil(hi + span * 0.15);
  // Axe des abscisses : une graduation par séance de l'exercice, espacées régulièrement.
  const n = points.length;
  const x = (i: number) => (n === 1 ? (PAD.left + W - PAD.right) / 2 : PAD.left + 6 + (i / (n - 1)) * (W - PAD.left - PAD.right - 12));
  // Au plus 4 dates affichées, réparties sur les séances (la première et la dernière toujours).
  const k = Math.min(n, 4);
  const labelled = new Set(Array.from({ length: k }, (_, j) => (k === 1 ? 0 : Math.round((j * (n - 1)) / (k - 1)))));
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = points.at(-1)!;
  const record = points.findIndex((p) => p.value === hi);
  const trend = trendLabel(progress);

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Dernière", last.detail, ""],
          ["Record", points[record].detail, ""],
          ["Depuis le début", trend.label || "—", trend.delta > 0 ? "text-good" : ""],
        ].map(([label, value, tone]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-faint">{label}</dt>
            <dd className={`whitespace-nowrap text-[17px] font-extrabold leading-tight tabular-nums ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>
      <figure>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${METRIC_LABELS[metric]} : ${points.map((p) => `${shortDate.format(new Date(p.at))} ${p.detail}`).join(", ")}`}>
          {[yMin, (yMin + yMax) / 2, yMax].map((v, i) => (
            <g key={i}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--color-raised)" />
              <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--color-faint)">
                {num(v)}
              </text>
            </g>
          ))}
          {n > 1 && <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
          {points.map((p, i) => (
            <circle key={i} cx={x(i)} cy={y(p.value)} r={i === record ? 5.5 : 3.5} fill={i === record ? "var(--color-ink)" : "var(--color-accent)"} stroke="var(--color-bg)" strokeWidth="2">
              <title>{`${shortDate.format(new Date(p.at))} : ${p.detail}`}</title>
            </circle>
          ))}
          {points.map((p, i) =>
            labelled.has(i) ? (
              <text key={i} x={x(i)} y={H - 6} textAnchor={n === 1 ? "middle" : i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="12" fill="var(--color-faint)">
                {shortDate.format(new Date(p.at))}
              </text>
            ) : null,
          )}
        </svg>
        <figcaption className="mt-1 text-sm text-faint">{METRIC_LABELS[metric]}. Point blanc : ton record.{metric === "kg" && " Calculée avec la charge et les reps de ta meilleure série."}</figcaption>
      </figure>
    </div>
  );
}

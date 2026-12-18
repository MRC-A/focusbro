import { METRIC_LABELS, type ExerciseProgress } from "@/lib/workouts/progress";

const W = 320;
const H = 166;
const PAD = { top: 12, right: 16, bottom: 24, left: 30 };
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const num = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const UNIT = { kg: " kg", reps: " reps", sec: " s" } as const;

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
  const x = (i: number) => (n === 1 ? (PAD.left + W - PAD.right) / 2 : PAD.left + (i / (n - 1)) * (W - PAD.left - PAD.right));
  // Au plus 4 dates affichées, réparties sur les séances (la première et la dernière toujours).
  const k = Math.min(n, 4);
  const labelled = new Set(Array.from({ length: k }, (_, j) => (k === 1 ? 0 : Math.round((j * (n - 1)) / (k - 1)))));
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

  const first = points[0];
  const last = points.at(-1)!;
  const best = Math.max(...values);
  const delta = last.value - first.value;
  const ticks = [yMin, (yMin + yMax) / 2, yMax];

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="flex flex-col">
          <span className="text-[11px] text-faint">Dernière</span>
          <span className="font-display text-lg font-bold">{last.detail}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] text-faint">Record</span>
          <span className="font-display text-lg font-bold">
            {num(best)}
            {UNIT[metric]}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[11px] text-faint">Depuis le début</span>
          <span className={`font-display text-lg font-bold ${delta > 0 ? "text-good" : delta < 0 ? "text-warn" : ""}`}>
            {delta > 0 ? "+" : ""}
            {num(delta)}
            {UNIT[metric]}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={`${METRIC_LABELS[metric]} : ${points.map((p) => `${shortDate.format(new Date(p.at))} ${p.detail}`).join(", ")}`}
      >
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth="1" />
            <text x={PAD.left - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill="var(--color-faint)">
              {num(v)}
            </text>
          </g>
        ))}
        {points.length > 1 && <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {points.map((p, i) =>
          labelled.has(i) ? (
            <text key={`d${i}`} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--color-faint)">
              {shortDate.format(new Date(p.at))}
            </text>
          ) : null,
        )}
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={p.value === best ? 4.5 : 3.5} fill={p.value === best ? "var(--color-accent)" : "var(--color-bg)"} stroke="var(--color-accent)" strokeWidth="2">
            <title>{`${shortDate.format(new Date(p.at))} : ${p.detail}`}</title>
          </circle>
        ))}
      </svg>
      <p className="text-center text-[11px] text-faint">
        {METRIC_LABELS[metric]} · {progress.sessions} séance{progress.sessions > 1 ? "s" : ""}
      </p>
    </div>
  );
}

import { METRIC_LABELS, type ExerciseProgress } from "@/lib/workouts/progress";

const W = 320;
const H = 150;
const PAD = { top: 12, right: 10, bottom: 8, left: 30 };
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const num = (n: number) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const UNIT = { kg: " kg", reps: " reps", sec: " s" } as const;

export function ProgressChart({ progress }: { progress: ExerciseProgress }) {
  const { points, metric } = progress;
  const times = points.map((p) => new Date(p.at).getTime());
  const values = points.map((p) => p.value);
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || Math.max(1, hi * 0.1);
  const yMin = Math.max(0, Math.floor(lo - span * 0.15));
  const yMax = Math.ceil(hi + span * 0.15);
  const x = (t: number) => (t1 === t0 ? (PAD.left + W - PAD.right) / 2 : PAD.left + ((t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right));
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(times[i]).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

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
        {points.map((p, i) => (
          <circle key={i} cx={x(times[i])} cy={y(p.value)} r={p.value === best ? 4.5 : 3.5} fill={p.value === best ? "var(--color-accent)" : "var(--color-bg)"} stroke="var(--color-accent)" strokeWidth="2">
            <title>{`${shortDate.format(new Date(p.at))} : ${p.detail}`}</title>
          </circle>
        ))}
      </svg>
      <div className="flex justify-between text-[11px] text-faint">
        <span>{shortDate.format(new Date(first.at))}</span>
        <span>
          {METRIC_LABELS[metric]} · {progress.sessions} séance{progress.sessions > 1 ? "s" : ""}
        </span>
        <span>{shortDate.format(new Date(last.at))}</span>
      </div>
    </div>
  );
}

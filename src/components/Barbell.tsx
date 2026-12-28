type Cat = "muscu" | "cardio";

const W = 352;
const H = 92;
const GRIP = 84; // moitié de la distance entre les deux collerettes

/**
 * La semaine en une barre : chaque séance charge un disque de chaque côté, l'objectif est la barre pleine.
 * Rouge = muscu, bleu = cardio, creux = encore à faire.
 */
export function Barbell({ sessions, goal, label }: { sessions: Cat[]; goal: number; label?: string }) {
  const slots = Math.max(goal, sessions.length);
  const sleeve = W / 2 - GRIP / 2 - 14;
  const gap = slots > 8 ? 2 : 4;
  const w = Math.min(22, (sleeve - 10 - gap * slots) / slots);
  const mid = H / 2;
  const x = (i: number) => GRIP / 2 + 8 + i * (w + gap);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label ?? `${sessions.length} séance${sessions.length > 1 ? "s" : ""} sur ${goal} cette semaine`}>
      <rect x="2" y={mid - 3.5} width={W - 4} height="7" rx="3.5" fill="var(--color-line)" />
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${W / 2} 0) scale(${side} 1)`}>
          <rect x={GRIP / 2} y={mid - 10} width="5" height="20" rx="2" fill="var(--color-faint)" />
          {Array.from({ length: slots }, (_, i) => {
            const s = sessions[i];
            if (!s)
              return (
                <rect key={i} x={x(i) + 0.75} y={7.75} width={w - 1.5} height={H - 15.5} rx={Math.min(6, w / 3)} fill="var(--color-bg)" stroke="var(--color-faint)" strokeOpacity=".55" strokeWidth="1.5" />
              );
            return (
              <g key={i} className="animate-load" style={{ animationDelay: `${120 + i * 90}ms` }}>
                <rect x={x(i)} y="2" width={w} height={H - 4} rx={Math.min(7, w / 3)} fill={`var(--color-${s === "muscu" ? "accent" : "cardio"})`} />
                <rect x={x(i) + w * 0.62} y="10" width={Math.max(1.5, w * 0.1)} height={H - 20} rx="1" fill="var(--color-bg)" opacity=".28" />
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}

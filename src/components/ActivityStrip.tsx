import { weekCells, type BoardPeriod, type DayCat } from "@/lib/community/ranking";
import { addDays } from "@/lib/paris";

const FILL: Record<DayCat, string> = {
  "": "var(--color-raised)",
  m: "var(--color-accent)",
  c: "var(--color-cardio)",
  b: "linear-gradient(135deg, var(--color-accent) 50%, var(--color-cardio) 50%)",
};
const HEIGHT: Record<BoardPeriod, string> = { semaine: "h-7 rounded-[7px]", mois: "h-5 rounded-[3px]", annee: "h-5 rounded-[2px]" };
const columns = (n: number, gap: number) => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, columnGap: gap });
const GAP: Record<BoardPeriod, number> = { semaine: 5, mois: 2, annee: 1.5 };

/** Ce que quelqu'un a fait, de gauche à droite : une case par jour, ou par semaine sur l'année (pleine à partir de 4 jours). */
export function ActivityStrip({ period, grid, todayIndex }: { period: BoardPeriod; grid: DayCat[]; todayIndex: number }) {
  const active = grid.filter(Boolean).length;
  const cells =
    period === "annee"
      ? weekCells(grid).map((w, i) => ({ cat: w.cat, opacity: w.days ? 0.4 + 0.15 * Math.min(4, w.days) : 1, future: i * 7 > todayIndex, today: false }))
      : grid.map((cat, i) => ({ cat, opacity: 1, future: i > todayIndex, today: i === todayIndex }));
  return (
    <span className="grid" style={columns(cells.length, GAP[period])} role="img" aria-label={`${active} jour${active > 1 ? "s" : ""} d'entraînement`}>
      {cells.map((c, i) => (
        <span
          key={i}
          className={`${HEIGHT[period]} ${c.today ? "outline-2 outline-offset-1 outline-ink" : ""}`}
          style={{ background: FILL[c.cat], opacity: c.future ? 0.35 : c.opacity }}
        />
      ))}
    </span>
  );
}

/** Repères au-dessus des frises : jours de la semaine, dates du mois ou mois de l'année. */
export function StripScale({ period, start, days }: { period: BoardPeriod; start: string; days: number }) {
  const n = period === "annee" ? days / 7 : days;
  const label = (i: number) => {
    if (period === "semaine") return "LMMJVSD"[i];
    if (period === "mois") return i % 7 === 0 ? String(i + 1) : "";
    // Première semaine qui contient le 1er d'un mois.
    const last = addDays(start, i * 7 + 6);
    return last.slice(0, 4) === addDays(start, 6).slice(0, 4) && Number(last.slice(8)) <= 7 ? "JFMAMJJASOND"[Number(last.slice(5, 7)) - 1] : "";
  };
  return (
    <span aria-hidden="true" className="grid text-[13px] text-faint" style={columns(n, GAP[period])}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`flex w-full whitespace-nowrap ${period === "annee" ? "justify-start" : "justify-center"}`}>
          {label(i)}
        </span>
      ))}
    </span>
  );
}

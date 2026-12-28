import Link from "next/link";
import type { BoardRow } from "@/lib/community/queries";
import { formatMetric, metricValue, type BoardMetric, type DayCat } from "@/lib/community/ranking";
import { Avatar } from "./Avatar";

const cellBackground = (c: DayCat) =>
  c === "m"
    ? "var(--color-accent)"
    : c === "c"
      ? "var(--color-cardio)"
      : c === "b"
        ? "linear-gradient(135deg, var(--color-accent) 50%, var(--color-cardio) 50%)"
        : "var(--color-raised)";

const nameOf = (r: BoardRow) => (r.is_me ? "Toi" : r.username || r.display_name || "Anonyme");

/** Une seule liste : le rang, la valeur et les 4 dernières semaines de chacun, jour par jour. */
export function Leaderboard({ rows, metric, grids, todayIndex }: { rows: BoardRow[]; metric: BoardMetric; grids: Map<string, DayCat[]>; todayIndex: number }) {
  return (
    <ol className="flex flex-col gap-1">
      {rows.map((r) => {
        const value = metricValue(r, metric);
        const grid = grids.get(r.user_id) ?? Array<DayCat>(28).fill("");
        // Ex æquo : même rang que celui de devant.
        const rank = rows.findIndex((x) => metricValue(x, metric) === value) + 1;
        return (
          <li key={r.user_id}>
            <Link
              href={`/classement/${r.user_id}`}
              className={`press grid grid-cols-[26px_40px_1fr_auto] items-center gap-3 rounded-card px-3 py-3 ${r.is_me ? "bg-surface" : ""}`}
            >
              <span className={`font-display text-center text-[21px] font-extrabold tabular-nums ${value > 0 && rank === 1 ? "text-accent" : value > 0 ? "" : "text-faint"}`}>
                {value > 0 ? rank : "–"}
              </span>
              <Avatar person={r} size={40} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{nameOf(r)}</span>
                <span className="mt-1.5 flex gap-1" aria-label={`${grid.filter(Boolean).length} jours actifs sur 4 semaines`}>
                  {[0, 1, 2, 3].map((w) => (
                    <span key={w} className="grid flex-1 grid-cols-7 gap-[2px]" aria-hidden="true">
                      {grid.slice(w * 7, w * 7 + 7).map((c, d) => (
                        <span key={d} className={`h-2.5 rounded-[2px] ${w * 7 + d > todayIndex ? "opacity-30" : ""}`} style={{ background: cellBackground(c) }} />
                      ))}
                    </span>
                  ))}
                </span>
              </span>
              <span className={`min-w-[64px] text-right text-[15px] tabular-nums ${value > 0 ? "font-bold" : "text-faint"}`}>
                {value > 0 ? formatMetric(value, metric) : "Rien"}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}

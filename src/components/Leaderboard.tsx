import Link from "next/link";
import type { BoardRow } from "@/lib/community/queries";
import { formatMetric, type BoardPeriod, type DayCat } from "@/lib/community/ranking";
import { ActivityStrip, StripScale } from "./ActivityStrip";
import { Avatar } from "./Avatar";

/** Le classement en une liste : rang, qui, combien de jours, et sa frise sur la période. Ceux qui n'ont pas bougé tiennent sur une ligne à la fin. */
export function Leaderboard({
  rows,
  period,
  grids,
  start,
  todayIndex,
}: {
  rows: BoardRow[];
  period: BoardPeriod;
  grids: Map<string, DayCat[]>;
  start: string;
  todayIndex: number;
}) {
  const ranked = rows.filter((r) => r.active_days > 0 || r.is_me);
  const idle = rows.filter((r) => !ranked.includes(r));
  const href = (id: string) => `/classement/${id}${period === "semaine" ? "" : `?periode=${period}`}`;
  return (
    <div>
      <div className="mb-1 px-4">
        <StripScale period={period} start={start} days={grids.values().next().value?.length ?? 0} />
      </div>
      <ol className="flex flex-col gap-1">
        {ranked.map((r) => {
          // Ex æquo : même rang que celui de devant.
          const rank = rows.findIndex((x) => x.active_days === r.active_days) + 1;
          return (
            <li key={r.user_id}>
              <Link
                href={href(r.user_id)}
                className={`press block rounded-card px-4 py-3.5 ${r.is_me ? "bg-surface" : ""}`}
              >
                <span className="flex items-center gap-3">
                <span className={`font-display w-7 text-center text-[24px] font-extrabold tabular-nums ${r.active_days === 0 ? "text-faint" : rank === 1 ? "text-accent" : ""}`}>
                  {r.active_days > 0 ? rank : "–"}
                </span>
                <Avatar person={{ ...r, is_me: false }} size={36} />
                <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{r.is_me ? "Toi" : r.username || r.display_name || "Anonyme"}</span>
                <span className="shrink-0 text-[17px] font-bold tabular-nums">{formatMetric(r.active_days, "regularite")}</span>
                </span>
                <span className="mt-3 block">
                  <ActivityStrip period={period} grid={grids.get(r.user_id) ?? []} todayIndex={todayIndex} />
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      {idle.length > 0 && (
        <p className="mt-4 px-4 text-[15px] leading-relaxed text-faint">
          Pas encore bougé :{" "}
          {idle.map((r, i) => (
            <span key={r.user_id}>
              {i > 0 && ", "}
              <Link href={href(r.user_id)} className="py-2 text-muted">
                {r.username || r.display_name || "Anonyme"}
              </Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

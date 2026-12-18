import Link from "next/link";
import type { BoardRow } from "@/lib/community/queries";
import {
  BOARD_METRICS,
  BOARD_PERIODS,
  formatMetric,
  metricValue,
  positionSentence,
  sortBoard,
  type BoardMetric,
  type BoardPeriod,
} from "@/lib/community/ranking";

const PERIOD_WORD: Record<BoardPeriod, string> = { semaine: "cette semaine", mois: "ce mois-ci", annee: "cette année" };
const AVATAR_COLORS = ["#ff3b3b", "#4da3ff", "#3ddc84", "#ff9f43", "#b48cff", "#ff6fb5"];
const PODIUM = [
  { place: 2, height: "h-16", medal: "#c9cdd4" },
  { place: 1, height: "h-24", medal: "#ffc83d" },
  { place: 3, height: "h-12", medal: "#d08a52" },
];

const nameOf = (r: BoardRow) => (r.is_me ? "Toi" : r.username || r.display_name || "Anonyme");
const ordinal = (n: number) => `${n}${n === 1 ? "er" : "e"}`;

function Avatar({ row, size = 40 }: { row: BoardRow; size?: number }) {
  const label = (row.username || row.display_name || "?").trim();
  const color = AVATAR_COLORS[[...row.user_id].reduce((t, c) => t + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-display font-bold uppercase"
      style={{ width: size, height: size, fontSize: size * 0.4, background: `${color}26`, color, boxShadow: row.is_me ? `0 0 0 2px ${color}` : undefined }}
    >
      {label.slice(0, 1)}
    </span>
  );
}

type Props = {
  rows: BoardRow[];
  metric: BoardMetric;
  period: BoardPeriod;
  /** Lien vers le classement pour une autre mesure ou période. */
  hrefFor: (o: { mesure?: BoardMetric; periode?: BoardPeriod }) => string;
};

export function Leaderboard({ rows, metric, period, hrefFor }: Props) {
  const board = sortBoard(rows, metric);
  const info = BOARD_METRICS.find((m) => m.id === metric)!;
  const myIndex = board.findIndex((r) => r.is_me);
  const me = board[myIndex];
  const sentence = positionSentence(board, metric);
  const podium = board.length >= 3 ? PODIUM.map((p) => ({ ...p, row: board[p.place - 1] })) : [];
  const rest = podium.length ? board.slice(3) : board;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-end justify-between gap-3">
        <h1 className="font-display text-[26px] font-bold leading-none tracking-tight">Classement</h1>
        <nav aria-label="Période" className="flex rounded-full bg-surface p-1 text-xs">
          {BOARD_PERIODS.map((p) => (
            <Link
              key={p.id}
              href={hrefFor({ periode: p.id })}
              scroll={false}
              aria-current={p.id === period ? "true" : undefined}
              className={`rounded-full px-3 py-1.5 ${p.id === period ? "bg-ink font-semibold text-bg" : "text-faint"}`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </header>

      <nav aria-label="Classer par" className="-mx-5 flex gap-5 overflow-x-auto border-b border-line px-5 text-sm [scrollbar-width:none]">
        {BOARD_METRICS.map((m) => (
          <Link
            key={m.id}
            href={hrefFor({ mesure: m.id })}
            scroll={false}
            aria-current={m.id === metric ? "true" : undefined}
            className={`-mb-px shrink-0 border-b-2 pb-2.5 ${m.id === metric ? "border-accent font-semibold text-ink" : "border-transparent text-faint"}`}
          >
            {m.label}
          </Link>
        ))}
      </nav>

      {me && (
        <section aria-label="Ta place" className="flex items-center gap-4 rounded-[20px] bg-accent p-[18px] text-bg">
          <p className="font-display text-[44px] font-bold leading-none">{ordinal(myIndex + 1)}</p>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              sur {board.length} {PERIOD_WORD[period]}
            </p>
            <p className="text-sm">
              <b>{formatMetric(metricValue(me, metric), metric)}</b>
              {metric === "regularite" ? " d'entraînement" : ""}
              {sentence ? `. ${sentence}` : "."}
            </p>
          </div>
        </section>
      )}

      {podium.length > 0 && (
        <section aria-label="Podium" className="grid grid-cols-3 items-end gap-2">
          {podium.map(({ place, height, medal, row }) => (
            <Link key={row.user_id} href={`/classement/${row.user_id}`} className="flex min-w-0 flex-col items-center gap-1.5 active:opacity-70">
              <Avatar row={row} size={place === 1 ? 56 : 44} />
              <span className={`w-full truncate text-center text-sm ${row.is_me ? "font-semibold text-accent" : "font-medium"}`}>{nameOf(row)}</span>
              <span className="text-xs text-muted tabular-nums">{formatMetric(metricValue(row, metric), metric)}</span>
              <span
                className={`flex w-full items-start justify-center rounded-t-xl pt-2 font-display text-xl font-bold ${height}`}
                style={{ background: `linear-gradient(180deg, ${medal}33, ${medal}0d)`, color: medal }}
              >
                {place}
              </span>
            </Link>
          ))}
        </section>
      )}

      {rest.length > 0 && (
        <ol className="flex flex-col gap-2" start={podium.length ? 4 : 1}>
          {rest.map((r, i) => {
            const rank = i + 1 + (podium.length ? 3 : 0);
            return (
              <li key={r.user_id}>
                <Link
                  href={`/classement/${r.user_id}`}
                  className={`flex items-center gap-3 rounded-2xl border p-3 active:opacity-70 ${r.is_me ? "border-accent/60 bg-accent-dim" : "border-line bg-surface"}`}
                >
                  <span className="w-6 text-center font-display font-bold text-faint">{rank}</span>
                  <Avatar row={r} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${r.is_me ? "font-semibold text-accent" : "font-medium"}`}>{nameOf(r)}</span>
                    <span className="block truncate text-xs text-faint">
                      {formatMetric(r.sessions, "seances")} · {formatMetric(r.minutes, "temps")}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMetric(metricValue(r, metric), metric)}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      <p className="-mt-2 text-xs text-faint">
        <b className="font-semibold text-muted">{info.label} :</b> {info.help} Touche quelqu&apos;un pour voir son résumé.
      </p>
    </div>
  );
}

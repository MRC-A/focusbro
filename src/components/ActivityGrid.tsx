import Link from "next/link";
import { addDays } from "@/lib/workouts/plans";
import type { DayCat } from "@/lib/community/ranking";
import { Avatar, type AvatarPerson } from "./Avatar";

const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

export const cellBackground = (c: DayCat) =>
  c === "m"
    ? "var(--color-accent)"
    : c === "c"
      ? "var(--color-cardio)"
      : c === "b"
        ? "linear-gradient(135deg, var(--color-accent) 50%, var(--color-cardio) 50%)"
        : "var(--color-line)";

type Props = {
  players: { person: AvatarPerson; grid: DayCat[] }[];
  /** Lundi du début de la grille (AAAA-MM-JJ). */
  start: string;
  /** Index du jour courant dans la grille : les jours suivants sont estompés. */
  todayIndex: number;
};

/** Une ligne par joueur, une case par jour sur 4 semaines : on compare les habitudes d'un coup d'œil. */
export function ActivityGrid({ players, start, todayIndex }: Props) {
  const weeks = Math.ceil((players[0]?.grid.length ?? 28) / 7);
  const sorted = [...players]
    .map((p) => ({ ...p, active: p.grid.filter(Boolean).length }))
    .sort((a, b) => b.active - a.active || Number(Boolean(b.person.is_me)) - Number(Boolean(a.person.is_me)));

  return (
    <section aria-labelledby="grid-title" className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4">
      <div className="flex items-baseline justify-between">
        <h2 id="grid-title" className="text-[15px] font-semibold">
          Les {weeks} dernières semaines
        </h2>
        <span className="text-xs text-faint">jours actifs</span>
      </div>
      <div aria-hidden="true" className="flex items-center gap-2 text-[9px] text-faint">
        <span className="w-7 shrink-0" />
        <span className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>
          {Array.from({ length: weeks }, (_, w) => (
            <span key={w}>{shortDate.format(new Date(`${addDays(start, w * 7)}T12:00:00Z`))}</span>
          ))}
        </span>
        <span className="w-6 shrink-0" />
      </div>
      <ol className="flex flex-col gap-1.5">
        {sorted.map(({ person, grid, active }) => (
          <li key={person.user_id}>
            <Link
              href={`/classement/${person.user_id}`}
              aria-label={`${person.is_me ? "Toi" : person.username || person.display_name} : ${active} jours actifs`}
              className={`flex items-center gap-2 rounded-xl py-1 active:opacity-70 ${person.is_me ? "-mx-2 bg-accent-dim px-2" : ""}`}
            >
              <Avatar person={person} size={28} />
              <span className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${weeks}, 1fr)` }}>
                {Array.from({ length: weeks }, (_, w) => (
                  <span key={w} className="grid grid-cols-7 gap-[2px]">
                    {grid.slice(w * 7, w * 7 + 7).map((c, i) => (
                      <span
                        key={i}
                        className={`aspect-square rounded-[2px] ${w * 7 + i > todayIndex ? "opacity-25" : ""}`}
                        style={{ background: cellBackground(c) }}
                      />
                    ))}
                  </span>
                ))}
              </span>
              <span className={`w-6 shrink-0 text-right font-display text-sm font-bold ${person.is_me ? "text-accent" : ""}`}>{active}</span>
            </Link>
          </li>
        ))}
      </ol>
      <div className="flex gap-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[2px] bg-accent" />
          Muscu
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[2px] bg-cardio" />
          Cardio
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-[2px] bg-line" />
          Repos
        </span>
      </div>
    </section>
  );
}

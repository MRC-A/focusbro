import Link from "next/link";
import { KIND_LABELS, type CalendarMonth, type DayKind } from "@/lib/workouts/calendar";

const COLOR: Record<DayKind, string> = { muscu: "var(--color-accent)", cardio: "var(--color-cardio)" };

const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const date = (m: CalendarMonth) => new Date(Date.UTC(m.year, m.month, 1));

/** Fond d'une case : rouge muscu, bleu cardio, moitié-moitié si les deux le même jour. */
function background(kinds: DayKind[]) {
  if (kinds.length === 1) return COLOR[kinds[0]];
  return `linear-gradient(135deg, ${COLOR[kinds[0]]} 50%, ${COLOR[kinds[1]]} 50%)`;
}

/** Un mois en grand (jours numérotés, touchables) ou plusieurs en petit, le plus récent en premier. `compact` : cases moins hautes. */
export function ActivityCalendar({ months, compact = false }: { months: CalendarMonth[]; compact?: boolean }) {
  const single = months.length === 1;
  return (
    <div className="flex flex-col gap-4">
      <div className={single ? "" : "grid grid-cols-3 gap-x-4 gap-y-5"}>
        {months.map((m) => (
          <div key={`${m.year}-${m.month}`}>
            {!compact && (
              <p className="mb-2 flex items-baseline justify-between text-sm">
                <span className="font-semibold first-letter:uppercase">{(single ? monthLong : monthShort).format(date(m)).replace(".", "")}</span>
                <span className="text-faint tabular-nums">{single ? `${m.count} séance${m.count > 1 ? "s" : ""}` : m.count}</span>
              </p>
            )}
            <ol className={`grid grid-cols-7 ${single ? "gap-1.5" : "gap-[3px]"}`} aria-label={`${monthLong.format(date(m))} : ${m.count} séances`}>
              {m.cells.map((c, i) => {
                if (!c) return <li key={i} aria-hidden="true" />;
                const active = c.kinds.length > 0;
                const cls = `flex w-full items-center justify-center ${compact ? "h-8 rounded-[8px] text-[13px]" : single ? "aspect-square rounded-[10px] text-[15px]" : "aspect-square rounded-[3px]"} ${
                  active ? "font-bold text-on-accent" : c.future ? "bg-raised/40 text-faint/60" : "bg-raised text-faint"
                } ${c.today ? "outline-2 outline-offset-1 outline-ink" : ""}`;
                const style = active ? { background: background(c.kinds) } : undefined;
                return (
                  <li key={i} title={c.detail ? `${c.day} : ${c.detail}` : undefined}>
                    {single && c.id ? (
                      <Link href={`/seance/${c.id}`} aria-label={`${c.day} : ${c.detail}`} className={`press ${cls}`} style={style}>
                        {c.day}
                      </Link>
                    ) : (
                      <span className={cls} style={style}>
                        {single && c.day}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
      <Legend />
    </div>
  );
}

export function Legend() {
  return (
    <ul className="flex gap-4 text-sm text-faint" aria-label="Légende">
      {(Object.keys(KIND_LABELS) as DayKind[]).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR[k] }} />
          {KIND_LABELS[k]}
        </li>
      ))}
    </ul>
  );
}

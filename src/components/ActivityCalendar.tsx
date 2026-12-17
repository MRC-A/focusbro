import Link from "next/link";
import { KIND_LABELS, PERIODS, type CalendarMonth, type DayKind, type PeriodMonths } from "@/lib/workouts/calendar";

const COLOR: Record<DayKind, string> = {
  muscu: "var(--color-accent)",
  course: "var(--color-cardio)",
  padel: "var(--color-padel)",
  autre: "var(--color-other)",
};

const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const date = (m: CalendarMonth) => new Date(Date.UTC(m.year, m.month, 1));

function rangeLabel(months: CalendarMonth[]) {
  const last = months[0];
  const first = months[months.length - 1];
  if (months.length === 1) return cap(monthLong.format(date(last)));
  const from = cap(monthShort.format(date(first)));
  const to = monthLong.format(date(last));
  return first.year === last.year ? `${from} – ${to}` : `${from} ${first.year} – ${to}`;
}

/** Fond d'une case : une couleur par sport pratiqué ce jour-là (bandes verticales si plusieurs). */
function background(kinds: DayKind[]) {
  if (kinds.length === 1) return COLOR[kinds[0]];
  const step = 100 / kinds.length;
  return `linear-gradient(90deg, ${kinds.map((k, i) => `${COLOR[k]} ${i * step}% ${(i + 1) * step}%`).join(", ")})`;
}

export function ActivityCalendar({ months, period }: { months: CalendarMonth[]; period: PeriodMonths }) {
  const total = months.reduce((n, m) => n + m.count, 0);
  const used = new Set(months.flatMap((m) => m.cells.flatMap((c) => c?.kinds ?? [])));
  const single = months.length === 1;

  return (
    <section aria-labelledby="calendar-title" className="flex flex-col gap-4 rounded-[20px] border border-line bg-surface p-[18px]">
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="calendar-title" className="font-display text-xl font-bold leading-tight">
            {rangeLabel(months)}
          </h2>
          <p className="text-xs text-faint">séances</p>
        </div>
        <p className="font-display text-[44px] font-bold leading-none text-accent">{total}</p>
      </div>

      <nav aria-label="Période" className="flex gap-1.5 rounded-[14px] border border-line bg-bg p-1">
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={p === 6 ? "/" : `/?periode=${p}`}
            scroll={false}
            aria-current={p === period ? "page" : undefined}
            className={`flex h-9 flex-1 items-center justify-center rounded-[10px] text-sm font-semibold ${
              p === period ? "bg-ink text-bg" : "text-muted"
            }`}
          >
            {p} mois
          </Link>
        ))}
      </nav>

      <div className={`grid gap-x-4 gap-y-5 ${single ? "grid-cols-1" : "grid-cols-3"}`}>
        {months.map((m) => (
          <div key={`${m.year}-${m.month}`} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between text-xs font-semibold tracking-wider">
              <span className="uppercase">{monthShort.format(date(m)).replace(".", "")}</span>
              <span className="text-faint">{m.count}</span>
            </div>
            <ol className={`grid grid-cols-7 ${single ? "gap-1.5" : "gap-[3px]"}`} aria-label={`${monthLong.format(date(m))} : ${m.count} séances`}>
              {m.cells.map((c, i) =>
                c ? (
                  <li
                    key={i}
                    title={c.kinds.length ? `${c.day} : ${c.kinds.map((k) => KIND_LABELS[k]).join(" + ")}` : undefined}
                    className={`aspect-square ${single ? "rounded-md" : "rounded-[3px]"} ${
                      c.kinds.length ? "" : c.future ? "bg-line/40" : "bg-line"
                    } ${c.today ? "outline-2 outline-offset-1 outline-ink" : ""}`}
                    style={c.kinds.length ? { background: background(c.kinds) } : undefined}
                  >
                    {single && (
                      <span className={`flex h-full items-center justify-center text-[11px] ${c.kinds.length ? "font-semibold text-bg" : "text-faint"}`}>
                        {c.day}
                      </span>
                    )}
                  </li>
                ) : (
                  <li key={i} aria-hidden="true" />
                ),
              )}
            </ol>
          </div>
        ))}
      </div>

      {used.size > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Légende">
          {(Object.keys(KIND_LABELS) as DayKind[])
            .filter((k) => used.has(k))
            .map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR[k] }} />
                {KIND_LABELS[k]}
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

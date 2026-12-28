import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Legend } from "@/components/ActivityCalendar";
import { ActivityStrip, StripScale } from "@/components/ActivityStrip";
import { Avatar } from "@/components/Avatar";
import { SubHeader } from "@/components/BackButton";
import { KudosButton } from "@/components/KudosButton";
import { catBg, SectionTitle, Segmented } from "@/components/ui";
import { workoutLabel, workoutMeta } from "@/components/WorkoutList";
import { activityDays, globalFeed, leaderboard, publicProfiles } from "@/lib/community/queries";
import {
  BOARD_PERIODS,
  buildGrids,
  duel,
  formatMetric,
  parsePeriod,
  periodStart,
  sortBoard,
  stripRange,
  type BoardPeriod,
  type DayCat,
} from "@/lib/community/ranking";
import { agoLabel, daysBetween, parisToday } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Face-à-face" };

const PERIOD_WORD: Record<BoardPeriod, string> = { semaine: "cette semaine", mois: "ce mois-ci", annee: "cette année" };
const ordinal = (n: number) => `${n}${n === 1 ? "er" : "e"}`;

/** Quelqu'un du classement : ce qu'il a fait, qui de vous deux est devant, et ses dernières séances. */
export default async function PersonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ periode?: string }> }) {
  const [{ id }, { periode }] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(id).success) notFound();
  const period = parsePeriod(periode);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const since = periodStart(period);
  const { start, days } = stripRange(period);
  const people = await publicProfiles(supabase);
  const person = people.find((p) => p.user_id === id);
  if (!person) notFound();
  const [rows, active, recent] = await Promise.all([
    leaderboard(supabase, since),
    activityDays(supabase, since),
    globalFeed(supabase, { userId, people, of: id, days: 365, limit: 5 }),
  ]);

  const self = id === userId;
  const board = sortBoard(rows, "regularite");
  const them = board.find((r) => r.user_id === id);
  const me = board.find((r) => r.user_id === userId);
  const name = person.username || person.display_name || "Anonyme";
  const rank = them?.active_days ? board.findIndex((r) => r.active_days === them.active_days) + 1 : 0;
  const grids = buildGrids(active, start, days);
  const empty = Array<DayCat>(days).fill("");
  const theirGrid = grids.get(id) ?? empty;
  const myGrid = grids.get(userId) ?? empty;
  const together = myGrid.filter((c, i) => c && theirGrid[i]).length;
  const todayIndex = daysBetween(start, parisToday());
  const { lines, won, lost } = me && them ? duel(me, them) : { lines: [], won: 0, lost: 0 };

  const headline = self
    ? them?.active_days
      ? `${formatMetric(them.active_days, "regularite")} ${PERIOD_WORD[period]}`
      : `Rien encore ${PERIOD_WORD[period]}`
    : lines.length === 0
      ? `Aucun de vous deux n'a bougé ${PERIOD_WORD[period]}`
      : won === lost
        ? "Égalité entre vous deux"
        : won > lost
          ? `Tu mènes ${won} à ${lost}`
          : `${name} mène ${lost} à ${won}`;

  return (
    <div className="flex flex-col gap-6">
      <SubHeader
        href={period === "semaine" ? "/classement" : `/classement?periode=${period}`}
        back="Classement"
        title={self ? "Toi" : name}
        sub={[rank ? ordinal(rank) : null, recent[0] ? `dernière séance ${agoLabel(recent[0].performed_at)}` : "pas encore de séance"].filter(Boolean).join(", ")}
        action={<Avatar person={person} size={44} />}
      />
      <Segmented
        label="Période"
        items={BOARD_PERIODS.map((p) => ({ ...p, href: `/classement/${id}${p.id === "semaine" ? "" : `?periode=${p.id}`}` }))}
        active={period}
      />

      <p className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.015em] text-balance">{headline}</p>

      <section aria-label="Jour par jour" className="flex flex-col gap-3">
        <StripScale period={period} start={start} days={days} />
        {!self && (
          <div>
            <p className="mb-1.5 text-[15px] font-semibold">Toi</p>
            <ActivityStrip period={period} grid={myGrid} todayIndex={todayIndex} />
          </div>
        )}
        <div>
          {!self && <p className="mb-1.5 truncate text-[15px] font-semibold">{name}</p>}
          <ActivityStrip period={period} grid={theirGrid} todayIndex={todayIndex} />
        </div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <Legend />
          {!self && together > 0 && (
            <p className="text-right text-sm text-muted">
              {together} jour{together > 1 ? "s" : ""} en commun
            </p>
          )}
        </div>
      </section>

      {lines.length > 0 &&
        (self ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
            {lines.map((l) => (
              <div key={l.metric} className="flex flex-col-reverse justify-end">
                <dt className="text-sm text-faint">{l.label}</dt>
                <dd className="font-display text-[26px] font-extrabold leading-tight tabular-nums">{formatMetric(l.mine, l.metric)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <section aria-labelledby="duel-title" className="rounded-card bg-surface p-4">
            <h2 id="duel-title" className="flex justify-between gap-4 text-[17px] font-bold">
              <span>Toi</span>
              <span className="truncate">{name}</span>
            </h2>
            <ul className="mt-3 flex flex-col gap-4">
              {lines.map((l) => {
                const max = Math.max(l.mine, l.theirs);
                const side = (v: number, wins: boolean) => ({ text: wins ? "font-extrabold text-good" : "font-semibold text-muted", bar: wins ? "bg-good" : "bg-faint", width: `${(v / max) * 100}%` });
                const a = side(l.mine, l.mine > l.theirs);
                const b = side(l.theirs, l.theirs > l.mine);
                return (
                  <li key={l.metric}>
                    <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2">
                      <span className={`text-[17px] tabular-nums ${a.text}`}>{formatMetric(l.mine, l.metric)}</span>
                      <span className="text-sm text-faint">{l.label}</span>
                      <span className={`text-right text-[17px] tabular-nums ${b.text}`}>{formatMetric(l.theirs, l.metric)}</span>
                    </div>
                    {/* Les deux barres partent du centre : la plus longue gagne. */}
                    <div className="mt-1.5 grid grid-cols-2 gap-1" aria-hidden="true">
                      <span className="flex h-2 justify-end overflow-hidden rounded-l-full bg-raised">
                        <span className={`rounded-l-full ${a.bar}`} style={{ width: a.width }} />
                      </span>
                      <span className="flex h-2 overflow-hidden rounded-r-full bg-raised">
                        <span className={`rounded-r-full ${b.bar}`} style={{ width: b.width }} />
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

      {recent.length > 0 && (
        <section aria-labelledby="last-title">
          <SectionTitle id="last-title">Dernières séances</SectionTitle>
          <ul>
            {recent.map((w) => (
              <li key={w.id} className="flex min-h-16 items-center gap-3 border-t border-surface first:border-t-0">
                <Link href={`/seance/${w.id}`} className="press flex min-w-0 flex-1 items-center gap-3.5 py-2.5">
                  <span aria-hidden="true" className={`h-9 w-1.5 shrink-0 rounded-full ${catBg(w.category)}`} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{workoutLabel(w)}</span>
                    <span className="block truncate text-sm text-faint">{workoutMeta(w)}</span>
                  </span>
                </Link>
                {!self && <KudosButton workoutId={w.id} active={w.kudoed} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

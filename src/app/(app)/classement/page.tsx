import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Legend } from "@/components/ActivityCalendar";
import { FeedList } from "@/components/FeedList";
import { Leaderboard } from "@/components/Leaderboard";
import { PageTitle, SectionTitle, Segmented } from "@/components/ui";
import { activityDays, globalFeed, leaderboard, publicProfiles } from "@/lib/community/queries";
import {
  BOARD_METRICS,
  BOARD_PERIODS,
  buildGrids,
  gridStart,
  metricValue,
  parseMetric,
  parsePeriod,
  periodStart,
  positionSentence,
  sortBoard,
  type BoardMetric,
  type BoardPeriod,
} from "@/lib/community/ranking";
import { daysBetween, parisMidnight, parisToday } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";
import { ShareAppButton } from "./ShareAppButton";

export const metadata: Metadata = { title: "Classement" };

const PERIOD_WORD: Record<BoardPeriod, string> = { semaine: "cette semaine", mois: "ce mois-ci", annee: "cette année" };

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ mesure?: string; periode?: string }> }) {
  const params = await searchParams;
  const metric = parseMetric(params.mesure);
  const period = parsePeriod(params.periode);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const start = gridStart();
  const [rows, days, feed, { data: me }] = await Promise.all([
    leaderboard(supabase, periodStart(period)),
    activityDays(supabase, parisMidnight(start)),
    globalFeed(supabase, { userId, people: publicProfiles(supabase), days: 14, limit: 12 }),
    supabase.from("profiles").select("username").eq("id", userId).maybeSingle(),
  ]);
  const board = sortBoard(rows, metric);
  const info = BOARD_METRICS.find((m) => m.id === metric)!;
  const mine = board.find((r) => r.is_me);
  const value = mine ? metricValue(mine, metric) : 0;
  const rank = board.findIndex((r) => metricValue(r, metric) === value) + 1;
  const sentence = positionSentence(board, metric);

  const href = (o: { mesure?: BoardMetric; periode?: BoardPeriod }) => {
    const q = new URLSearchParams();
    const m = o.mesure ?? metric;
    const p = o.periode ?? period;
    if (m !== "regularite") q.set("mesure", m);
    if (p !== "semaine") q.set("periode", p);
    const s = q.toString();
    return s ? `/classement?${s}` : "/classement";
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTitle sub="Classement">{value > 0 ? `Tu es ${rank}${rank === 1 ? "er" : "e"} sur ${board.length} ${PERIOD_WORD[period]}` : board.some((r) => metricValue(r, metric) > 0) ? `Pas encore classé ${PERIOD_WORD[period]}` : `Personne n'a encore bougé ${PERIOD_WORD[period]}`}</PageTitle>

      <div className="flex flex-col gap-3">
        <Segmented label="Période" items={BOARD_PERIODS.map((p) => ({ ...p, href: href({ periode: p.id }) }))} active={period} />
        <nav aria-label="Classer par" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
          {BOARD_METRICS.map((m) => (
            <Link
              key={m.id}
              href={href({ mesure: m.id })}
              scroll={false}
              aria-current={m.id === metric ? "true" : undefined}
              className={`press flex h-10 shrink-0 items-center rounded-full px-4 text-[15px] ${m.id === metric ? "bg-ink font-semibold text-bg" : "bg-surface text-muted"}`}
            >
              {m.label}
            </Link>
          ))}
        </nav>
      </div>

      <section aria-label="Classement" className="-mx-2">
        <Leaderboard rows={board} metric={metric} grids={buildGrids(days, start)} todayIndex={daysBetween(start, parisToday())} />
        <div className="mt-3 flex flex-col gap-2 px-3">
          {sentence && value > 0 && <p className="text-[15px] text-muted">{sentence}</p>}
          <p className="text-sm text-faint">{info.help} Les cases montrent les 4 dernières semaines.</p>
          <Legend />
        </div>
      </section>

      {feed.length > 0 && (
        <section aria-labelledby="feed-title">
          <SectionTitle id="feed-title">Chez les autres</SectionTitle>
          <FeedList items={feed} />
        </section>
      )}

      <section aria-label="Inviter" className="flex flex-col gap-2">
        <ShareAppButton />
        {!me?.username && (
          <p className="text-center text-sm text-faint">
            Choisis un pseudo dans ton{" "}
            <Link href="/profil" className="text-ink underline">
              profil
            </Link>{" "}
            pour apparaître sous ce nom.
          </p>
        )}
      </section>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { FeedList } from "@/components/FeedList";
import { activityDays, globalFeed, leaderboard, publicProfiles } from "@/lib/community/queries";
import { ActivityGrid } from "@/components/ActivityGrid";
import { Leaderboard } from "@/components/Leaderboard";
import {
  buildGrids,
  gridStart,
  parisMidnight,
  parseMetric,
  parsePeriod,
  periodStart,
  type BoardMetric,
  type BoardPeriod,
} from "@/lib/community/ranking";
import { parisToday } from "@/lib/workouts/plans";
import { createClient, getUserId } from "@/lib/supabase/server";
import { ShareAppButton } from "./ShareAppButton";

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ mesure?: string; periode?: string }> }) {
  const params = await searchParams;
  const metric = parseMetric(params.mesure);
  const period = parsePeriod(params.periode);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const peopleP = publicProfiles(supabase);
  const start = gridStart();
  const [rows, days, feed, { data: me }] = await Promise.all([
    leaderboard(supabase, periodStart(period)),
    activityDays(supabase, parisMidnight(start)),
    globalFeed(supabase, { userId, people: peopleP, days: 14, limit: 20 }),
    supabase.from("profiles").select("username").eq("id", userId).maybeSingle(),
  ]);
  const grids = buildGrids(days, start);
  const todayIndex = Math.round((new Date(`${parisToday()}T12:00:00Z`).getTime() - new Date(`${start}T12:00:00Z`).getTime()) / 86_400_000);
  const calendar = (
    <ActivityGrid
      players={rows.map((r) => ({ person: r, grid: grids.get(r.user_id) ?? Array(28).fill("") }))}
      start={start}
      todayIndex={todayIndex}
    />
  );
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
      <Leaderboard rows={rows} metric={metric} period={period} hrefFor={href} calendar={calendar} />

      {feed.length > 0 && (
        <section aria-labelledby="feed-title" className="flex flex-col gap-2">
          <h2 id="feed-title" className="text-[15px] font-semibold">
            Dernières séances des autres
          </h2>
          <FeedList items={feed} />
        </section>
      )}

      <section aria-label="Inviter" className="flex flex-col gap-2">
        <ShareAppButton />
        {!me?.username && (
          <p className="text-center text-xs text-faint">
            Choisis un pseudo dans ton{" "}
            <Link href="/profil" className="text-accent underline">
              profil
            </Link>{" "}
            pour apparaître sous ce nom.
          </p>
        )}
      </section>
    </div>
  );
}

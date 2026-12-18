import Link from "next/link";
import { redirect } from "next/navigation";
import { FeedList } from "@/components/FeedList";
import { globalFeed, leaderboard, publicProfiles } from "@/lib/community/queries";
import {
  BOARD_METRICS,
  BOARD_PERIODS,
  formatMetric,
  metricValue,
  parseMetric,
  parsePeriod,
  periodStart,
  sortBoard,
  type BoardMetric,
  type BoardPeriod,
} from "@/lib/community/ranking";
import { createClient, getUserId } from "@/lib/supabase/server";
import { ShareAppButton } from "./ShareAppButton";

const card = "flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]";
const PERIOD_WORD: Record<BoardPeriod, string> = { semaine: "cette semaine", mois: "ce mois-ci", annee: "cette année" };

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ mesure?: string; periode?: string }> }) {
  const params = await searchParams;
  const metric = parseMetric(params.mesure);
  const period = parsePeriod(params.periode);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const peopleP = publicProfiles(supabase);
  const [rows, feed, { data: me }] = await Promise.all([
    leaderboard(supabase, periodStart(period)),
    globalFeed(supabase, { userId, people: peopleP, days: 14, limit: 20 }),
    supabase.from("profiles").select("username").eq("id", userId).maybeSingle(),
  ]);
  const board = sortBoard(rows, metric);
  const best = Math.max(...board.map((r) => metricValue(r, metric)), 1);
  const myRank = board.findIndex((r) => r.is_me) + 1;
  const info = BOARD_METRICS.find((m) => m.id === metric)!;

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
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-[26px] font-bold tracking-tight">Classement</h1>

      <section aria-labelledby="board-title" className={card}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="board-title" className="text-[15px] font-semibold">
            {info.label} {PERIOD_WORD[period]}
          </h2>
          {myRank > 0 && (
            <span className="shrink-0 text-xs text-faint">
              Toi : {myRank}
              <sup>{myRank === 1 ? "er" : "e"}</sup> / {board.length}
            </span>
          )}
        </div>

        <nav aria-label="Période" className="grid grid-cols-3 rounded-xl border border-line p-1 text-sm">
          {BOARD_PERIODS.map((p) => (
            <Link
              key={p.id}
              href={href({ periode: p.id })}
              scroll={false}
              aria-current={p.id === period ? "true" : undefined}
              className={`flex h-9 items-center justify-center rounded-lg ${p.id === period ? "bg-bg font-semibold text-ink" : "text-faint"}`}
            >
              {p.label}
            </Link>
          ))}
        </nav>

        <nav aria-label="Mesure" className="flex flex-wrap gap-1.5">
          {BOARD_METRICS.map((m) => (
            <Link
              key={m.id}
              href={href({ mesure: m.id })}
              scroll={false}
              aria-current={m.id === metric ? "true" : undefined}
              className={`flex h-9 items-center rounded-full border px-3 text-xs ${
                m.id === metric ? "border-accent bg-accent-dim font-semibold text-accent" : "border-line text-muted"
              }`}
            >
              {m.label}
            </Link>
          ))}
        </nav>
        <p className="text-xs text-faint">{info.help}</p>

        <ol className="flex flex-col">
          {board.map((r, i) => {
            const v = metricValue(r, metric);
            return (
              <li key={r.user_id}>
                <Link
                  href={`/classement/${r.user_id}`}
                  className={`flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-t-0 active:opacity-70 ${r.is_me ? "-mx-2 rounded-xl border-transparent bg-accent-dim px-2" : ""}`}
                >
                  <span className={`w-5 text-center font-display font-bold ${i < 3 && v > 0 ? "text-accent" : "text-faint"}`}>{i + 1}</span>
                  <span className="flex w-28 min-w-0 flex-col">
                    <span className={`truncate ${r.is_me ? "font-semibold text-accent" : "font-medium"}`}>
                      {r.is_me ? "Toi" : r.username || r.display_name}
                    </span>
                    {!r.is_me && r.username && r.display_name && (
                      <span className="truncate text-[11px] text-faint">{r.display_name}</span>
                    )}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                    <span
                      className={`block h-full rounded-full ${r.is_me ? "bg-accent" : "bg-muted"}`}
                      style={{ width: `${(v / best) * 100}%` }}
                    />
                  </span>
                  <span className="w-16 text-right font-display font-bold tabular-nums">{formatMetric(v, metric)}</span>
                </Link>
              </li>
            );
          })}
        </ol>
        <p className="text-[11px] text-faint">Touche un nom pour voir son résumé.</p>
      </section>

      <section aria-labelledby="feed-title" className="flex flex-col gap-2">
        <h2 id="feed-title" className="mt-1 text-[15px] font-semibold">
          Fil d&apos;activité
        </h2>
        {feed.length > 0 ? (
          <FeedList items={feed} />
        ) : (
          <p className="rounded-[20px] border border-line bg-surface p-[18px] text-sm text-muted">
            Personne d&apos;autre n&apos;a enregistré de séance ces 14 derniers jours.
          </p>
        )}
      </section>

      <section aria-label="Inviter" className={card}>
        <ShareAppButton />
        {!me?.username && (
          <p className="text-xs text-faint">
            Choisis un pseudo dans ton{" "}
            <Link href="/profil" className="text-accent underline">
              profil
            </Link>{" "}
            pour apparaître sous ce nom dans le classement.
          </p>
        )}
      </section>
    </div>
  );
}

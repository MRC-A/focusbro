import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Leaderboard } from "@/components/Leaderboard";
import { PageTitle, Segmented } from "@/components/ui";
import { WallLink } from "@/components/WallLink";
import { leaderboard } from "@/lib/community/queries";
import { BOARD_PERIODS, parsePeriod, periodStart, positionSentence, sortBoard } from "@/lib/community/ranking";
import { unseenKudos } from "@/lib/community/wall-seen";
import { createClient, getUserId } from "@/lib/supabase/server";
import { ShareAppButton } from "./ShareAppButton";

export const metadata: Metadata = { title: "Classement" };

/** Une seule question : qui s'est entraîné le plus de jours ? Le reste (duel, temps, tonnage) est sur la page de chacun. */
export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const period = parsePeriod((await searchParams).periode);
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const [rows, unseen] = await Promise.all([leaderboard(supabase, periodStart(period)), unseenKudos(supabase, userId)]);
  const board = sortBoard(rows, "regularite");
  const mine = board.find((r) => r.is_me);
  const started = board.some((r) => r.active_days > 0);
  const summary = !started
    ? "Personne n'a encore bougé. À toi d'ouvrir."
    : mine?.active_days
      ? positionSentence(board, "regularite")
      : "Tu n'es pas encore classé. Une séance suffit.";

  return (
    <div className="flex flex-col gap-5">
      <PageTitle action={<WallLink unseen={unseen} label="Mur" />}>Classement</PageTitle>
      <Segmented label="Période" items={BOARD_PERIODS.map((p) => ({ ...p, href: p.id === "semaine" ? "/classement" : `/classement?periode=${p.id}` }))} active={period} />
      <p className="text-[17px] text-muted">{summary}</p>
      <section aria-label="Jours d'entraînement" className="-mx-2">
        <Leaderboard rows={board} />
      </section>
      <div className="mt-2 flex flex-col gap-2">
        <ShareAppButton />
        {mine && !mine.username && (
          <p className="text-center text-sm text-faint">
            Choisis un pseudo dans ton{" "}
            <Link href="/profil" className="text-ink underline">
              profil
            </Link>{" "}
            pour apparaître sous ce nom.
          </p>
        )}
      </div>
    </div>
  );
}

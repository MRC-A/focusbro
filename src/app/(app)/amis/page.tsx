import Link from "next/link";
import { redirect } from "next/navigation";
import { FeedList } from "@/components/FeedList";
import { friendsFeed, friendsList, weeklyBoard } from "@/lib/friends/queries";
import { createClient, getUserId } from "@/lib/supabase/server";
import { startOfWeek } from "@/lib/workouts/week";
import { AddFriendForm } from "./AddFriendForm";
import { InviteButton } from "./InviteButton";
import { removeFriend, respondFriend } from "./actions";

const card = "flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-[18px]";

export default async function FriendsPage({ searchParams }: { searchParams: Promise<{ bienvenue?: string }> }) {
  const { bienvenue } = await searchParams;
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const friendsP = friendsList(supabase);
  const [friends, feed, board, { data: me }] = await Promise.all([
    friendsP,
    friendsFeed(supabase, { userId, friends: friendsP }),
    weeklyBoard(supabase, startOfWeek(new Date())),
    supabase.from("profiles").select("username, weekly_goal").eq("id", userId).maybeSingle(),
  ]);
  const accepted = friends.filter((f) => f.status === "acceptee");
  const incoming = friends.filter((f) => f.status === "en_attente" && !f.requested_by_me);
  const outgoing = friends.filter((f) => f.status === "en_attente" && f.requested_by_me);
  const goal = me?.weekly_goal ?? 4;
  const best = Math.max(...board.map((r) => r.sessions), 1);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display text-[26px] font-bold tracking-tight">Amis</h1>

      {bienvenue && (
        <p role="status" className="rounded-2xl bg-accent p-4 font-semibold text-bg">
          C&apos;est fait, vous êtes amis.
        </p>
      )}

      {incoming.length > 0 && (
        <section aria-labelledby="incoming-title" className={card}>
          <h2 id="incoming-title" className="text-[15px] font-semibold">
            Demandes reçues
          </h2>
          <ul className="flex flex-col gap-2">
            {incoming.map((f) => (
              <li key={f.friend_id} className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate">
                  {f.display_name} {f.username && <span className="text-faint">@{f.username}</span>}
                </p>
                <form action={respondFriend}>
                  <input type="hidden" name="id" value={f.friend_id} />
                  <input type="hidden" name="accept" value="1" />
                  <button type="submit" className="h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-bg">
                    Accepter
                  </button>
                </form>
                <form action={respondFriend}>
                  <input type="hidden" name="id" value={f.friend_id} />
                  <button type="submit" className="h-11 rounded-xl border border-line px-3 text-sm text-muted">
                    Refuser
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      {accepted.length > 0 && (
        <section aria-labelledby="board-title" className={card}>
          <div className="flex items-baseline justify-between">
            <h2 id="board-title" className="text-[15px] font-semibold">
              Régularité cette semaine
            </h2>
            <span className="text-xs text-faint">séances</span>
          </div>
          <ol className="flex flex-col gap-2.5">
            {board.map((r, i) => (
              <li key={r.user_id} className="flex items-center gap-3 text-sm">
                <span className="w-4 text-faint">{i + 1}</span>
                <span className={`w-24 truncate ${r.is_me ? "font-semibold text-accent" : ""}`}>
                  {r.is_me ? "Toi" : r.display_name || r.username}
                </span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                  <span
                    className={`block h-full rounded-full ${r.is_me ? "bg-accent" : "bg-muted"}`}
                    style={{ width: `${(r.sessions / best) * 100}%` }}
                  />
                </span>
                <span className="w-5 text-right font-display font-bold">{r.sessions}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-faint">
            Compte toutes les séances, même privées : seul le nombre est partagé. Ton objectif : {goal} par semaine.
          </p>
        </section>
      )}

      <section aria-labelledby="feed-title" className="flex flex-col gap-2">
        <h2 id="feed-title" className="mt-1 text-[15px] font-semibold">
          Fil d&apos;activité
        </h2>
        {feed.length > 0 ? (
          <FeedList items={feed} />
        ) : (
          <p className="rounded-[20px] border border-line bg-surface p-[18px] text-sm text-muted">
            {accepted.length === 0
              ? "Invite tes potes pour voir leurs séances ici et vous motiver entre vous."
              : "Rien de partagé par tes amis ces 30 derniers jours."}
          </p>
        )}
      </section>

      <section aria-labelledby="invite-title" className={card}>
        <h2 id="invite-title" className="text-[15px] font-semibold">
          Ajouter des amis
        </h2>
        <InviteButton />
        <AddFriendForm />
        {!me?.username && (
          <p className="text-xs text-faint">
            Choisis un pseudo dans ton{" "}
            <Link href="/profil" className="text-accent underline">
              profil
            </Link>{" "}
            pour qu&apos;on puisse t&apos;ajouter.
          </p>
        )}
        {outgoing.length > 0 && (
          <p className="text-xs text-faint">En attente : {outgoing.map((f) => f.display_name || f.username).join(", ")}</p>
        )}
      </section>

      {accepted.length > 0 && (
        <details className={card}>
          <summary className="flex h-6 cursor-pointer items-center text-[15px] font-semibold">
            Mes amis ({accepted.length})
          </summary>
          <ul className="flex flex-col gap-2">
            {accepted.map((f) => (
              <li key={f.friend_id} className="flex items-center gap-2">
                <p className="min-w-0 flex-1 truncate">
                  {f.display_name} {f.username && <span className="text-faint">@{f.username}</span>}
                </p>
                <form action={removeFriend}>
                  <input type="hidden" name="id" value={f.friend_id} />
                  <button type="submit" className="h-11 rounded-xl border border-line px-3 text-sm text-faint">
                    Retirer
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

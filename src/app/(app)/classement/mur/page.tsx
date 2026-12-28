import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { SubHeader } from "@/components/BackButton";
import { KudosButton } from "@/components/KudosButton";
import { catBg, Icon, SectionTitle } from "@/components/ui";
import { workoutLabel, workoutMeta } from "@/components/WorkoutList";
import { globalFeed, publicProfiles, type FeedItem, type Person } from "@/lib/community/queries";
import { groupByDay, kudosSentence } from "@/lib/community/wall";
import { createClient, getUserId } from "@/lib/supabase/server";
import { MarkSeen } from "./MarkSeen";

export const metadata: Metadata = { title: "Mur d'activité" };

/** Les séances de tout le monde, les miennes comprises, et qui a dit bravo à qui. */
export default async function WallPage() {
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");

  const at = new Date().toISOString();
  const people = await publicProfiles(supabase);
  const days = groupByDay(await globalFeed(supabase, { userId, people, mine: true }));

  return (
    <div className="flex flex-col gap-6">
      <MarkSeen at={at} />
      <SubHeader href="/classement" back="Classement" title="Mur d'activité" />
      {days.length === 0 && <p className="text-[17px] text-muted">Aucune séance ces 30 derniers jours. À toi d&apos;ouvrir.</p>}
      {days.map((d) => (
        <section key={d.day} aria-labelledby={`jour-${d.day}`}>
          <SectionTitle id={`jour-${d.day}`}>{d.label}</SectionTitle>
          <ul>
            {d.items.map((w) => (
              <li key={w.id} className="border-t border-surface py-3.5 first:border-t-0">
                <WallItem w={w} people={people} me={userId} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function WallItem({ w, people, me }: { w: FeedItem; people: Person[]; me: string }) {
  const mine = w.user_id === me;
  const author = people.find((p) => p.user_id === w.user_id) ?? { user_id: w.user_id, username: null, display_name: w.author };
  const meta = workoutMeta(w, { date: false });
  return (
    <article className="flex items-start gap-3">
      <Avatar person={author} size={40} />
      <div className="min-w-0 flex-1">
        <Link href={`/seance/${w.id}?de=mur`} className="press block">
          <span className="block truncate text-[15px] text-muted">{mine ? "Toi" : w.author}</span>
          <span className="flex items-center gap-2">
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${catBg(w.category)}`} />
            <span className="truncate text-[17px] font-semibold">{workoutLabel(w)}</span>
          </span>
          {meta && <span className="block truncate text-sm text-faint">{meta}</span>}
        </Link>
        {w.kudos > 0 && (
          <p className="mt-1.5 flex items-start gap-1.5 text-[15px] leading-snug">
            <Icon name="flame" size={16} className="mt-0.5 fill-current text-kudos" />
            <span className="min-w-0 break-words">{kudosSentence(w.kudos_from, people, me)}</span>
          </p>
        )}
      </div>
      {!mine && <KudosButton workoutId={w.id} active={w.kudoed} />}
    </article>
  );
}

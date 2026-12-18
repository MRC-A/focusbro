import { favoriteWeekday, type DayCat } from "@/lib/community/ranking";
import { Avatar, avatarColor, type AvatarPerson } from "./Avatar";

const DAYS = ["L", "M", "M", "J", "V", "S", "D"];
const TOP_LEFT = "polygon(0 0, 100% 0, 0 100%)";
const BOTTOM_RIGHT = "polygon(100% 0, 100% 100%, 0 100%)";

type Side = { person: AvatarPerson; grid: DayCat[] };

/** Ton calendrier contre celui d'un autre joueur : chaque case est coupée en deux, toi en haut à gauche. */
export function DuelCalendar({ me, other, todayIndex }: { me: Side; other: Side; todayIndex: number }) {
  const weeks = Math.ceil(me.grid.length / 7);
  const mine = me.grid.filter(Boolean).length;
  const theirs = other.grid.filter(Boolean).length;
  const together = me.grid.filter((c, i) => c && other.grid[i]).length;
  // Toi toujours en rouge, l'autre dans sa couleur (violet si la sienne est aussi rouge).
  const myColor = "#ff3b3b";
  const theirColor = avatarColor(other.person.user_id) === myColor ? "#b48cff" : avatarColor(other.person.user_id);
  const name = other.person.username || other.person.display_name;
  const myFav = favoriteWeekday(me.grid);
  const theirFav = favoriteWeekday(other.grid);

  return (
    <section aria-labelledby="duel-title" className="flex flex-col gap-3 rounded-[20px] border border-line bg-surface p-4">
      <h2 id="duel-title" className="text-[15px] font-semibold">
        Duel de régularité
      </h2>
      <div className="flex items-center justify-between rounded-2xl bg-bg p-3">
        <span className="flex items-center gap-2">
          <Avatar person={{ ...me.person, is_me: true }} size={36} color={myColor} />
          <span className="font-display text-3xl font-bold" style={{ color: myColor }}>
            {mine}
          </span>
        </span>
        <span className="text-center text-[11px] leading-tight text-faint">
          jours actifs
          <br />
          sur {weeks} semaines
        </span>
        <span className="flex items-center gap-2">
          <span className="font-display text-3xl font-bold" style={{ color: theirColor }}>
            {theirs}
          </span>
          <Avatar person={other.person} size={36} color={theirColor} />
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5" role="img" aria-label={`Toi ${mine} jours actifs, ${name} ${theirs}`}>
        {DAYS.map((d, i) => (
          <span key={i} aria-hidden="true" className="text-center text-[10px] text-faint">
            {d}
          </span>
        ))}
        {me.grid.map((c, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`relative aspect-square overflow-hidden rounded-md bg-line ${i > todayIndex ? "opacity-30" : ""} ${i === todayIndex ? "ring-1 ring-ink" : ""}`}
          >
            {c && <span className="absolute inset-0" style={{ background: myColor, clipPath: TOP_LEFT }} />}
            {other.grid[i] && <span className="absolute inset-0" style={{ background: theirColor, clipPath: BOTTOM_RIGHT }} />}
          </span>
        ))}
      </div>
      <p className="text-xs text-muted">
        Vous vous êtes entraînés le même jour <b className="text-ink">{together} fois</b>.
        {theirFav && myFav && theirFav === myFav
          ? ` Vous êtes tous les deux fidèles à vos ${myFav}.`
          : `${theirFav ? ` ${name} ne lâche pas ses ${theirFav}${myFav ? `, toi tes ${myFav}` : ""}.` : myFav ? ` Toi, tu ne lâches pas tes ${myFav}.` : ""}`}
      </p>
      <div className="flex gap-3 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <i className="h-2.5 w-2.5" style={{ background: myColor, clipPath: TOP_LEFT }} />
          Toi
        </span>
        <span className="flex items-center gap-1.5">
          <i className="h-2.5 w-2.5" style={{ background: theirColor, clipPath: BOTTOM_RIGHT }} />
          {name}
        </span>
      </div>
    </section>
  );
}

const AVATAR_COLORS = ["#ff3b3b", "#4da3ff", "#3ddc84", "#ff9f43", "#b48cff", "#ff6fb5"];

export type AvatarPerson = { user_id: string; username: string | null; display_name: string; is_me?: boolean };

export function avatarColor(userId: string) {
  return AVATAR_COLORS[[...userId].reduce((t, c) => t + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
}

/** Pastille ronde avec l'initiale du pseudo, couleur stable par utilisateur. */
export function Avatar({ person, size = 40, color: forced }: { person: AvatarPerson; size?: number; color?: string }) {
  const label = (person.username || person.display_name || "?").trim();
  const color = forced ?? avatarColor(person.user_id);
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full font-display font-bold uppercase"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `${color}26`, color, boxShadow: person.is_me ? `0 0 0 2px ${color}` : undefined }}
    >
      {label.slice(0, 1)}
    </span>
  );
}

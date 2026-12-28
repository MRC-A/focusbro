import { toggleKudos } from "@/app/(app)/classement/actions";
import { Icon } from "./ui";

/** Bouton « Bravo » sur la séance de quelqu'un d'autre. */
export function KudosButton({ workoutId, active }: { workoutId: string; active: boolean }) {
  return (
    <form action={toggleKudos}>
      <input type="hidden" name="id" value={workoutId} />
      <input type="hidden" name="on" value={active ? "0" : "1"} />
      <button
        type="submit"
        aria-pressed={active}
        aria-label={active ? "Retirer ton bravo" : "Dire bravo"}
        className={`flex h-11 min-w-11 items-center justify-center gap-1.5 press rounded-full px-3 text-sm font-semibold ${
          active ? "bg-accent-dim text-accent" : "bg-surface text-muted"
        }`}
      >
        <Icon name="flame" size={18} className={active ? "fill-current" : undefined} />
        Bravo
      </button>
    </form>
  );
}

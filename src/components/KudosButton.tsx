import { toggleKudos } from "@/app/(app)/classement/actions";

/** Bouton « Bravo » sur la séance de quelqu'un d'autre. */
export function KudosButton({ workoutId, count, active }: { workoutId: string; count: number; active: boolean }) {
  return (
    <form action={toggleKudos}>
      <input type="hidden" name="id" value={workoutId} />
      <input type="hidden" name="on" value={active ? "0" : "1"} />
      <button
        type="submit"
        aria-pressed={active}
        aria-label={active ? "Retirer ton bravo" : "Dire bravo"}
        className={`flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold ${
          active ? "border-accent bg-accent-dim text-accent" : "border-line text-muted"
        }`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill={active ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.6.6-2.8 1.5-3.8C10 9 12 8 12 2zM6 14a6 6 0 0 0 12 0" />
        </svg>
        {count > 0 ? count : "Bravo"}
      </button>
    </form>
  );
}

import Link from "next/link";
import { BackButton } from "@/components/BackButton";
import { CARDIO_LABELS, CARDIO_TYPES } from "@/lib/workouts/schema";

export default function NewWorkoutPage() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <BackButton href="/" />
        <h1 className="font-display text-[22px] font-bold">Ajouter une séance</h1>
      </div>

      <Link
        href="/seance/nouvelle/muscu"
        className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3"
      >
        <i aria-hidden="true" className="h-3 w-3 rounded bg-accent" />
        <span className="flex-1">
          <span className="block font-medium">Muscu</span>
          <span className="text-xs text-faint">Exercices, séries, charges</span>
        </span>
      </Link>

      <section aria-labelledby="cardio-title" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface px-4 py-4">
        <div className="flex items-center gap-3">
          <i aria-hidden="true" className="h-3 w-3 rounded bg-cardio" />
          <h2 id="cardio-title" className="font-medium">
            Cardio
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {CARDIO_TYPES.map((t) => (
            <Link
              key={t}
              href={`/seance/nouvelle/cardio?type=${t}`}
              className="flex h-11 items-center rounded-full border border-line bg-bg px-4 text-sm text-muted"
            >
              {CARDIO_LABELS[t]}
            </Link>
          ))}
        </div>
        <p className="text-xs text-faint">Tes sorties Strava pourront aussi être envoyées par Claude.</p>
      </section>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useDraft } from "@/lib/draft-store";
import { agoLabel } from "@/lib/paris";
import { isStale, progressOf, type Draft } from "@/lib/workouts/session";
import { buttonClass, Icon } from "./ui";

const HREF = "/seance/nouvelle/muscu";

/** Rappel au-dessus de la navigation : une séance est commencée et pas encore enregistrée. */
export function LiveBanner({ draft }: { draft: Draft }) {
  const { done, total } = progressOf(draft);
  const stale = isStale(draft);
  return (
    <div className="fixed inset-x-0 bottom-[calc(80px+env(safe-area-inset-bottom))] z-20 px-4">
      <Link href={HREF} className="press mx-auto flex h-14 max-w-[416px] items-center gap-3 rounded-control bg-ink px-4 text-bg">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold leading-tight">{draft.title || "Séance muscu"} {stale ? "à enregistrer" : "en cours"}</span>
          <span className="block text-sm leading-tight opacity-70">
            {done} série{done > 1 ? "s" : ""} sur {total}
          </span>
        </span>
        <span className="flex items-center gap-1 font-bold">
          {stale ? "Voir" : "Reprendre"} <Icon name="chevron" size={18} />
        </span>
      </Link>
    </div>
  );
}

/** Accueil : si une séance est commencée, c'est la seule chose à faire ; sinon la suite prévue. Une séance oubliée s'affiche en plus, sans cacher celle du jour. */
export function LiveOr({ children }: { children: React.ReactNode }) {
  const draft = useDraft();
  if (!draft) return children;
  const { done, total } = progressOf(draft);
  if (done === 0) return children;
  const stale = isStale(draft);
  const card = (
    <section aria-label="Séance en cours" className="flex flex-col gap-4 rounded-card bg-surface p-5">
      <div>
        <p className={`text-[15px] ${stale ? "text-warn" : "text-faint"}`}>{stale ? `Commencée ${agoLabel(new Date(draft.startedAt).toISOString())}, pas encore enregistrée` : "En cours, pas encore enregistrée"}</p>
        <h2 className="font-display mt-0.5 text-[24px] font-extrabold leading-tight">{draft.title || "Séance muscu"}</h2>
        <p className="mt-1 text-muted">
          {done} série{done > 1 ? "s" : ""} sur {total}
        </p>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-accent" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <Link href={HREF} className={buttonClass.primary}>
        {stale ? "Vérifier et enregistrer" : "Reprendre la séance"}
      </Link>
    </section>
  );
  return stale ? (
    <>
      {card}
      {children}
    </>
  ) : (
    card
  );
}

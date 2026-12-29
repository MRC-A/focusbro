"use client";

import Link from "next/link";
import { useDraft } from "@/lib/draft-store";
import { progressOf } from "@/lib/workouts/session";
import { buttonClass } from "./ui";

/** Page qui n'a pas pu s'afficher. Si une séance est en cours, on peut toujours y retourner. */
export function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  const draft = useDraft();
  const live = draft !== null && progressOf(draft).done > 0;
  return (
    <div role="alert" className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-6">
      <div>
        <h1 className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.015em]">Impossible de charger</h1>
        <p className="mt-3 text-[17px] text-muted">FocusBro n&apos;arrive pas à lire les données. Rien n&apos;est effacé. Réessaie dans un instant.</p>
      </div>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={onRetry} className={buttonClass.primary}>
          Réessayer
        </button>
        {live && (
          <Link href="/seance/nouvelle/muscu" className={buttonClass.secondary}>
            Retourner à ma séance
          </Link>
        )}
      </div>
    </div>
  );
}

export function NotFoundScreen() {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-6">
      <div>
        <h1 className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.015em]">Page introuvable</h1>
        <p className="mt-3 text-[17px] text-muted">Le lien est incomplet, ou la séance a été supprimée.</p>
      </div>
      <Link href="/" className={buttonClass.primary}>
        Retour à l&apos;accueil
      </Link>
    </div>
  );
}

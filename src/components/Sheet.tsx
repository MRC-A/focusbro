"use client";

import { useEffect, useRef } from "react";
import { Icon } from "./ui";

/** Feuille qui monte du bas de l'écran. Se ferme avec la croix, le fond ou Échap. */
export function Sheet({
  open,
  onClose,
  title,
  sub,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      // Fermée par Échap : on prévient. Fermée par la page (une autre feuille s'ouvre) : déjà su.
      onClose={() => open && onClose()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className="flex max-h-[86dvh] flex-col">
          <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
            <div className="min-w-0">
              <h2 className="text-[19px] font-bold leading-tight">{title}</h2>
              {sub && <p className="mt-0.5 text-sm text-faint">{sub}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Fermer" className="press -mt-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted">
              <Icon name="close" />
            </button>
          </div>
          <div className="overflow-y-auto overscroll-contain px-5 pb-[calc(20px+env(safe-area-inset-bottom))]">{children}</div>
        </div>
      )}
    </dialog>
  );
}

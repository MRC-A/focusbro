"use client";

import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { buttonClass, Icon } from "@/components/ui";
import { progressOf, type Draft } from "@/lib/workouts/session";

/** Vue d'ensemble de la séance : aller à un exercice, changer l'ordre, en ajouter. */
export function Programme({
  open,
  draft,
  onClose,
  onGo,
  onMove,
  onAdd,
  onCheckAll,
  onDiscard,
}: {
  open: boolean;
  draft: Draft;
  onClose: () => void;
  onGo: (i: number) => void;
  onMove: (i: number, dir: 1 | -1) => void;
  onAdd: () => void;
  onCheckAll: () => void;
  onDiscard: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const { done, total } = progressOf(draft);
  const arrow = "press flex h-11 w-9 items-center justify-center text-faint disabled:opacity-25";

  return (
    <Sheet
      open={open}
      onClose={() => {
        setConfirm(false);
        onClose();
      }}
      title="Programme"
      sub={`${done} série${done > 1 ? "s" : ""} sur ${total}`}
    >
      {draft.planNotes && <p className="mb-3 whitespace-pre-line rounded-control bg-raised p-3 text-[15px] text-muted">{draft.planNotes}</p>}
      <ol>
        {draft.exercises.map((e, i) => {
          const d = e.sets.filter((s) => s.done).length;
          const full = d === e.sets.length && d > 0;
          return (
            <li key={e.key} className="flex items-center border-t border-raised first:border-t-0">
              <button type="button" onClick={() => onGo(i)} aria-current={i === draft.current ? "step" : undefined} className="press flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 text-left">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${
                    full ? "bg-accent text-on-accent" : i === draft.current ? "bg-ink text-bg" : "bg-raised text-muted"
                  }`}
                >
                  {full ? <Icon name="check" size={16} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`block truncate font-semibold ${e.skipped ? "text-faint line-through" : ""}`}>{e.name}</span>
                  <span className="block text-sm text-faint">{e.skipped ? "Passé" : `${d}/${e.sets.length} séries`}</span>
                </span>
              </button>
              <button type="button" className={arrow} disabled={i === 0} onClick={() => onMove(i, -1)} aria-label={`Monter ${e.name}`}>
                <Icon name="up" size={18} />
              </button>
              <button type="button" className={arrow} disabled={i === draft.exercises.length - 1} onClick={() => onMove(i, 1)} aria-label={`Descendre ${e.name}`}>
                <Icon name="down" size={18} />
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex flex-col gap-2">
        <button type="button" onClick={onAdd} className={buttonClass.secondary}>
          <Icon name="plus" /> Ajouter un exercice
        </button>
        {done < total && (
          <button type="button" onClick={onCheckAll} className={buttonClass.quiet}>
            Séance déjà faite : tout cocher
          </button>
        )}
        <button type="button" onClick={() => (confirm ? onDiscard() : setConfirm(true))} className={`${buttonClass.quiet} ${confirm ? "text-warn" : "text-faint"}`}>
          {confirm ? "Toucher encore pour tout effacer" : "Abandonner la séance"}
        </button>
      </div>
    </Sheet>
  );
}

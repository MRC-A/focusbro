"use client";

import { useState } from "react";
import { deletePlan, postponePlan } from "@/app/(app)/seance/actions";
import { Sheet } from "./Sheet";
import { buttonClass, Icon } from "./ui";

/** Reporter ou retirer une séance prévue. */
export function PlanMenu({ id, title, canPostpone }: { id: string; title: string; canPostpone: boolean }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Options de ${title}`} className="press -mt-1.5 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted">
        <Icon name="more" size={22} />
      </button>
      <Sheet open={open} onClose={close} title={title}>
        <div className="flex flex-col gap-2">
          {canPostpone && (
            <form action={postponePlan} onSubmit={close}>
              <input type="hidden" name="id" value={id} />
              <button type="submit" className={`${buttonClass.secondary} w-full`}>
                Reporter à demain
              </button>
            </form>
          )}
          <form action={deletePlan} onSubmit={close}>
            <input type="hidden" name="id" value={id} />
            <button type="submit" className={`${buttonClass.quiet} w-full text-warn`}>
              Retirer du programme
            </button>
          </form>
        </div>
      </Sheet>
    </>
  );
}

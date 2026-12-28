"use client";

import { startTransition, useEffect, useRef } from "react";
import { markWallSeen } from "./actions";

/** Efface la pastille une fois le mur affiché. Une seule fois : l'action recharge la page, qui repasse un nouveau `at`. */
export function MarkSeen({ at }: { at: string }) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    startTransition(() => markWallSeen(at));
  }, [at]);
  return null;
}

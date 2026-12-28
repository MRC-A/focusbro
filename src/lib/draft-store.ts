"use client";

import { useSyncExternalStore } from "react";
import { DRAFT_KEY, parseDraft, type Draft } from "@/lib/workouts/session";

const CHANGED = "focusbro:brouillon";

let cache: { raw: string | null; draft: Draft | null } = { raw: null, draft: null };

function read(): Draft | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(DRAFT_KEY);
  } catch {
    /* stockage bloqué : pas de brouillon */
  }
  if (raw !== cache.raw) cache = { raw, draft: parseDraft(raw) };
  return cache.draft;
}

export function writeDraft(draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* stockage plein ou bloqué : la séance continue en mémoire */
  }
  window.dispatchEvent(new Event(CHANGED));
}

export const readDraft = read;

function subscribe(cb: () => void) {
  window.addEventListener(CHANGED, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGED, cb);
    window.removeEventListener("storage", cb);
  };
}

/** Séance en cours sur cet appareil (null côté serveur et si rien n'est commencé). */
export const useDraft = () => useSyncExternalStore(subscribe, read, () => null);

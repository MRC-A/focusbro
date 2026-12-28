"use client";

import { useEffect } from "react";
import { DEFAULT_REST } from "@/lib/workouts/session";

const SOUND_KEY = "focusbro:son";
const REST_KEY = "focusbro:repos";

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const CHANGED = "focusbro:reglages";
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* réglage non gardé */
  }
  window.dispatchEvent(new Event(CHANGED));
};
export function subscribeSettings(cb: () => void) {
  window.addEventListener(CHANGED, cb);
  return () => window.removeEventListener(CHANGED, cb);
}

export const soundOn = () => get(SOUND_KEY) !== "0";
export const setSoundOn = (on: boolean) => set(SOUND_KEY, on ? "1" : "0");
export const defaultRest = () => Number(get(REST_KEY)) || DEFAULT_REST;
export const setDefaultRest = (s: number) => set(REST_KEY, String(s));

let ctx: AudioContext | null = null;

/** À appeler pendant un toucher : iOS n'autorise le son qu'après un geste. */
export function armSound() {
  if (!soundOn() || typeof AudioContext === "undefined") return;
  // « ambient » : le bip se mélange à la musique au lieu de la couper, et respecte le mode silencieux.
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "ambient";
  ctx ??= new AudioContext();
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
}

/** Deux bips courts : fin du repos. */
export function beep() {
  if (!ctx || ctx.state !== "running" || !soundOn()) return;
  [0, 0.18].forEach((t, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    const at = ctx!.currentTime + t;
    osc.frequency.value = i ? 1174 : 880;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.35, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(at);
    osc.stop(at + 0.16);
  });
}

/** Garde l'écran allumé pendant la séance (iOS 18.4 et plus dans l'app installée). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (stopped) void l.release();
        else lock = l;
      } catch {
        /* refusé (batterie faible…) : l'écran se mettra en veille normalement */
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}

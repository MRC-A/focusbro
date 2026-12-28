"use client";

import { usePathname } from "next/navigation";
import { useDraft } from "@/lib/draft-store";
import { progressOf } from "@/lib/workouts/session";
import { BottomNav } from "./BottomNav";
import { LiveBanner } from "./LiveSession";

/** Cadre des pages : navigation en bas, sauf pendant une séance ou une correction (rien d'autre à faire). */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const draft = useDraft();
  const player = pathname === "/seance/nouvelle/muscu";
  const focus = player || pathname.endsWith("/modifier");
  const banner = !focus && pathname !== "/" && draft !== null && progressOf(draft).done > 0;

  return (
    <>
      {/* iPhone : fond opaque derrière l'heure et la Dynamic Island, le contenu défile dessous. */}
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-20 h-[env(safe-area-inset-top)] bg-bg" />
      <main
        className={`mx-auto max-w-md px-5 ${
          player ? "" : `pt-[calc(16px+env(safe-area-inset-top))] ${focus ? "" : banner ? "pb-[calc(184px+env(safe-area-inset-bottom))]" : "pb-[calc(108px+env(safe-area-inset-bottom))]"}`
        }`}
      >
        {children}
      </main>
      {banner && draft && <LiveBanner draft={draft} />}
      {!focus && <BottomNav />}
    </>
  );
}

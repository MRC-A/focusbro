"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Icon } from "./ui";

/** La flamme qui ouvre le mur, avec le nombre de bravos reçus depuis la dernière visite. */
export function WallLink({ unseen, label }: { unseen: number; label?: string }) {
  const router = useRouter();

  // L'app installée se rouvre sur la page restée en mémoire : on recharge pour que la pastille soit à jour.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  return (
    <Link
      href="/classement/mur"
      aria-label={`Mur d'activité${unseen > 0 ? `, ${unseen} nouveau${unseen > 1 ? "x" : ""} bravo${unseen > 1 ? "s" : ""}` : ""}`}
      className={`press relative flex h-11 items-center justify-center gap-2 rounded-full bg-surface ${label ? "px-4 text-[15px] font-semibold" : "w-11"}`}
    >
      <Icon name="flame" size={label ? 18 : 22} className="text-kudos" />
      {label}
      {unseen > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-kudos px-1 text-[12px] font-bold leading-none tabular-nums text-bg ring-2 ring-bg"
        >
          {unseen > 9 ? "9+" : unseen}
        </span>
      )}
    </Link>
  );
}

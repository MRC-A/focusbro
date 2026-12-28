"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./ui";

const TABS: ({ href: string; label: string; icon: IconName } | null)[] = [
  { href: "/", label: "Aujourd'hui", icon: "today" },
  { href: "/historique", label: "Journal", icon: "journal" },
  null,
  { href: "/progres", label: "Progrès", icon: "progress" },
  { href: "/classement", label: "Classement", icon: "ranking" },
];

export function BottomNav() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href) || (href === "/historique" && /^\/seance\/(?!nouvelle)/.test(pathname));

  return (
    <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-20 bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <ul className="mx-auto grid h-[72px] max-w-md grid-cols-5 items-center px-2">
        {TABS.map((tab) =>
          tab ? (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={isActive(tab.href) ? "page" : undefined}
                className={`press flex h-14 flex-col items-center justify-center gap-1 text-[12px] ${isActive(tab.href) ? "font-semibold text-ink" : "text-faint"}`}
              >
                <Icon name={tab.icon} size={23} />
                {tab.label}
              </Link>
            </li>
          ) : (
            <li key="add" className="flex justify-center">
              <Link href="/seance/nouvelle" aria-label="Nouvelle séance" className="press flex h-14 w-14 items-center justify-center rounded-full bg-accent text-on-accent">
                <Icon name="plus" size={28} />
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

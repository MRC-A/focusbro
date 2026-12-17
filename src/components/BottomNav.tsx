"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const icon = (d: React.ReactNode) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

const TABS = [
  { href: "/", label: "Accueil", icon: icon(<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />) },
  { href: "/progres", label: "Progrès", icon: icon(<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />) },
  null,
  {
    href: "/amis",
    label: "Amis",
    icon: icon(
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
      </>,
    ),
  },
  {
    href: "/profil",
    label: "Profil",
    icon: icon(
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>,
    ),
  },
];

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-[#1c1c1f] bg-[#0f0f10]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto flex max-w-md items-start justify-around pt-2">
        {TABS.map((tab) => {
          if (!tab) {
            return (
              <li key="add">
                <Link
                  href="/seance/nouvelle"
                  aria-label="Ajouter une séance"
                  className="-mt-[18px] flex h-14 w-14 items-center justify-center rounded-full bg-accent text-bg"
                >
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </Link>
              </li>
            );
          }
          const active = tab.href === "/" ? pathname === "/" || pathname.startsWith("/seance") || pathname.startsWith("/historique") : pathname.startsWith(tab.href);
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-[52px] w-16 flex-col items-center justify-center gap-1 text-[11px] ${active ? "text-accent" : "text-faint"}`}
              >
                {tab.icon}
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

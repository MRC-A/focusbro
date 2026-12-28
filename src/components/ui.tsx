import Link from "next/link";

const PATHS = {
  back: <path d="M15 18l-6-6 6-6" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.4" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  search: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />,
  today: <path d="M2.5 12h3M18.5 12h3M7.5 6v12M16.5 6v12M7.5 12h9M4.8 9v6M19.2 9v6" />,
  journal: <path d="M5 5h14v15H5zM5 10h14M9 3v4M15 3v4" />,
  progress: <path d="M3 17l5.5-6 4 3.5L20 6M15 6h5v5" />,
  ranking: <path d="M4 20v-7h5v7M9.5 20V5h5v15M15 20v-9h5v9" />,
  flame: <path d="M12 2c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.6.6-2.8 1.5-3.8C10 9 12 8 12 2zM6 14a6 6 0 0 0 12 0" />,
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className ?? ""}`}
    >
      {PATHS[name]}
    </svg>
  );
}

export const buttonClass = {
  primary:
    "press flex h-14 items-center justify-center gap-2 rounded-control bg-accent px-5 text-[17px] font-bold text-on-accent disabled:opacity-60",
  secondary: "press flex h-12 items-center justify-center gap-2 rounded-control bg-raised px-4 text-[15px] font-semibold text-ink disabled:opacity-60",
  quiet: "press flex h-11 items-center justify-center gap-2 rounded-control px-3 text-[15px] font-medium text-muted",
};

export const cardClass = "rounded-card bg-surface p-4";

/** Choix unique sous forme de liens (la page se recharge avec le bon paramètre). */
export function Segmented({
  label,
  items,
  active,
  size = "md",
}: {
  label: string;
  items: { id: string; label: string; href: string }[];
  active: string;
  size?: "sm" | "md";
}) {
  return (
    <nav aria-label={label} className="flex rounded-control bg-surface p-1">
      {items.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          scroll={false}
          aria-current={t.id === active ? "true" : undefined}
          className={`press flex flex-1 items-center justify-center whitespace-nowrap rounded-[10px] px-2 ${size === "sm" ? "h-9 text-[13px]" : "h-10 text-[15px]"} ${
            t.id === active ? "bg-raised font-semibold text-ink" : "text-faint"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function PageTitle({ children, sub, action }: { children: React.ReactNode; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        {sub && <p className="text-[15px] text-faint">{sub}</p>}
        <h1 className="font-display text-[28px] font-extrabold leading-[1.1] tracking-[-0.015em] text-balance">{children}</h1>
      </div>
      {action}
    </header>
  );
}

export function SectionTitle({ id, children, action }: { id?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3">
      <h2 id={id} className="text-[17px] font-bold">
        {children}
      </h2>
      {action}
    </div>
  );
}

/** Pastille de catégorie : rouge muscu, bleu cardio. */
export const catBg = (c: "muscu" | "cardio") => (c === "muscu" ? "bg-accent" : "bg-cardio");

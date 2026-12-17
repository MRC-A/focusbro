import Link from "next/link";

export function Tabs({ items, active }: { items: { href: string; label: string; id: string }[]; active: string }) {
  return (
    <nav aria-label="Filtre" className="flex gap-1.5 rounded-[14px] border border-line bg-surface p-1">
      {items.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={t.id === active ? "page" : undefined}
          className={`flex h-10 flex-1 items-center justify-center rounded-[10px] text-sm font-semibold ${
            t.id === active ? "bg-ink text-bg" : "text-muted"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export const CATEGORY_TABS = (base: string) => [
  { id: "tout", label: "Tout", href: base },
  { id: "muscu", label: "Muscu", href: `${base}?type=muscu` },
  { id: "cardio", label: "Cardio", href: `${base}?type=cardio` },
];

export function parseCategory(v: string | undefined): "tout" | "muscu" | "cardio" {
  return v === "muscu" || v === "cardio" ? v : "tout";
}

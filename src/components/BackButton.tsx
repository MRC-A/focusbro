import Link from "next/link";
import { Icon } from "./ui";

export function BackButton({ href, label = "Retour" }: { href: string; label?: string }) {
  return (
    <Link href={href} aria-label={label} className="press -ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface">
      <Icon name="back" />
    </Link>
  );
}

/** En-tête d'une page de second niveau. */
export function SubHeader({ href, back, title, sub, action }: { href: string; back?: string; title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="flex items-center gap-3">
      <BackButton href={href} label={back} />
      <div className="min-w-0 flex-1">
        <h1 className="font-display line-clamp-2 text-[21px] font-extrabold leading-tight tracking-[-0.01em]">{title}</h1>
        {sub && <p className="truncate text-sm text-faint">{sub}</p>}
      </div>
      {action}
    </header>
  );
}

import { BottomNav } from "@/components/BottomNav";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* iPhone : fond opaque derrière l'heure et la Dynamic Island, le contenu défile dessous. */}
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-20 h-[env(safe-area-inset-top)] bg-bg" />
      <main className="mx-auto max-w-md px-5 pt-[calc(24px+env(safe-area-inset-top))] pb-28">{children}</main>
      <BottomNav />
    </>
  );
}

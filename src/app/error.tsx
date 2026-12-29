"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

/** Pages hors de l'app (connexion, autorisation de Claude). */
export default function RootError({ retry }: { retry: () => void }) {
  return (
    <main className="px-5">
      <ErrorScreen onRetry={retry} />
    </main>
  );
}

"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

/** Dernier filet : remplace la page entière si le cadre lui-même plante. */
export default function GlobalError() {
  return (
    <html lang="fr">
      <body className="min-h-dvh px-5">
        <ErrorScreen onRetry={() => window.location.reload()} />
      </body>
    </html>
  );
}

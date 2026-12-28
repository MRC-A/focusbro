import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FocusBro", template: "%s · FocusBro" },
  description: "Suivi muscu et cardio, et classement de régularité entre potes.",
  appleWebApp: { capable: true, title: "FocusBro", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#131110",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}

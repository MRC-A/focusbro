import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import { ToastProvider } from "@/components/Toast";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "FocusBro",
  description: "Suivi sportif quotidien",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FocusBro",
  },
};

export const viewport: Viewport = {
  themeColor: "#171717",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen bg-neutral-50 antialiased`}
      >
        <ToastProvider>
          <header className="border-b border-neutral-200 bg-white">
            <nav className="mx-auto flex max-w-md items-center gap-4 px-4 py-3">
              <Link href="/" className="text-sm font-semibold text-neutral-900">
                FocusBro
              </Link>
              <Link
                href="/"
                className="text-sm text-neutral-600 hover:text-neutral-900"
              >
                Saisie
              </Link>
              <Link
                href="/dashboard"
                className="text-sm text-neutral-600 hover:text-neutral-900"
              >
                Dashboard
              </Link>
            </nav>
          </header>
          <main className="mx-auto max-w-md px-4 py-6">{children}</main>
          <ServiceWorkerRegister />
        </ToastProvider>
      </body>
    </html>
  );
}

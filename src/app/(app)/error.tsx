"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

export default function AppError({ retry }: { retry: () => void }) {
  return <ErrorScreen onRetry={retry} />;
}

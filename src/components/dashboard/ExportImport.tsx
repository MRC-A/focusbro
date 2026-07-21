"use client";

import { useRef, useState } from "react";
import { useToast } from "@/components/Toast";
import { bulkUpsertEntries, getAllEntries } from "@/lib/entries";
import { parseEntriesJson, serializeEntries } from "@/lib/importExport";

export function ExportImport({ onImported }: { onImported: () => void }) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleExport() {
    const entries = await getAllEntries();
    const blob = new Blob([serializeEntries(entries)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `focusbro-export-${today}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Export téléchargé ✓");
  }

  async function handleImportFile(file: File) {
    setBusy(true);
    try {
      const raw = await file.text();
      const { entries, skipped } = parseEntriesJson(raw);
      await bulkUpsertEntries(entries);
      onImported();
      showToast(
        skipped > 0
          ? `${entries.length} entrée(s) importée(s), ${skipped} ignorée(s)`
          : `${entries.length} entrée(s) importée(s) ✓`,
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Import échoué.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-sm font-medium text-neutral-900">Données</h2>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleExport}
          className="flex-1 rounded-lg border border-neutral-300 bg-white py-2 text-sm font-medium text-neutral-700 hover:border-neutral-400"
        >
          Exporter
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 rounded-lg border border-neutral-300 bg-white py-2 text-sm font-medium text-neutral-700 hover:border-neutral-400 disabled:opacity-50"
        >
          {busy ? "Import..." : "Importer"}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleImportFile(file);
            e.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

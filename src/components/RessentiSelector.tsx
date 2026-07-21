"use client";

const RESSENTIS = ["😞", "😕", "😐", "🙂", "💪"];

export function RessentiSelector({
  value,
  onChange,
}: {
  value?: string;
  onChange: (ressenti: string | undefined) => void;
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-neutral-700">
        Ressenti (optionnel)
      </label>
      <div className="flex gap-2">
        {RESSENTIS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onChange(value === emoji ? undefined : emoji)}
            className={`flex-1 rounded-lg border py-2 text-xl transition-colors ${
              value === emoji
                ? "border-neutral-900 bg-neutral-100"
                : "border-neutral-300 bg-white hover:border-neutral-400"
            }`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

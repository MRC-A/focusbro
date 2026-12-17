export const inputClass =
  "h-12 w-full rounded-xl border border-line bg-bg px-4 text-ink placeholder:text-faint focus:border-accent focus:outline-none";

export function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

export function RpeInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm text-muted">Intensité ressentie (1 à 10)</legend>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(value === n ? null : n)}
            className={`h-11 rounded-lg border text-sm font-semibold ${
              value === n ? "border-accent bg-accent text-bg" : "border-line bg-bg text-muted"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

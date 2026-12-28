import { EFFORTS, effortOf } from "@/lib/effort";

export const inputClass =
  "h-12 w-full rounded-control border border-line bg-bg px-4 text-[17px] text-ink placeholder:text-faint focus:border-ink focus:outline-none";

export function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

export function EffortInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const current = effortOf(value);
  return (
    <fieldset>
      <legend className="mb-2 text-[15px] text-muted">C&apos;était comment ?</legend>
      <div className="grid grid-cols-4 gap-2">
        {EFFORTS.map((e) => (
          <button
            key={e.rpe}
            type="button"
            aria-pressed={current === e}
            onClick={() => onChange(current === e ? null : e.rpe)}
            className={`press h-12 rounded-control text-[15px] font-semibold ${current === e ? "bg-ink text-bg" : "bg-raised text-muted"}`}
          >
            {e.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

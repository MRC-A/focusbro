"use client";

export function DureeInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (totalMinutes: number) => void;
}) {
  const heures = Math.floor(value / 60);
  const minutes = value % 60;

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-neutral-700">
        Durée
      </label>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={0}
          value={heures}
          onChange={(e) =>
            onChange(Number(e.target.value || 0) * 60 + minutes)
          }
          className="w-20 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
        <span className="text-sm text-neutral-500">h</span>
        <input
          type="number"
          min={0}
          max={59}
          value={minutes}
          onChange={(e) =>
            onChange(heures * 60 + Number(e.target.value || 0))
          }
          className="w-20 rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        />
        <span className="text-sm text-neutral-500">min</span>
      </div>
    </div>
  );
}

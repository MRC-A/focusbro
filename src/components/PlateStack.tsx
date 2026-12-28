/** Hauteur d'un disque à l'écran selon son poids : on reconnaît le disque à sa taille, comme en vrai. */
const heightOf = (kg: number) => Math.round(26 + Math.min(1, Math.sqrt(kg / 20)) * 52);
const fmt = (n: number) => String(n).replace(".", ",");

/** Un côté de la barre ou de l'haltère, disques dans l'ordre où on les enfile. */
export function PlateStack({ plates, added = [] }: { plates: number[]; added?: number[] }) {
  const toMark = [...added];
  return (
    <div className="flex h-[68px] items-center" aria-hidden="true">
      <span className="h-[7px] w-6 rounded-l-full bg-line" />
      <span className="h-5 w-[5px] rounded-[2px] bg-faint" />
      {plates.map((p, i) => {
        const k = toMark.indexOf(p);
        if (k >= 0) toMark.splice(k, 1);
        return (
          <span
            key={i}
            className={`font-display ml-[3px] flex w-[27px] items-center justify-center rounded-[6px] text-[13px] font-extrabold ${
              k >= 0 ? "bg-ink text-bg" : "bg-line text-ink"
            }`}
            style={{ height: heightOf(p) }}
          >
            {fmt(p)}
          </span>
        );
      })}
      <span className="ml-[3px] h-[7px] w-5 rounded-r-full bg-line" />
    </div>
  );
}

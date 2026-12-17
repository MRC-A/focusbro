// Affiché instantanément pendant le chargement d'un onglet (et préchargé par les liens).
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-4" aria-busy="true" aria-label="Chargement">
      <div className="h-8 w-40 rounded-lg bg-surface" />
      <div className="h-[128px] rounded-[20px] border border-line bg-surface" />
      <div className="h-[52px] rounded-[14px] bg-surface" />
      <div className="h-14 rounded-2xl border border-line bg-surface" />
      <div className="h-14 rounded-2xl border border-line bg-surface" />
      <div className="h-14 rounded-2xl border border-line bg-surface" />
    </div>
  );
}

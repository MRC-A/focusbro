// Affiché instantanément pendant le chargement d'un onglet (et préchargé par les liens).
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-busy="true" aria-label="Chargement">
      <div className="h-10 w-48 rounded-control bg-surface" />
      <div className="h-[92px] rounded-card bg-surface" />
      <div className="h-[196px] rounded-card bg-surface" />
      <div className="h-14 rounded-control bg-surface" />
    </div>
  );
}

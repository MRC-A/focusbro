const dayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
const shortFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" });
const numFmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

export const formatDay = (d: Date | string) => capitalize(dayFmt.format(new Date(d)));
export const formatShortDay = (d: Date | string) => capitalize(shortFmt.format(new Date(d)));
export const formatNumber = (n: number) => numFmt.format(n);

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

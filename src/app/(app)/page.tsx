import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import { startOfWeek, weekGrid } from "@/lib/workouts/week";
import { formatDay, formatNumber, formatShortDay } from "@/lib/format";

const DAY_LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

export default async function HomePage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const since = new Date(startOfWeek(new Date()).getTime() - 21 * 86_400_000).toISOString();
  const [{ data: profile }, { data: workouts }] = await Promise.all([
    supabase.from("profiles").select("display_name, weekly_goal").eq("id", auth.user.id).single(),
    supabase
      .from("workouts")
      .select("id, category, cardio_type, title, performed_at, duration_min, distance_km")
      .gte("performed_at", since)
      .order("performed_at", { ascending: false })
      .limit(50),
  ]);

  const list = workouts ?? [];
  const goal = profile?.weekly_goal ?? 4;
  const grid = weekGrid(list);
  const weekStart = startOfWeek(new Date()).getTime();
  const thisWeek = list.filter((w) => new Date(w.performed_at).getTime() >= weekStart).length;
  const ratio = Math.min(thisWeek / goal, 1);
  const circumference = 2 * Math.PI * 38;

  return (
    <div className="flex flex-col gap-4">
      <header>
        <p className="text-sm text-faint">{formatDay(new Date())}</p>
        <h1 className="font-display text-[26px] font-bold tracking-tight">
          Salut {profile?.display_name || "toi"}
        </h1>
      </header>

      <section aria-labelledby="week-title" className="flex items-center gap-5 rounded-[20px] border border-line bg-surface p-[18px]">
        <h2 id="week-title" className="sr-only">
          Ta semaine
        </h2>
        <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={`${thisWeek} séances sur ${goal} cette semaine`}>
          <circle cx="46" cy="46" r="38" fill="none" stroke="var(--color-line)" strokeWidth="10" />
          <circle
            cx="46"
            cy="46"
            r="38"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${ratio * circumference} ${circumference}`}
            transform="rotate(-90 46 46)"
          />
          <text x="46" y="44" textAnchor="middle" fill="var(--color-ink)" fontSize="24" fontWeight="700" className="font-display">
            {thisWeek}/{goal}
          </text>
          <text x="46" y="61" textAnchor="middle" fill="var(--color-faint)" fontSize="11">
            séances
          </text>
        </svg>
        <div className="flex flex-1 flex-col gap-2">
          <p className="text-sm text-muted">
            {thisWeek >= goal
              ? "Objectif de la semaine atteint."
              : `Encore ${goal - thisWeek} séance${goal - thisWeek > 1 ? "s" : ""} d'ici dimanche.`}
          </p>
          <ol className="flex gap-[5px]" aria-label="Jours de la semaine">
            {grid.map((cats, i) => (
              <li key={i} className="flex flex-1 flex-col items-center gap-1">
                <span
                  className={`h-1.5 w-full rounded-full ${
                    cats.includes("muscu") ? "bg-accent" : cats.includes("cardio") ? "bg-cardio" : "bg-line"
                  }`}
                />
                <span className="text-[10px] text-faint">{DAY_LETTERS[i]}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="recent-title" className="flex flex-col gap-2">
        <h2 id="recent-title" className="mt-2 text-[15px] font-semibold">
          Dernières séances
        </h2>
        {list.length === 0 ? (
          <p className="rounded-[20px] border border-line bg-surface p-[18px] text-sm text-muted">
            Aucune séance pour l&apos;instant. La saisie arrive dans la prochaine version, et Claude pourra aussi les envoyer
            pour toi.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.slice(0, 10).map((w) => (
              <li key={w.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
                <span
                  aria-hidden="true"
                  className={`h-9 w-1.5 rounded-full ${w.category === "muscu" ? "bg-accent" : "bg-cardio"}`}
                />
                <div className="flex-1">
                  <p className="font-medium">
                    {w.title || (w.category === "muscu" ? "Muscu" : CARDIO_LABELS[w.cardio_type ?? "autre"])}
                  </p>
                  <p className="text-xs text-faint">
                    {formatShortDay(w.performed_at)}
                    {w.duration_min ? ` · ${w.duration_min} min` : ""}
                    {w.distance_km ? ` · ${formatNumber(w.distance_km)} km` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

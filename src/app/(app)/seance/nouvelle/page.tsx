import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PlanRows } from "@/components/PlanCard";
import { buttonClass, Icon, PageTitle, SectionTitle } from "@/components/ui";
import { agoLabel, parisToday } from "@/lib/paris";
import { createClient, getUserId } from "@/lib/supabase/server";
import { setCount } from "@/lib/workouts/compare";
import { upcomingPlans } from "@/lib/workouts/plans";
import { listWorkouts, recentMuscu } from "@/lib/workouts/queries";
import { CARDIO_LABELS, frequentCardio } from "@/lib/workouts/schema";

export const metadata: Metadata = { title: "Nouvelle séance" };

export default async function NewWorkoutPage() {
  const supabase = await createClient();
  const userId = await getUserId(supabase);
  if (!userId) redirect("/login");
  const [plans, muscu, cardio] = await Promise.all([
    upcomingPlans(supabase, { userId, limit: 4 }),
    recentMuscu(supabase, { userId, limit: 40 }),
    listWorkouts(supabase, { userId, category: "cardio", limit: 60 }),
  ]);

  // Une ligne par séance type : la dernière fois que ce titre a été fait.
  const templates = [...new Map([...muscu].reverse().map((w) => [w.title.trim().toLowerCase(), w])).values()]
    .filter((w) => w.exercises.length > 0)
    .sort((a, b) => b.performed_at.localeCompare(a.performed_at))
    .slice(0, 4);

  return (
    <div className="flex flex-col gap-7">
      <PageTitle>Nouvelle séance</PageTitle>

      {plans.length > 0 && (
        <section aria-labelledby="plans-title">
          <SectionTitle id="plans-title">Prévues</SectionTitle>
          <PlanRows plans={plans} today={parisToday()} />
        </section>
      )}

      <section aria-labelledby="muscu-title">
        <SectionTitle id="muscu-title">Muscu</SectionTitle>
        {templates.length > 0 && (
          <ul className="mb-3">
            {templates.map((w) => (
              <li key={w.id} className="border-t border-surface first:border-t-0">
                <Link href={`/seance/nouvelle/muscu?depuis=${w.id}`} className="press flex min-h-16 items-center gap-3.5 py-2.5">
                  <span aria-hidden="true" className="h-9 w-1.5 shrink-0 rounded-full bg-accent" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{w.title || "Muscu"}</span>
                    <span className="block truncate text-sm text-faint">
                      Faite {agoLabel(w.performed_at)} · {setCount(w.exercises)} séries
                    </span>
                  </span>
                  <span className="text-[15px] font-semibold text-muted">Refaire</span>
                  <Icon name="chevron" size={18} className="text-faint" />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Link href="/seance/nouvelle/muscu?vide=1" className={templates.length ? buttonClass.secondary : `${buttonClass.primary} mt-2`}>
          <Icon name="plus" /> Séance vierge
        </Link>
      </section>

      <section aria-labelledby="cardio-title">
        <SectionTitle id="cardio-title">Cardio</SectionTitle>
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {frequentCardio(cardio).map((t) => (
            <li key={t}>
              <Link href={`/seance/nouvelle/cardio?type=${t}`} className="press flex h-14 items-center gap-3 rounded-control bg-surface px-4 font-semibold">
                <span aria-hidden="true" className="h-6 w-1.5 rounded-full bg-cardio" />
                {CARDIO_LABELS[t]}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

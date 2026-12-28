import Link from "next/link";
import { formatNumber } from "@/lib/format";
import { formatSets } from "@/lib/workouts/compare";
import { loadTypeOf } from "@/lib/workouts/loads";
import { planDayLabel, type Plan } from "@/lib/workouts/plans";
import { CARDIO_LABELS } from "@/lib/workouts/schema";
import { PlanMenu } from "./PlanMenu";
import { buttonClass, catBg, Icon } from "./ui";

export const planTitle = (p: Plan) => p.title || (p.category === "muscu" ? "Muscu" : CARDIO_LABELS[p.cardio_type ?? "autre"]);
export const planHref = (p: Plan) => `/seance/nouvelle/${p.category}?plan=${p.id}`;

export function planSummary(p: Plan) {
  if (p.category === "muscu") {
    const sets = p.exercises.reduce((t, e) => t + e.sets.length, 0);
    return `${p.exercises.length} exercice${p.exercises.length > 1 ? "s" : ""}, ${sets} séries`;
  }
  return [CARDIO_LABELS[p.cardio_type ?? "autre"], p.duration_min && `${p.duration_min} min`, p.distance_km && `${formatNumber(p.distance_km)} km`].filter(Boolean).join(", ");
}

/** La séance du jour : ce qu'il y a à faire et un seul gros bouton. */
export function PlanCard({ plan, today }: { plan: Plan; today: string }) {
  const late = plan.planned_for < today;
  return (
    <section aria-label="Séance du jour" className="rounded-card bg-surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-[15px] ${late ? "text-warn" : "text-faint"}`}>{late ? `Prévue ${planDayLabel(plan.planned_for, today)}, pas encore faite` : "Au programme"}</p>
          <h2 className="font-display mt-0.5 text-[21px] font-extrabold leading-tight text-balance">{planTitle(plan)}</h2>
          <p className="mt-0.5 text-[15px] text-muted">{planSummary(plan)}</p>
        </div>
        <PlanMenu id={plan.id} title={planTitle(plan)} canPostpone />
      </div>
      <Link href={planHref(plan)} className={`${buttonClass.primary} mt-3 h-[50px]`}>
        Commencer
      </Link>
      {plan.exercises.length > 0 && (
        <details className="group -mb-2.5">
          <summary className="press flex h-11 cursor-pointer list-none items-center justify-center gap-1.5 text-[15px] text-muted [&::-webkit-details-marker]:hidden">
            Voir le détail <Icon name="chevron" size={16} className="rotate-90 transition-transform group-open:-rotate-90" />
          </summary>
          <ul className="flex flex-col gap-2.5 pt-1 pb-3">
            {plan.exercises.map((e, i) => (
              <li key={i} className="text-[15px] leading-snug">
                <span className="block font-semibold">{e.name}</span>
                <span className="text-faint">{formatSets(e.sets, loadTypeOf(e))}</span>
              </li>
            ))}
          </ul>
          {plan.notes && <p className="mb-3 whitespace-pre-line text-[15px] text-muted">{plan.notes}</p>}
        </details>
      )}
      {plan.exercises.length === 0 && plan.notes && <p className="mt-3 whitespace-pre-line text-[15px] text-muted">{plan.notes}</p>}
    </section>
  );
}

/** Séances prévues plus tard : une ligne chacune. */
export function PlanRows({ plans, today }: { plans: Plan[]; today: string }) {
  return (
    <ul>
      {plans.map((p) => (
        <li key={p.id} className="flex min-h-16 items-center border-t border-surface first:border-t-0">
          <Link href={planHref(p)} className="press flex min-w-0 flex-1 items-center gap-3.5 py-2.5">
            <span aria-hidden="true" className={`h-9 w-1.5 shrink-0 rounded-full ${catBg(p.category)}`} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{planTitle(p)}</span>
              <span className={`block truncate text-sm first-letter:uppercase ${p.planned_for < today ? "text-warn" : "text-faint"}`}>
                {planDayLabel(p.planned_for, today)} · {planSummary(p)}
              </span>
            </span>
          </Link>
          <PlanMenu id={p.id} title={planTitle(p)} canPostpone={p.planned_for <= today} />
        </li>
      ))}
    </ul>
  );
}

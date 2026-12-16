import { Link } from "react-router-dom";
import { CreditCard, ExternalLink } from "lucide-react";
import { isLive } from "@/lib/access";
import { planById } from "@/lib/plans";
import { manageSubscriptionsUrl } from "@/lib/purchases";
import { useAccess } from "./access";

const date = (s: string | null) => (s ? new Date(s).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" }) : "");

/** Profile → Your plan. Hidden while payments are switched off. */
export function YourPlan() {
  const a = useAccess();
  if (!a.paywall) return null;
  const s = a.sub;
  const live = isLive(s);
  const plan = planById(s?.plan);
  return (
    <section className="card grid animate-rise gap-3 p-4" aria-label="Your plan">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-base font-bold"><CreditCard className="h-4 w-4 text-brand-700" /> Your plan</h2>
        <Link to="/plans" className="text-sm font-semibold text-brand-700">{live ? "Change plan" : "See plans"}</Link>
      </div>
      {live && plan ? (
        <p className="text-sm text-ink-2">
          <b className="text-ink">{plan.name}</b>{s!.term_months > 1 ? `, ${s!.term_months}-month` : ", monthly"} ·{" "}
          {s!.status === "trialing" ? `free trial until ${date(s!.current_period_end)}`
            : s!.status === "canceled" ? `cancelled, access until ${date(s!.current_period_end)}`
            : s!.status === "past_due" ? "payment problem: please update your payment method in the store"
            : `renews ${date(s!.current_period_end)}`}
        </p>
      ) : <p className="text-sm text-ink-2">No active plan. Nutrition, workouts and condition guides need a plan; the Market is free.</p>}
      {live && s!.store !== "manual" && (
        <a href={manageSubscriptionsUrl} target="_blank" rel="noopener noreferrer" className="flex w-fit items-center gap-1 text-xs font-semibold text-brand-700">
          <ExternalLink className="h-3.5 w-3.5" /> Manage or cancel in your {s!.store === "play_store" ? "Google Play" : "App Store"} account
        </a>
      )}
    </section>
  );
}

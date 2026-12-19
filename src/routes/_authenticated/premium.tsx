import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { getPlanLimits } from "@/lib/planLimits.functions";
import { useServerFn } from "@tanstack/react-start";
import { Check, Crown, ExternalLink, Loader2, Sparkles, Tag } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/PageHeader";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useProfile } from "@/hooks/useProfile";
import { useUiLang } from "@/lib/uiLang";
import {
  ALREADY_SUBSCRIBED_MESSAGE,
  createStripeCheckoutSession,
} from "@/lib/billing/checkout.functions";
import {
  BLACK_FRIDAY,
  blackFridayActive,
  blackFridayPhase,
  daysUntilBlackFriday,
  checkoutOffer,
  formatBrl,
  offerPriceCents,
  PLAN_PRICE_CENTS,
} from "@/lib/billing/blackFriday";
import { getMyAccess } from "@/lib/billing/entitlements.functions";
import { createStripePortalSession } from "@/lib/billing/portal.functions";
import { buildSubscriptionView } from "@/lib/billing/subscriptionView";
import { resolveIsPremium } from "@/hooks/useMyAccess";

export const Route = createFileRoute("/_authenticated/premium")({
  head: () => ({
    meta: [
      { title: "Premium - Evoluir+ English AI" },
      {
        name: "description",
        content:
          "Evoluir+ English AI Premium: 5x more AI practice every day, Business English and the full Life+ AI.",
      },
      { property: "og:title", content: "Premium - Evoluir+ English AI" },
      {
        property: "og:description",
        content: "5x more AI practice every day, Business English and the full Life+ AI.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Premium,
});

// Only what the app really gives (user report, 2026-10-17: the list promised
// reports, priority lessons and support that do not exist, and "3 per day"
// limits that are not the real ones). Premium: 5x the daily AI limits
// (ai_limits premium_daily_limit), Business English (businessCourse.functions),
// the Premium parts of Life+ AI (life.functions), every meditation, Music Lab
// (/api/music) and the extra lesson videos (loadPremiumVideos).
const premiumPerks = [
  "5x more AI practice every day: conversations, video calls and corrections",
  "Business English from B1: 36 lessons for meetings, emails and interviews",
  "Full Life+ AI: routine, habits, decisions and Life Coach",
  "Every meditation in English",
  "Music Lab: your own English song, one a day",
  "Extra lesson videos, by level",
];

const freePerks = [
  "Every lesson of your level, with video, flashcards and quiz",
  "Vocabulary, Listening and My mistakes",
  "Goals and the calm breathing meditation",
];

// Shown only while the real numbers (ai_limits) are loading or unreadable.
const freeLimitFallback = [
  "AI Teacher, AI Speaking and video calls, with a daily limit",
  "Writing corrections, with a daily limit",
];

const plans = [
  {
    id: "monthly" as const,
    name: "Monthly",
    price: "R$ 79,90",
    period: "/month",
    note: "Cancel any time",
  },
  {
    id: "yearly" as const,
    name: "Yearly",
    price: "R$ 799,90",
    period: "/year",
    note: "2 months free — R$ 66,66/month",
    highlight: true,
  },
];

const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  trial: "Trial",
  canceled: "Canceled",
  expired: "Inactive",
  payment_failed: "Payment pending",
  refunded: "Refunded",
};

function formatAccessDate(value: string, lang: "en" | "pt"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  // Long month names avoid the 9/18 vs 18/9 ambiguity between US and Brazilian formats.
  return date.toLocaleDateString(lang === "pt" ? "pt-BR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function Premium() {
  const { lang } = useUiLang();
  const { data: profile, isLoading } = useProfile();
  const fetchAccess = useServerFn(getMyAccess);
  const { data: access } = useQuery({
    queryKey: ["my-access"],
    queryFn: () => fetchAccess(),
  });
  // Monthly opens selected (user decision, 2026-10-17: a lower first step for
  // new students); the yearly card stays highlighted with its saving.
  const [selected, setSelected] = useState<"monthly" | "yearly">("monthly");
  const [starting, setStarting] = useState(false);
  const [opening, setOpening] = useState(false);
  const fetchPlanLimits = useServerFn(getPlanLimits);
  const { data: planLimitsData } = useQuery({
    queryKey: ["plan-limits"],
    queryFn: () => fetchPlanLimits(),
    staleTime: 10 * 60 * 1000,
  });
  const planLimits = planLimitsData?.limits ?? null;
  const startCheckout = useServerFn(createStripeCheckoutSession);
  const openPortal = useServerFn(createStripePortalSession);

  // Server/database authority: Premium comes from valid entitlements only.
  const view = access ? buildSubscriptionView(access) : null;
  const isPremium = resolveIsPremium(profile, access);
  // 7 days free on the first subscription (trial.ts) and, during Black Friday,
  // 15 days on the monthly plan and 15% off the yearly (blackFriday.ts). The
  // server decides at checkout; this only shows the offer.
  const campaign = blackFridayActive();
  // The 14 days before: the offer is announced, not applied yet.
  const warmup = blackFridayPhase() === "warmup";
  const pastSubscriptions = access ? access.subscriptions : [{}];
  const monthlyOffer = checkoutOffer("monthly", pastSubscriptions);
  const yearlyOffer = checkoutOffer("yearly", pastSubscriptions);
  const selectedOffer = selected === "yearly" ? yearlyOffer : monthlyOffer;
  const trialDays = selectedOffer.trialDays;
  const selectedPrice = formatBrl(offerPriceCents(selected, selectedOffer));
  // "for 3 months, then R$ 79,90/month": the Black Friday price ends.
  const discountTail = (
    <>
      {" "}
      <span>for</span> {BLACK_FRIDAY.discountMonths} <span>months, then</span>{" "}
      {formatBrl(PLAN_PRICE_CENTS.monthly)}
      <span>/month</span>
    </>
  );

  async function goToCheckout() {
    if (starting) return;
    setStarting(true);
    try {
      const { url } = await startCheckout({ data: { interval: selected } });
      window.location.href = url;
    } catch (error) {
      setStarting(false);
      if (error instanceof Error && error.message === ALREADY_SUBSCRIBED_MESSAGE) {
        toast.error("Your Premium is already active", {
          description: "Manage it in My subscription.",
        });
        return;
      }
      toast.error("We could not open the secure checkout", {
        description: "Please try again in a moment.",
      });
    }
  }

  async function goToPortal() {
    if (opening) return;
    setOpening(true);
    try {
      const { url } = await openPortal({ data: undefined });
      if (!url) {
        setOpening(false);
        toast.error("No billing account found yet", {
          description: "Start a subscription to manage it here.",
        });
        return;
      }
      window.location.href = url;
    } catch {
      setOpening(false);
      toast.error("We could not open your subscription management", {
        description: "Please try again in a moment.",
      });
    }
  }

  return (
    <AppShell>
      {isLoading || !profile ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <div
          className="space-y-8"
          data-testid="premium-plan"
          data-plan={isPremium ? "premium" : "free"}
        >
          <PageHeader
            icon={Crown}
            accent="amber"
            eyebrow={isPremium ? <>Your plan</> : <>Plans</>}
            title={<>Premium</>}
          />

          <section className="card-soft p-6">
            <h2 className="font-display text-lg font-semibold">My subscription</h2>
            {!view ? (
              <Skeleton className="mt-4 h-24 w-full" />
            ) : (
              <>
                <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Plan</dt>
                    <dd className="font-medium">{view.plan === "premium" ? "Premium" : "Free"}</dd>
                  </div>
                  {view.interval && (
                    <div>
                      <dt className="text-muted-foreground">Billing period</dt>
                      <dd className="font-medium">
                        {view.interval === "monthly" ? "Monthly" : "Yearly"}
                      </dd>
                    </div>
                  )}
                  {view.status && (
                    <div>
                      <dt className="text-muted-foreground">Status</dt>
                      <dd className="font-medium">{STATUS_LABEL[view.status] ?? "Inactive"}</dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-muted-foreground">Premium access</dt>
                    <dd className="font-medium">
                      {view.plan === "premium"
                        ? view.accessUntil
                          ? `Active until ${formatAccessDate(view.accessUntil, lang)}`
                          : "Active"
                        : "Not active"}
                    </dd>
                  </div>
                </dl>

                {view.canceledButActive && (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Your subscription was canceled and your Premium access stays available until the
                    end of the period you already paid for.
                  </p>
                )}
                {view.status === "payment_failed" && (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Your last payment did not go through. Update your payment details to keep
                    Premium.
                  </p>
                )}

                <div className="mt-6 flex flex-wrap gap-3">
                  {view.canManage ? (
                    <Button variant="outline" disabled={opening} onClick={goToPortal}>
                      {opening ? (
                        <Loader2 className="mr-2 size-4 animate-spin" />
                      ) : (
                        <ExternalLink className="mr-2 size-4" />
                      )}
                      Manage subscription
                    </Button>
                  ) : (
                    view.plan === "free" && (
                      <Button variant="outline" onClick={goToCheckout} disabled={starting}>
                        {starting && <Loader2 className="mr-2 size-4 animate-spin" />}
                        Discover Premium
                      </Button>
                    )
                  )}
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Changes and cancellations are handled by Stripe and applied here automatically.
                </p>
              </>
            )}
          </section>

          {isPremium ? (
            <section className="card-soft bg-primary p-6 text-foreground">
              <span className="inline-flex items-center gap-2 rounded-full bg-foreground/10 px-3 py-1 text-xs font-medium">
                <Sparkles className="size-3.5" /> Premium active
              </span>
              <h2 className="font-display mt-4 text-xl font-semibold">
                You have full access, {profile.name || "student"}.
              </h2>
              <p className="mt-2 text-sm text-foreground/75">Everything included in your plan:</p>
              <ul className="mt-5 grid gap-2 text-sm text-foreground/85 sm:grid-cols-2">
                {premiumPerks.map((p) => (
                  <li key={p} className="flex items-center gap-2">
                    <Check className="size-4 text-success" /> {p}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <>
              {warmup ? (
                <section className="card-soft flex items-start gap-3 border border-amber-400/40 bg-amber-400/[0.07] p-5">
                  <Tag className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-base font-semibold">
                      <span>Black Friday in</span> {daysUntilBlackFriday()}{" "}
                      <span>{daysUntilBlackFriday() === 1 ? "day" : "days"}</span>
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      <span>From</span> {formatAccessDate(BLACK_FRIDAY.startsAt, lang)}:{" "}
                      {BLACK_FRIDAY.monthlyPercentOff}% <span>off the monthly plan for</span>{" "}
                      {BLACK_FRIDAY.discountMonths} <span>months</span> +{" "}
                      {BLACK_FRIDAY.monthlyTrialDays}{" "}
                      <span>days free on your first subscription</span>.
                    </p>
                  </div>
                </section>
              ) : null}
              {campaign ? (
                <section className="card-soft flex items-start gap-3 border border-amber-400/40 bg-amber-400/[0.07] p-5">
                  <Tag className="mt-0.5 size-5 shrink-0 text-amber-300" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-base font-semibold">Black Friday</h2>
                    <ul className="mt-1 space-y-0.5 text-sm text-muted-foreground">
                      <li>
                        {BLACK_FRIDAY.monthlyPercentOff}% <span>off the monthly plan for</span>{" "}
                        {BLACK_FRIDAY.discountMonths} <span>months</span>
                      </li>
                      {monthlyOffer.trialDays === BLACK_FRIDAY.monthlyTrialDays ? (
                        <li>
                          {BLACK_FRIDAY.monthlyTrialDays} <span>days free on the monthly plan</span>
                        </li>
                      ) : null}
                      <li>
                        <span>Until</span> {formatAccessDate(BLACK_FRIDAY.lastDay, lang)}
                      </li>
                    </ul>
                  </div>
                </section>
              ) : null}
              {trialDays ? (
                <section className="card-soft flex items-start gap-3 border border-brand-green/30 bg-brand-green/[0.06] p-5">
                  <Sparkles
                    className="mt-0.5 size-5 shrink-0 text-brand-green"
                    aria-hidden="true"
                  />
                  <div>
                    <h2 className="font-display text-base font-semibold">
                      <span>Try Premium free for</span> {trialDays} <span>days</span>
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Nothing is charged today. Cancel before the trial ends and you pay nothing.
                    </p>
                  </div>
                </section>
              ) : null}
              <section className="grid gap-5 sm:grid-cols-2">
                {plans.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelected(p.id)}
                    className={`card-soft p-6 text-left transition-shadow hover:shadow-[var(--shadow-lift)] ${
                      selected === p.id ? "ring-2 ring-[oklch(0.6_0.14_158)]" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-display font-semibold">{p.name}</h2>
                      {p.highlight && (
                        <span className="rounded-full bg-accent px-2.5 py-1 text-[11px] font-medium text-accent-foreground">
                          Best value
                        </span>
                      )}
                    </div>
                    {p.id === "monthly" && monthlyOffer.couponId ? (
                      <p className="mt-3 text-sm text-muted-foreground line-through">{p.price}</p>
                    ) : null}
                    <p
                      className={
                        p.id === "monthly" && monthlyOffer.couponId
                          ? "text-3xl font-bold"
                          : "mt-3 text-3xl font-bold"
                      }
                    >
                      {p.id === "monthly"
                        ? formatBrl(offerPriceCents("monthly", monthlyOffer))
                        : p.price}
                      <span className="text-base font-medium text-muted-foreground">
                        {p.period}
                      </span>
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {p.id === "monthly" && monthlyOffer.couponId ? (
                        <>
                          Black Friday: {BLACK_FRIDAY.monthlyPercentOff}% <span>off for</span>{" "}
                          {BLACK_FRIDAY.discountMonths} <span>months</span>
                          {monthlyOffer.trialDays === BLACK_FRIDAY.monthlyTrialDays ? (
                            <>
                              {" + "}
                              {BLACK_FRIDAY.monthlyTrialDays} <span>days free</span>
                            </>
                          ) : null}
                        </>
                      ) : (
                        p.note
                      )}
                    </p>
                  </button>
                ))}
              </section>

              <section className="card-soft p-6">
                <h2 className="font-display text-lg font-semibold">What you get with Premium</h2>
                <div className="mt-5 grid gap-6 sm:grid-cols-2">
                  <div>
                    <p className="text-sm font-medium text-muted-foreground">Free</p>
                    <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                      {freePerks.map((f) => (
                        <li key={f} className="flex items-center gap-2">
                          <Check className="size-4 shrink-0" /> {f}
                        </li>
                      ))}
                      {/* The daily limits in numbers, as the server enforces them
                          (test report, 2026-12-11: "with a daily limit" named none). */}
                      {planLimits?.teacher && (
                        <li className="flex items-center gap-2">
                          <Check className="size-4 shrink-0" />
                          <span>
                            <span>AI Teacher: up to</span> {planLimits.teacher.free}{" "}
                            <span>messages a day</span>
                          </span>
                        </li>
                      )}
                      {planLimits?.talking && (
                        <li className="flex items-center gap-2">
                          <Check className="size-4 shrink-0" />
                          <span>
                            <span>AI Speaking and video calls: up to</span>{" "}
                            {planLimits.talking.free} <span>replies from EVO a day</span>
                          </span>
                        </li>
                      )}
                      {planLimits?.writing && (
                        <li className="flex items-center gap-2">
                          <Check className="size-4 shrink-0" />
                          <span>
                            <span>Writing: up to</span> {planLimits.writing.free}{" "}
                            <span>corrections a day</span>
                          </span>
                        </li>
                      )}
                      {!planLimits &&
                        freeLimitFallback.map((f) => (
                          <li key={f} className="flex items-center gap-2">
                            <Check className="size-4 shrink-0" /> {f}
                          </li>
                        ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-sm font-medium">Premium</p>
                    <ul className="mt-3 space-y-2 text-sm">
                      {premiumPerks.map((f) => (
                        <li key={f} className="flex items-center gap-2">
                          <Check className="size-4 text-[oklch(0.6_0.14_158)]" /> {f}
                        </li>
                      ))}
                      {planLimits?.teacher && (
                        <li className="flex items-center gap-2">
                          <Check className="size-4 shrink-0 text-[oklch(0.6_0.14_158)]" />
                          <span>
                            <span>AI Teacher: up to</span> {planLimits.teacher.premium}{" "}
                            <span>messages a day</span>
                          </span>
                        </li>
                      )}
                      {planLimits?.talking && (
                        <li className="flex items-center gap-2">
                          <Check className="size-4 shrink-0 text-[oklch(0.6_0.14_158)]" />
                          <span>
                            <span>AI Speaking and video calls: up to</span>{" "}
                            {planLimits.talking.premium} <span>replies from EVO a day</span>
                          </span>
                        </li>
                      )}
                      {planLimits?.writing && (
                        <li className="flex items-center gap-2">
                          <Check className="size-4 shrink-0 text-[oklch(0.6_0.14_158)]" />
                          <span>
                            <span>Writing: up to</span> {planLimits.writing.premium}{" "}
                            <span>corrections a day</span>
                          </span>
                        </li>
                      )}
                    </ul>
                  </div>
                </div>

                <Button
                  className="mt-7 w-full sm:w-auto"
                  size="lg"
                  disabled={starting}
                  onClick={goToCheckout}
                >
                  {starting && <Loader2 className="mr-2 size-4 animate-spin" />}
                  {starting ? (
                    <span>Opening secure checkout…</span>
                  ) : trialDays ? (
                    <>
                      <span>Start free trial</span> · {trialDays} <span>days</span>
                    </>
                  ) : (
                    // Separate text nodes so the Portuguese screen translates them.
                    <>
                      <span>Go Premium</span> — {selectedPrice}
                      <span>{selected === "yearly" ? "/year" : "/month"}</span>
                    </>
                  )}
                </Button>
                {trialDays ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    <span>After the trial,</span> {selectedPrice}
                    <span>{selected === "yearly" ? "/year" : "/month"}</span>
                    {selectedOffer.couponId ? discountTail : null}
                    {". "}
                    <span>Cancel any time in My subscription before the trial ends.</span>
                  </p>
                ) : selectedOffer.couponId ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {selectedPrice}
                    <span>/month</span>
                    {discountTail}.
                  </p>
                ) : null}
                <p className="mt-3 text-xs text-muted-foreground">
                  Secure payment is processed by Stripe. Your card details never reach Evoluir+.
                </p>
              </section>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}

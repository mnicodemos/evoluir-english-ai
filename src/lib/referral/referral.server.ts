import type Stripe from "stripe";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getLinkedCustomerId, resolveUserId } from "@/lib/billing/stripeSync.server";
import {
  consumeRewards,
  isConvertingInvoice,
  onPaymentReversed,
  rewardFor,
  type ReferralStatus,
} from "./rules";

type InvoiceLike = Stripe.Invoice & {
  subscription?: string | { id: string } | null;
  charge?: string | { id: string } | null;
  parent?: { subscription_details?: { subscription?: string | { id: string } | null } };
};

function idOf(v: string | { id: string } | null | undefined): string | null {
  return typeof v === "string" ? v : (v?.id ?? null);
}

async function referrerPlan(stripe: Stripe, customerId: string) {
  const subs = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 10 });
  const live = subs.data.find((s) => ["active", "trialing", "past_due"].includes(s.status));
  if (!live) return null;
  const interval = live.items.data[0]?.price?.recurring?.interval;
  return {
    subscriptionId: live.id,
    plan: interval === "year" ? ("yearly" as const) : ("monthly" as const),
  };
}

/** On a paid invoice: convert the payer's referral (first payment) and mark the payer's own rewards used. */
export async function handleReferralInvoicePaid(
  stripe: Stripe,
  invoice: InvoiceLike,
): Promise<void> {
  const customerId = idOf(invoice.customer as never);
  if (!customerId) return;
  const userId = await resolveUserId({ customerId });
  if (!userId) return;
  await markRewardsUsed(userId, invoice);

  if (
    !isConvertingInvoice({
      status: invoice.status ?? null,
      amountPaid: invoice.amount_paid ?? 0,
      billingReason: invoice.billing_reason ?? null,
    })
  )
    return;
  const { data: ref } = await supabaseAdmin
    .from("referrals")
    .select("*")
    .eq("referred_id", userId)
    .maybeSingle();
  if (!ref || ref.status !== "signed_up") return; // only the first payment, only once

  const referrerCustomer = await getLinkedCustomerId(ref.referrer_id);
  const plan = referrerCustomer ? await referrerPlan(stripe, referrerCustomer) : null;
  let upcoming: number | null = null;
  if (plan?.plan === "monthly" && referrerCustomer) {
    const preview = await stripe.invoices
      .createPreview({ customer: referrerCustomer, subscription: plan.subscriptionId })
      .catch(() => null);
    upcoming = preview ? preview.total : null;
  }
  const amount = rewardFor(plan?.plan ?? null, upcoming);
  const base = {
    converted_at: new Date().toISOString(),
    source_invoice_id: invoice.id,
    source_charge_id: idOf(invoice.charge),
    updated_at: new Date().toISOString(),
  };

  if (!referrerCustomer || !plan || !amount) {
    // The referrer has no paying plan: the conversion is kept for review, no credit is invented.
    await supabaseAdmin
      .from("referrals")
      .update({ ...base, status: "suspicious", note: "Indicador sem plano ativo" })
      .eq("id", ref.id)
      .eq("status", "signed_up");
    return;
  }
  const txn = await stripe.customers.createBalanceTransaction(
    referrerCustomer,
    {
      amount: -amount,
      currency: "brl",
      description: "Indique e Ganhe",
      metadata: { referral_id: ref.id, invoice_id: invoice.id ?? "" },
    },
    { idempotencyKey: `referral-reward-${ref.id}` },
  );
  const { error } = await supabaseAdmin
    .from("referrals")
    .update({
      ...base,
      status: "reward_available",
      reward_plan: plan.plan,
      reward_amount_cents: amount,
      balance_txn_id: txn.id,
    })
    .eq("id", ref.id)
    .eq("status", "signed_up");
  if (error) throw new Error(`referral update failed: ${error.message}`);
}

async function markRewardsUsed(userId: string, invoice: InvoiceLike) {
  const start = invoice.starting_balance ?? 0;
  const end = invoice.ending_balance ?? start;
  const applied = end - start; // balances are negative credit; growth toward 0 = credit used
  if (start >= 0 || applied <= 0) return;
  const { data } = await supabaseAdmin
    .from("referrals")
    .select("id, reward_amount_cents")
    .eq("referrer_id", userId)
    .eq("status", "reward_available")
    .order("converted_at", { ascending: true });
  const ids = consumeRewards(
    (data ?? []).map((r) => ({ id: r.id, amount: r.reward_amount_cents ?? 0 })),
    applied,
  );
  if (ids.length)
    await supabaseAdmin
      .from("referrals")
      .update({
        status: "reward_used",
        used_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .in("id", ids)
      .eq("status", "reward_available");
}

/** Refund or dispute of the payment that created a reward. */
export async function handleReferralPaymentReversed(
  stripe: Stripe,
  chargeId: string,
  invoiceId: string | null,
  reason: string,
): Promise<void> {
  let q = supabaseAdmin.from("referrals").select("*");
  q = invoiceId
    ? q.or(`source_charge_id.eq.${chargeId},source_invoice_id.eq.${invoiceId}`)
    : q.eq("source_charge_id", chargeId);
  const { data: rows } = await q;
  for (const ref of rows ?? []) {
    const next = onPaymentReversed(ref.status as ReferralStatus);
    if (next === "reverse_balance") {
      const customer = await getLinkedCustomerId(ref.referrer_id);
      if (!customer || !ref.reward_amount_cents) continue;
      const txn = await stripe.customers.createBalanceTransaction(
        customer,
        {
          amount: ref.reward_amount_cents,
          currency: "brl",
          description: "Indique e Ganhe: estorno",
          metadata: { referral_id: ref.id },
        },
        { idempotencyKey: `referral-reversal-${ref.id}` },
      );
      await supabaseAdmin
        .from("referrals")
        .update({
          status: "cancelled",
          reversal_txn_id: txn.id,
          note: reason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", ref.id);
    } else if (next !== ref.status) {
      await supabaseAdmin
        .from("referrals")
        .update({ status: next, note: reason, updated_at: new Date().toISOString() })
        .eq("id", ref.id);
    }
  }
}

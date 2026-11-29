/** Pure rules of "Indique e Ganhe" (referral programme). Tested in rules.test.ts. */

export const REFERRAL_WINDOW_DAYS = 30;
/** An account older than this can no longer be attributed (blocks re-attributing existing students). */
export const REFERRAL_NEW_ACCOUNT_HOURS = 72;
/** Fixed credit for a yearly referrer: R$ 79,90. */
export const YEARLY_REWARD_CENTS = 7990;
export const REFERRAL_STORAGE_KEY = "evoluir-ref";

export type ReferralStatus =
  "signed_up" | "reward_available" | "reward_used" | "cancelled" | "reversal_review" | "suspicious";

export function normalizeCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9]{6,12}$/.test(code) ? code : null;
}

export function makeCode(random: () => number = Math.random): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[Math.floor(random() * alphabet.length)];
  return out;
}

export type AttributionInput = {
  referrerId: string | null;
  referredId: string;
  clickedAt: number | null;
  accountCreatedAt: number;
  now: number;
  alreadyAttributed: boolean;
};

export type AttributionDecision =
  | { ok: true }
  | { ok: false; reason: "unknown_code" | "self" | "expired" | "old_account" | "already" };

export function decideAttribution(i: AttributionInput): AttributionDecision {
  if (!i.referrerId) return { ok: false, reason: "unknown_code" };
  if (i.referrerId === i.referredId) return { ok: false, reason: "self" };
  if (i.alreadyAttributed) return { ok: false, reason: "already" };
  if (
    i.clickedAt == null ||
    i.now - i.clickedAt > REFERRAL_WINDOW_DAYS * 86_400_000 ||
    i.clickedAt > i.now + 60_000
  )
    return { ok: false, reason: "expired" };
  if (i.now - i.accountCreatedAt > REFERRAL_NEW_ACCOUNT_HOURS * 3_600_000)
    return { ok: false, reason: "old_account" };
  return { ok: true };
}

/** A first real payment: paid, more than zero (a trial's R$ 0 invoice never converts). */
export function isConvertingInvoice(inv: {
  status: string | null;
  amountPaid: number;
  billingReason: string | null;
}): boolean {
  return inv.status === "paid" && inv.amountPaid > 0 && inv.billingReason !== "manual";
}

/**
 * Reward for the referrer: monthly = the next monthly invoice actually due
 * (Stripe's upcoming total, which already carries any promotion coupon);
 * yearly = R$ 79,90. Null when nothing can be granted.
 */
export function rewardFor(
  plan: "monthly" | "yearly" | null,
  upcomingMonthlyDueCents: number | null,
): number | null {
  if (plan === "yearly") return YEARLY_REWARD_CENTS;
  if (plan === "monthly")
    return upcomingMonthlyDueCents && upcomingMonthlyDueCents > 0
      ? upcomingMonthlyDueCents
      : null;
  return null;
}

/** What a refund or dispute does to a referral's reward. */
export function onPaymentReversed(status: ReferralStatus): ReferralStatus | "reverse_balance" {
  if (status === "reward_available") return "reverse_balance";
  if (status === "reward_used") return "reversal_review";
  if (status === "signed_up") return "cancelled";
  return status;
}

/** How much of each available reward a referrer's invoice consumed (oldest first). */
export function consumeRewards(
  rewards: { id: string; amount: number }[],
  creditApplied: number,
): string[] {
  const used: string[] = [];
  let left = creditApplied;
  for (const r of rewards) {
    if (left <= 0) break;
    left -= r.amount;
    used.push(r.id);
  }
  return used;
}

export function referralSummary(rows: { status: ReferralStatus }[]) {
  const count = (s: ReferralStatus[]) => rows.filter((r) => s.includes(r.status)).length;
  return {
    total: rows.length,
    signups: count(["signed_up", "reward_available", "reward_used", "reversal_review"]),
    converted: count(["reward_available", "reward_used", "reversal_review"]),
    pending: count(["signed_up"]),
    available: count(["reward_available"]),
    used: count(["reward_used"]),
  };
}

export function referralLink(code: string): string {
  return `https://evoluirmaisenglishai.com/?ref=${code}`;
}

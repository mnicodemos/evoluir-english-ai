import { describe, expect, it } from "vitest";
import {
  consumeRewards,
  decideAttribution,
  isConvertingInvoice,
  normalizeCode,
  onPaymentReversed,
  rewardFor,
} from "./rules";

const now = Date.parse("2026-11-25T12:00:00Z");
const base = {
  referrerId: "a",
  referredId: "b",
  clickedAt: now - 86_400_000,
  accountCreatedAt: now - 3_600_000,
  now,
  alreadyAttributed: false,
};

describe("attribution", () => {
  it(
    "accepts a new account from a link clicked in the last 30 days",
    () => expect(decideAttribution(base)).toEqual({ ok: true }),
  );
  it(
    "blocks self-referral",
    () => expect(decideAttribution({ ...base, referrerId: "b" })).toMatchObject({ reason: "self" }),
  );
  it("keeps the first referral", () =>
    expect(decideAttribution({ ...base, alreadyAttributed: true })).toMatchObject({
      reason: "already",
    }));
  it("expires after 30 days", () =>
    expect(decideAttribution({ ...base, clickedAt: now - 31 * 86_400_000 })).toMatchObject({
      reason: "expired",
    }));
  it("refuses existing accounts", () =>
    expect(decideAttribution({ ...base, accountCreatedAt: now - 10 * 86_400_000 })).toMatchObject({
      reason: "old_account",
    }));
  it("signup without a referral is not attributed", () =>
    expect(decideAttribution({ ...base, referrerId: null })).toMatchObject({
      reason: "unknown_code",
    }));
  it("normalizes codes", () => {
    expect(normalizeCode(" abc23xyz ")).toBe("ABC23XYZ");
    expect(normalizeCode("x';--")).toBeNull();
  });
});

describe("conversion", () => {
  it("trial invoice of R$ 0 does not convert", () =>
    expect(
      isConvertingInvoice({ status: "paid", amountPaid: 0, billingReason: "subscription_create" }),
    ).toBe(false));
  it("first paid invoice converts", () =>
    expect(
      isConvertingInvoice({
        status: "paid",
        amountPaid: 7990,
        billingReason: "subscription_cycle",
      }),
    ).toBe(true));
  it("failed payment does not convert", () =>
    expect(
      isConvertingInvoice({ status: "open", amountPaid: 0, billingReason: "subscription_cycle" }),
    ).toBe(false));
});

describe("rewards", () => {
  it(
    "monthly referrer gets the next monthly invoice due",
    () => expect(rewardFor("monthly", 7990)).toBe(7990),
  );
  it("monthly respects Black Friday price", () => expect(rewardFor("monthly", 5593)).toBe(5593));
  it("yearly referrer gets R$ 79,90", () => expect(rewardFor("yearly", null)).toBe(7990));
  it("no plan, no reward", () => expect(rewardFor(null, 7990)).toBeNull());
  it(
    "refund before use reverses the balance",
    () => expect(onPaymentReversed("reward_available")).toBe("reverse_balance"),
  );
  it(
    "chargeback after use goes to review",
    () => expect(onPaymentReversed("reward_used")).toBe("reversal_review"),
  );
  it("renewal consumes the oldest reward", () =>
    expect(
      consumeRewards(
        [
          { id: "1", amount: 7990 },
          { id: "2", amount: 7990 },
        ],
        7990,
      ),
    ).toEqual(["1"]));
});

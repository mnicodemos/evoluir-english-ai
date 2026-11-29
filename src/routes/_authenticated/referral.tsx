import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Gift } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { CopyButton, WhatsAppButton } from "@/components/ShareActions";
import { getMyReferral } from "@/lib/referral/referral.functions";
import { referralLink, type ReferralStatus } from "@/lib/referral/rules";
import { uiPt } from "@/lib/uiDictionary";
import { useUiLang } from "@/lib/uiLang";

export const Route = createFileRoute("/_authenticated/referral")({
  head: () => ({
    meta: [
      { title: "Indique e Ganhe · Evoluir+" },
      {
        name: "description",
        content: "Convide amigos para o Evoluir+ e ganhe recompensas no seu Premium.",
      },
      { property: "og:title", content: "Indique e Ganhe · Evoluir+" },
      {
        property: "og:description",
        content: "Convide amigos para o Evoluir+ e ganhe recompensas no seu Premium.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReferralPage,
});

const STATUS_LABEL: Record<ReferralStatus, string> = {
  signed_up: "Signed up",
  reward_available: "Reward available",
  reward_used: "Reward used",
  cancelled: "Cancelled",
  reversal_review: "Under review",
  suspicious: "Under review",
};

const brl = (cents: number | null) =>
  cents == null
    ? ""
    : (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function ReferralPage() {
  const { lang } = useUiLang();
  const t = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);
  const load = useServerFn(getMyReferral);
  const { data } = useQuery({ queryKey: ["my-referral"], queryFn: () => load() });
  const link = data?.code ? referralLink(data.code) : "";
  const shareText = `Estou aprendendo inglês com a EVO no Evoluir+. Experimente: ${link}`;
  const s = data?.summary;
  const stats: [string, number | undefined][] = [
    ["Referrals", s?.total],
    ["Sign-ups", s?.signups],
    ["Subscriptions", s?.converted],
    ["Waiting for payment", s?.pending],
    ["Available", s?.available],
    ["Used", s?.used],
  ];

  return (
    <AppShell>
      <PageHeader
        icon={Gift}
        title={t("Refer and earn")}
        description={t(
          "Invite friends to Evoluir+. When a friend subscribes to Premium and the first payment is confirmed, you earn a reward.",
        )}
      />

      <section className="card-soft mt-4 p-5">
        <h2 className="font-display text-lg">{t("Your link")}</h2>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code
            className="min-w-0 flex-1 truncate rounded-lg border border-border bg-background/40 px-3 py-2 text-sm"
            translate="no"
          >
            {link || t("Loading…")}
          </code>
          {link ? (
            <>
              <CopyButton text={link} />
              <WhatsAppButton text={shareText} label="Share on WhatsApp" />
            </>
          ) : null}
        </div>
      </section>

      <section className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, value]) => (
          <div key={label} className="card-soft p-4">
            <p className="text-2xl font-semibold">{value ?? "—"}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t(label)}</p>
          </div>
        ))}
      </section>

      <section className="card-soft mt-4 p-5">
        <h2 className="font-display text-lg">{t("How it works")}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>{t("Monthly plan: one free monthly payment for each friend who subscribes.")}</li>
          <li>{t("Yearly plan: R$ 79,90 credit for each friend who subscribes.")}</li>
          <li>
            {t(
              "The credit is applied automatically to your next charge. Your friend's free trial does not count; only the first payment does.",
            )}
          </li>
          <li>{t("You need an active Premium plan to receive rewards.")}</li>
        </ul>
      </section>

      <section className="card-soft mt-4 p-5">
        <h2 className="font-display text-lg">{t("History")}</h2>
        {data && data.history.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {t("No referrals yet. Share your link to start.")}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {(data?.history ?? []).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate">{r.name}</span>
                <span className="text-muted-foreground">
                  {new Date(r.createdAt).toLocaleDateString("pt-BR")}
                </span>
                <span className="text-right">
                  {t(STATUS_LABEL[r.status])} {r.amountCents ? `· ${brl(r.amountCents)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </AppShell>
  );
}

import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";

import { getReferralReport } from "@/lib/referral/referral.functions";

const brl = (c: number) =>
  (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const LABEL: Record<string, string> = {
  signed_up: "Cadastrou",
  reward_available: "Crédito disponível",
  reward_used: "Crédito usado",
  cancelled: "Cancelada",
  reversal_review: "Revisar estorno",
  suspicious: "Suspeita",
};

/** Admin → Alunos → Indicações (Indique e Ganhe). */
export function AdminReferrals() {
  const load = useServerFn(getReferralReport);
  const { data, isPending, error } = useQuery({
    queryKey: ["admin-referrals"],
    queryFn: () => load(),
  });
  if (isPending) return <p className="py-6 text-sm text-muted-foreground">Carregando…</p>;
  if (error || !data)
    return (
      <p className="py-6 text-sm text-destructive">Não foi possível carregar as indicações.</p>
    );
  const cards: [string, string][] = [
    ["Indicações", String(data.summary.total)],
    ["Conversões", String(data.summary.converted)],
    ["Taxa de conversão", `${Math.round(data.conversionRate * 100)}%`],
    ["Créditos concedidos", brl(data.grantedCents)],
    ["Créditos utilizados", brl(data.usedCents)],
    ["Suspeitas / revisar", String(data.suspicious)],
  ];
  return (
    <div className="mt-4 space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {cards.map(([l, v]) => (
          <div key={l} className="card-soft p-4">
            <p className="text-xl font-semibold">{v}</p>
            <p className="text-xs text-muted-foreground">{l}</p>
          </div>
        ))}
      </div>
      <div className="card-soft overflow-x-auto p-4">
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-1">Data</th>
              <th>Indicador</th>
              <th>Indicado</th>
              <th>Status</th>
              <th>Crédito</th>
              <th>Nota</th>
            </tr>
          </thead>
          <tbody>
            {data.history.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="py-1.5">{new Date(r.createdAt).toLocaleDateString("pt-BR")}</td>
                <td>{r.referrer}</td>
                <td>{r.referred}</td>
                <td>{LABEL[r.status] ?? r.status}</td>
                <td>
                  {r.amountCents
                    ? `${brl(r.amountCents)} · ${r.plan === "yearly" ? "anual" : "mensal"}`
                    : "—"}
                </td>
                <td className="text-muted-foreground">{r.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.history.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">Nenhuma indicação ainda.</p>
        ) : null}
      </div>
    </div>
  );
}

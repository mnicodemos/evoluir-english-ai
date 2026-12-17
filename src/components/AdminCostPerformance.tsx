import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { getAiCostPerformance } from "@/lib/admin.functions";
import { useUiLang } from "@/lib/uiLang";

const ND = "N/D";
const fmtN = (value: number | null) => (value === null ? ND : value.toLocaleString());
const fmtMs = (value: number | null) => (value === null ? ND : `${(value / 1000).toFixed(2)} s`);
const fmtPct = (value: number | null) => (value === null ? ND : `${value.toFixed(1)}%`);
const fmtCost = (value: number | null) =>
  value === null
    ? ND
    : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);

export function AdminCostPerformance() {
  const { lang } = useUiLang();
  const pt = lang === "pt";
  const [days, setDays] = useState(7);
  const [operation, setOperation] = useState("all");
  const [providerModel, setProviderModel] = useState("all");
  const fetchBenchmark = useServerFn(getAiCostPerformance);
  const query = useQuery({
    queryKey: ["admin-cost-performance", days],
    queryFn: () => fetchBenchmark({ data: { days } }),
    retry: false,
    staleTime: Infinity,
  });
  const rows = useMemo(() => query.data?.comparisons ?? [], [query.data?.comparisons]);
  const operationOptions = useMemo(
    () => [...new Map(rows.map((row) => [row.operation, row.label])).entries()],
    [rows],
  );
  const providerModelOptions = useMemo(
    () => [...new Set(rows.map((row) => `${row.provider}\u0000${row.model}`))],
    [rows],
  );
  const filteredRows = rows.filter(
    (row) =>
      (operation === "all" || row.operation === operation) &&
      (providerModel === "all" || `${row.provider}\u0000${row.model}` === providerModel),
  );

  return (
    <section className="pt-2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">
            {pt ? "Custo &amp; desempenho" : "Cost &amp; performance"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {pt
              ? "Referência técnica e econômica · somente leitura"
              : "Technical and cost benchmark · read only"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          {[1, 7, 30].map((value) => (
            <Button
              key={value}
              size="sm"
              variant={days === value ? "default" : "ghost"}
              onClick={() => setDays(value)}
            >
              {value}d
            </Button>
          ))}
          <Button
            size="icon"
            variant="ghost"
            aria-label={pt ? "Atualizar referência" : "Refresh benchmark"}
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={`size-4 ${query.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      <div className="mb-4 grid gap-2 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">
          {pt ? "Operação" : "Operation"}
          <select
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
            value={operation}
            onChange={(event) => setOperation(event.target.value)}
          >
            <option value="all">{pt ? "Todas" : "All"}</option>
            {operationOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          {pt ? "Provedor / modelo" : "Provider / model"}
          <select
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
            value={providerModel}
            onChange={(event) => setProviderModel(event.target.value)}
          >
            <option value="all">{pt ? "Todos" : "All"}</option>
            {providerModelOptions.map((value) => {
              const [provider, model] = value.split("\u0000");
              return (
                <option key={value} value={value}>
                  {provider} · {model}
                </option>
              );
            })}
          </select>
        </label>
      </div>

      {query.isPending ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> {pt ? "Carregando" : "Loading"}
        </div>
      ) : query.isError ? (
        <p className="py-8 text-sm text-muted-foreground">
          {pt
            ? "Não foi possível carregar os dados de referência agora."
            : "Could not load benchmark data right now."}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
            {[
              [pt ? "Chamadas analisadas" : "Calls analyzed", query.data.calls.toLocaleString()],
              [pt ? "Operações" : "Operations", query.data.operations.toLocaleString()],
              [pt ? "Créditos Lovable" : "Lovable credits", ND],
              [
                pt ? "Custo Google" : "Google cost",
                query.data.estimatedCost === null
                  ? ND
                  : `${fmtCost(query.data.estimatedCost)} · ${query.data.costCoverage}/${query.data.calls}`,
              ],
              [pt ? "Latência média" : "Average latency", fmtMs(query.data.avgMs)],
              [pt ? "Taxa de erro" : "Error rate", fmtPct(query.data.errorRate)],
              [
                "Cache HIT (cumulativo)",
                query.data.cacheHitsOutsideTable > 0
                  ? `${query.data.cacheHits.toLocaleString()} · ${query.data.cacheHitsOutsideTable} fora da tabela`
                  : query.data.cacheHits.toLocaleString(),
              ],
              [
                pt ? "Economia do cache (estim.)" : "Cache savings (est.)",
                fmtCost(query.data.cacheSavings),
              ],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md border border-border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-lg font-semibold">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {[
              ["1.000 chamadas", query.data.projectedCost1k],
              ["10.000 chamadas", query.data.projectedCost10k],
              ["100.000 chamadas", query.data.projectedCost100k],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-md border border-border p-3">
                <p className="text-xs text-muted-foreground">
                  Projeção · média das chamadas com custo medido
                </p>
                <p className="font-medium">
                  {label}: {fmtCost(value as number | null)}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-3 text-xs text-muted-foreground">
            {pt
              ? 'Observado: chamadas, tokens, duração, erros e HITs cumulativos do cache. Calculado: totais, médias, mediana e p95 com pelo menos 10 durações. Estimado: custo calculado a partir dos tokens e da tabela oficial de preços (inclui chamadas antigas); "n/m" indica quantas chamadas têm custo medido, e as projeções usam a média dessas. Taxa de erro considera apenas falhas reais; bloqueios por limite e cancelamentos são contabilizados separadamente. First chunk: tempo até a primeira palavra (AI Speaking, linha "reply") ou primeiro som (TTS), após a migração 0045. Economia do cache (estimada): HITs cumulativos × custo médio medido por chamada da operação no período; os HITs do cache compartilhado de voz (TTS) são contados desde 17/12/2026, e acertos no cache do navegador não chegam ao servidor. N/D: first token, streaming, retries, fallback e créditos. O provedor da transcrição histórica não pode ser identificado porque o registro guardou o modelo de fallback.'
              : 'Observed: calls, tokens, duration, errors and cumulative cache HITs. Calculated: totals, averages, median and p95 with at least 10 durations. Estimated: cost calculated from tokens and the official price table (including older calls); "n/m" indicates calls with measured cost, and projections use their average. Error rate includes real failures only; limit blocks and cancellations are counted separately. First chunk: time to the first word (AI Speaking, "reply" row) or first sound (TTS), after migration 0045. Cache savings (estimated): cumulative HITs × the average measured cost per call of the operation in the period; shared voice (TTS) cache HITs are counted since 2026-12-17, and browser-cache hits never reach the server. N/A: first token, streaming, retries, fallback and credits. The provider for historical transcription cannot be identified because the record stored the fallback model.'}
          </p>
          {query.data.truncated && (
            <p className="mt-1 text-xs text-muted-foreground">
              Amostra limitada aos 10.000 registros mais recentes.
            </p>
          )}

          <div className="mt-4 max-h-[48vh] overflow-auto">
            <table className="w-full min-w-[2100px] text-left text-xs">
              <thead className="sticky top-0 bg-background">
                <tr className="border-b border-border font-semibold uppercase text-muted-foreground">
                  {[
                    "Operação",
                    "Provider",
                    "Modelo",
                    "Chamadas",
                    "Input",
                    "Output",
                    "Total",
                    "Duração total",
                    "Média",
                    "Mediana",
                    "P95",
                    "First token",
                    "First chunk",
                    "Erros",
                    "Taxa erro",
                    "Timeouts",
                    "Cancelamentos",
                    "Tipos de erro",
                    "Retries",
                    "Fallback",
                    "Cache HIT",
                    "Cache MISS",
                    "Créditos",
                    "Custo",
                    "1k",
                    "10k",
                    "100k",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className={
                        heading === "Operação"
                          ? "sticky left-0 z-10 bg-background py-2 pr-3"
                          : "py-2 pr-3"
                      }
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr
                    key={`${row.operation}-${row.model}`}
                    className="border-b border-border/60 align-top"
                  >
                    {/* Operation stays visible while the wide table scrolls sideways. */}
                    <td className="sticky left-0 bg-background py-2 pr-3 font-medium">
                      {row.label}
                    </td>
                    <td className="pr-3">{row.provider}</td>
                    <td className="pr-3">{row.model}</td>
                    <td className="pr-3">{row.calls}</td>
                    <td className="pr-3">{fmtN(row.inputTokens)}</td>
                    <td className="pr-3">{fmtN(row.outputTokens)}</td>
                    <td className="pr-3">
                      {fmtN(row.totalTokens)}
                      <div className="text-muted-foreground">
                        {row.tokenCoverage}/{row.calls} medidos
                      </div>
                    </td>
                    <td className="pr-3">{fmtMs(row.totalDurationMs)}</td>
                    <td className="pr-3">{fmtMs(row.avgMs)}</td>
                    <td className="pr-3">{fmtMs(row.medianMs)}</td>
                    <td className="pr-3">{fmtMs(row.p95Ms)}</td>
                    <td className="pr-3">{ND}</td>
                    <td className="pr-3">
                      {fmtMs(row.firstChunkMs)}
                      {row.firstChunkCount > 0 && (
                        <div className="text-muted-foreground">mediana · {row.firstChunkCount}</div>
                      )}
                    </td>
                    <td className="pr-3">
                      {row.errors}
                      {row.blocked > 0 && (
                        <div className="text-muted-foreground">+{row.blocked} bloqueadas</div>
                      )}
                    </td>
                    <td className="pr-3">{fmtPct(row.errorRate)}</td>
                    <td className="pr-3">{row.timeouts}</td>
                    <td className="pr-3">{row.cancellations}</td>
                    <td className="max-w-56 pr-3 text-muted-foreground">
                      {row.errorTypes.join(", ") || "—"}
                    </td>
                    <td className="pr-3">{ND}</td>
                    <td className="pr-3">{ND}</td>
                    <td className="pr-3">
                      {row.cacheHits}
                      <div className="text-muted-foreground">cumulativo</div>
                      {row.cacheSavings !== null && (
                        <div className="text-muted-foreground">
                          economia ~{fmtCost(row.cacheSavings)}
                        </div>
                      )}
                    </td>
                    <td className="pr-3">{ND}</td>
                    <td className="pr-3">{ND}</td>
                    <td className="pr-3">
                      {fmtCost(row.estimatedCost)}
                      {row.estimatedCost !== null && row.costCoverage < row.calls && (
                        <div className="text-muted-foreground">
                          {row.costCoverage}/{row.calls} medidas
                        </div>
                      )}
                    </td>
                    <td className="pr-3">{fmtCost(row.projectedCost1k)}</td>
                    <td className="pr-3">{fmtCost(row.projectedCost10k)}</td>
                    <td className="pr-3">{fmtCost(row.projectedCost100k)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

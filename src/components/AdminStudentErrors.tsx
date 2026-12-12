import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Loader2, RefreshCw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  groupStudentErrors,
  STUDENT_ERROR_AREAS,
  voiceLimitBreakdown,
  voiceLimitByDay,
} from "@/lib/studentErrors";
import { clearOldStudentErrors, getStudentErrors } from "@/lib/studentErrors.functions";

const PERIODS = [
  { value: 1, label: "24 h" },
  { value: 7, label: "7 dias" },
  { value: 14, label: "14 dias" },
] as const;

const when = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

const chip = (active: boolean) =>
  `rounded-full border px-3 py-1 text-xs font-medium transition ${
    active
      ? "border-primary bg-primary/15 text-foreground"
      : "border-border text-muted-foreground hover:text-foreground"
  }`;

/** Admin → Sistema → Erros dos alunos: recent failures and what repeats. */
export function AdminStudentErrors() {
  const queryClient = useQueryClient();
  const load = useServerFn(getStudentErrors);
  const clear = useServerFn(clearOldStudentErrors);
  const [days, setDays] = useState<number>(7);
  const [area, setArea] = useState<string>("all");
  const [level, setLevel] = useState<string>("all");

  const query = useQuery({
    queryKey: ["admin-student-errors"],
    queryFn: () => load(),
    retry: false,
  });
  const clearOld = useMutation({
    mutationFn: () => clear(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-student-errors"] }),
  });

  const all = useMemo(() => query.data?.rows ?? [], [query.data]);
  const levels = useMemo(() => [...new Set(all.map((row) => row.level ?? "—"))].sort(), [all]);
  const rows = useMemo(() => {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    return all.filter(
      (row) =>
        row.createdAt >= since &&
        (area === "all" || row.area === area) &&
        (level === "all" || (row.level ?? "—") === level),
    );
  }, [all, days, area, level]);
  const groups = useMemo(() => groupStudentErrors(rows), [rows]);
  const voiceDays = useMemo(() => voiceLimitByDay(rows), [rows]);
  const voiceGroups = useMemo(() => voiceLimitBreakdown(rows), [rows]);

  return (
    <section className="mt-2 grid gap-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="size-4 text-amber-400" />
            Erros dos alunos
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Falhas de áudio, voz, Professor de IA, Fala com IA, vocabulário e salvamento de
            progresso, com tela, ação e a causa devolvida pelo serviço. Sem senha nem texto digitado
            pelo aluno.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={`mr-2 size-4 ${query.isFetching ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => clearOld.mutate()}
            disabled={clearOld.isPending}
          >
            Apagar mais de 30 dias
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {PERIODS.map((period) => (
          <button
            key={period.value}
            type="button"
            className={chip(days === period.value)}
            onClick={() => setDays(period.value)}
          >
            {period.label}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <button type="button" className={chip(area === "all")} onClick={() => setArea("all")}>
          Todas as áreas
        </button>
        {STUDENT_ERROR_AREAS.map((item) => (
          <button
            key={item}
            type="button"
            className={chip(area === item)}
            onClick={() => setArea(item)}
          >
            {item}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-border" aria-hidden />
        <button type="button" className={chip(level === "all")} onClick={() => setLevel("all")}>
          Todos os níveis
        </button>
        {levels.map((item) => (
          <button
            key={item}
            type="button"
            className={chip(level === item)}
            onClick={() => setLevel(item)}
          >
            {item.toUpperCase()}
          </button>
        ))}
      </div>

      {query.isPending ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Carregando
        </div>
      ) : query.isError ? (
        <p className="py-6 text-sm text-muted-foreground">
          Não foi possível carregar os erros agora.
        </p>
      ) : rows.length === 0 ? (
        <p className="py-6 text-sm text-muted-foreground">Nenhum erro registrado neste filtro.</p>
      ) : (
        <>
          <div className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">
              Voz ocupada (limite por minuto):{" "}
              {voiceDays.reduce((sum, item) => sum + item.count, 0)} avisos mostrados ·{" "}
              {voiceDays.reduce((sum, item) => sum + item.recovered, 0)} resolvidas na nova
              tentativa
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Quando o limite responde, o app espera alguns segundos e pede o áudio de novo sozinho;
              o aviso só aparece se a segunda tentativa também for recusada.
            </p>
            {voiceDays.length > 0 && (
              <p className="mt-1 text-muted-foreground">
                {voiceDays
                  .map(
                    (item) =>
                      `${item.day.slice(8)}/${item.day.slice(5, 7)}: ${item.count} avisos, ${item.recovered} resolvidas`,
                  )
                  .join(" · ")}
              </p>
            )}
            {voiceGroups.length > 0 && (
              <div className="mt-2 max-h-48 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th className="py-1 pr-3 font-medium">Tela</th>
                      <th className="py-1 pr-3 font-medium">Nível</th>
                      <th className="py-1 pr-3 font-medium">Plano</th>
                      <th className="py-1 pr-3 font-medium">Avisos</th>
                      <th className="py-1 font-medium">Resolvidas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voiceGroups.map((item) => (
                      <tr
                        key={`${item.screen}|${item.level}|${item.plan}`}
                        className="border-t border-border"
                      >
                        <td className="py-1 pr-3">{item.screen}</td>
                        <td className="py-1 pr-3">{item.level}</td>
                        <td className="py-1 pr-3">{item.plan}</td>
                        <td className="py-1 pr-3">{item.count}</td>
                        <td className="py-1">{item.recovered}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h4 className="text-sm font-semibold">O que se repete ({groups.length})</h4>
            <div className="mt-2 max-h-[40vh] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b border-border text-xs font-semibold uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Vezes</th>
                    <th className="py-2 pr-3">Alunos</th>
                    <th className="py-2 pr-3">Área</th>
                    <th className="py-2 pr-3">Tela</th>
                    <th className="py-2 pr-3">Nível</th>
                    <th className="py-2 pr-3">Causa</th>
                    <th className="py-2">Última</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.slice(0, 100).map((group) => (
                    <tr
                      key={[group.area, group.screen, group.level, group.cause].join("|")}
                      className="border-b border-border/60 align-top"
                    >
                      <td className="py-2 pr-3 font-semibold">
                        {group.count}
                        {group.repeated && (
                          <span className="ml-2 rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            repete
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3">{group.students}</td>
                      <td className="py-2 pr-3">{group.area}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{group.screen}</td>
                      <td className="py-2 pr-3">{group.level.toUpperCase()}</td>
                      <td className="py-2 pr-3 text-muted-foreground">{group.cause}</td>
                      <td className="whitespace-nowrap py-2 text-muted-foreground">
                        {when.format(new Date(group.lastAt))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold">Erros recentes ({rows.length})</h4>
            <div className="mt-2 max-h-[50vh] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b border-border text-xs font-semibold uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Quando</th>
                    <th className="py-2 pr-3">Conta</th>
                    <th className="py-2 pr-3">Nível</th>
                    <th className="py-2 pr-3">Plano</th>
                    <th className="py-2 pr-3">Área</th>
                    <th className="py-2 pr-3">Tela</th>
                    <th className="py-2 pr-3">Ação</th>
                    <th className="py-2">Causa</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 200).map((row, index) => (
                    <tr
                      key={`${row.createdAt}-${index}`}
                      className="border-b border-border/60 align-top"
                    >
                      <td className="whitespace-nowrap py-2 pr-3 text-muted-foreground">
                        {when.format(new Date(row.createdAt))}
                      </td>
                      <td className="py-2 pr-3">{row.student}</td>
                      <td className="py-2 pr-3">{(row.level ?? "—").toUpperCase()}</td>
                      <td className="py-2 pr-3">{row.plan === "premium" ? "Premium" : "Free"}</td>
                      <td className="py-2 pr-3">{row.area}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{row.screen}</td>
                      <td className="py-2 pr-3">{row.action}</td>
                      <td className="py-2 text-muted-foreground">
                        {row.cause}
                        {row.status ? ` [${row.status}]` : ""}
                        {row.code ? ` (${row.code})` : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

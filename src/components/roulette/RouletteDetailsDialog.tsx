import type { ReactNode } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, Check, Pause } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/usePermissions";
import { getInitials, getAvatarColor } from "./utils";
import { getMethodInfo } from "./methodInfo";
import { buildRoulettePreview, type RouletteDetails, type RouletteConfigInput } from "./useRouletteDetails";
import { BR_TZ, MAX_CONSECUTIVE_LEADS } from "@/lib/roulettePreview";
import { AgentCapacityPanel } from "./AgentCapacityPanel";
import { DistributionTimeline } from "./DistributionTimeline";
import { SmartRulesPanel } from "./SmartRulesPanel";

interface RouletteDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  config: RouletteConfigInput & { name: string; auto_redistribute: boolean };
  funnelName: string | null;
  details: RouletteDetails;
}

function Avatar({ name, dim }: { name: string; dim?: boolean }) {
  return (
    <div
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${getAvatarColor(name)} ${
        dim ? "opacity-40" : ""
      }`}
    >
      {getInitials(name)}
    </div>
  );
}

function dayLabel(dateKey: string): string {
  return format(new Date(`${dateKey}T12:00:00-03:00`), "EEEE, dd/MM/yyyy", { locale: ptBR });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: BR_TZ, hour: "2-digit", minute: "2-digit" });
}

const UNAVAILABLE_LABEL: Record<string, string> = {
  paused: "Pausado",
  out_of_hours: "Fora do horário",
  inactive: "Inativo",
};

/** Tudo que é de uma roleta (quem recebe, regras, histórico) fica dentro dela. */
export function RouletteDetailsDialog({ open, onOpenChange, config, funnelName, details }: RouletteDetailsDialogProps) {
  const permissions = usePermissions();
  const preview = buildRoulettePreview(config, details);
  const method = getMethodInfo(config.distribution_method);
  const nameOf = new Map(details.agents.map((a) => [a.user_id, a.full_name]));
  const agentIds = details.agents.map((a) => a.user_id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{config.name}</DialogTitle>
          <DialogDescription>
            {method.label} · {funnelName ? `Funil ${funnelName}` : "Roleta genérica"}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="how">
          <TabsList className="grid w-full grid-cols-3 sm:grid-cols-5">
            <TabsTrigger value="how">Visão geral</TabsTrigger>
            <TabsTrigger value="agents">Colaboradores</TabsTrigger>
            <TabsTrigger value="rules">Regras</TabsTrigger>
            <TabsTrigger value="yesterday">Ontem</TabsTrigger>
            <TabsTrigger value="history">Histórico</TabsTrigger>
          </TabsList>

          {/* Visão geral: quem recebe o próximo lead */}
          <TabsContent value="how" className="mt-4 space-y-4">
            <p className="text-sm text-muted-foreground">{method.explain}</p>

            <div className="rounded-lg border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">Próximo lead vai para</p>
              {config.distribution_method === "random" ? (
                <p className="mt-1 text-sm font-semibold">Sorteio entre os disponíveis</p>
              ) : preview.next ? (
                <div className="mt-1 flex items-center gap-2">
                  <Avatar name={preview.next.full_name} />
                  <span className="text-sm font-semibold">{preview.next.full_name}</span>
                </div>
              ) : (
                <p className="mt-1 text-sm font-semibold">Ninguém disponível agora</p>
              )}
            </div>

            {preview.ranking.length > 0 && config.distribution_method !== "random" && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">Ordem de recebimento</p>
                {preview.ranking.map((row, index) => (
                  <div key={row.agent.user_id} className="flex items-center gap-3 rounded-lg border px-3 py-2">
                    <span className="w-5 text-center text-xs font-semibold text-muted-foreground">{index + 1}</span>
                    <Avatar name={row.agent.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{row.agent.full_name}</p>
                      {row.blockedByStreak && (
                        <p className="text-[11px] text-amber-600 dark:text-amber-400">
                          Pulando a vez: já recebeu {MAX_CONSECUTIVE_LEADS} leads seguidos
                        </p>
                      )}
                    </div>
                    <div className="text-right text-xs tabular-nums text-muted-foreground">
                      {config.distribution_method === "weighted" && (
                        <>
                          <p>
                            Meta <span className="font-semibold text-foreground">{Math.round(row.targetPct ?? 0)}%</span>
                          </p>
                          <p>
                            Hoje {row.todayCount ?? 0} ({Math.round(row.sharePct ?? 0)}%)
                          </p>
                        </>
                      )}
                      {config.distribution_method === "conversion_priority" && (
                        <>
                          <p>
                            {row.won ?? 0} de {row.assigned ?? 0} convertidos
                          </p>
                          <p>
                            {row.rate == null ? "Pouco histórico (menos de 3)" : `${Math.round(row.rate * 100)}% de conversão`}
                          </p>
                        </>
                      )}
                      {index === 0 && config.distribution_method !== "load_based" && (
                        <p className="font-semibold text-emerald-600 dark:text-emerald-400">Próximo</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {preview.unavailable.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-muted-foreground">Fora da roleta agora</p>
                {preview.unavailable.map((agent) => (
                  <div key={agent.user_id} className="flex items-center gap-3 rounded-lg border px-3 py-2 opacity-70">
                    <Avatar name={agent.full_name} dim />
                    <span className="flex-1 truncate text-sm">{agent.full_name}</span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Pause className="h-3 w-3" /> {UNAVAILABLE_LABEL[agent.status] ?? "Indisponível"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Colaboradores desta roleta */}
          <TabsContent value="agents" className="mt-4 space-y-3">
            <p className="text-xs text-muted-foreground">
              Pausa e capacidade valem para o colaborador em todas as roletas em que ele está.
            </p>
            {agentIds.length === 0 ? (
              <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                Nenhum colaborador elegível nesta roleta.
              </p>
            ) : (
              <AgentCapacityPanel agentIds={agentIds} />
            )}
          </TabsContent>

          {/* Regras desta roleta */}
          <TabsContent value="rules" className="mt-4 space-y-5">
            <div className="space-y-2">
              <ul className="space-y-2 text-sm">
                <Rule>Quem está pausado não recebe leads. Pausa com prazo volta sozinha quando o prazo termina.</Rule>
                <Rule>Quem está fora do horário de trabalho não recebe leads naquele momento.</Rule>
                <Rule>Quem saiu da organização não recebe leads, mesmo se ainda estiver na roleta.</Rule>
                {config.distribution_method === "weighted" && (
                  <>
                    <Rule>No máximo {MAX_CONSECUTIVE_LEADS} leads seguidos para a mesma pessoa, mesmo com percentual maior.</Rule>
                    <Rule>
                      Metas do dia:{" "}
                      {preview.ranking.map((r) => `${r.agent.full_name} ${Math.round(r.targetPct ?? 0)}%`).join(", ") ||
                        "sem colaboradores disponíveis"}
                      .
                    </Rule>
                  </>
                )}
                {config.distribution_method === "conversion_priority" && (
                  <Rule>Só entra no cálculo quem recebeu pelo menos 3 leads nos últimos 30 dias.</Rule>
                )}
                <Rule>Redistribuição automática: {config.auto_redistribute ? "ligada" : "desligada"}.</Rule>
              </ul>
              {config.distribution_method === "load_based" && (
                <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    Hoje a carga atual não é calculada na distribuição: o lead sempre vai para o primeiro colaborador da lista.
                    Use Rodízio ou Porcentagem até isso ser corrigido.
                  </p>
                </div>
              )}
            </div>

            {permissions.canCreateRoulettes && (
              <div className="space-y-2 border-t pt-5">
                <p className="text-xs font-semibold text-muted-foreground">Regras inteligentes desta roleta</p>
                <SmartRulesPanel configId={config.id} />
              </div>
            )}
          </TabsContent>

          {/* Ontem */}
          <TabsContent value="yesterday" className="mt-4 space-y-3">
            <p className="text-xs text-muted-foreground capitalize">{dayLabel(details.yesterdayKey)}</p>

            {details.yesterdayRecords.length === 0 ? (
              <p className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                Nenhum lead foi distribuído por esta roleta ontem.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {summarize(details.yesterdayRecords).map(([userId, count]) => (
                    <span key={userId} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs">
                      <span className="font-medium">{nameOf.get(userId) ?? "Colaborador"}</span>
                      <span className="font-semibold tabular-nums">{count}</span>
                    </span>
                  ))}
                </div>

                <div className="divide-y rounded-lg border">
                  {details.yesterdayRecords.slice(0, 200).map((record) => (
                    <div key={record.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <span className="w-12 shrink-0 text-xs tabular-nums text-muted-foreground">{timeLabel(record.created_at)}</span>
                      <span className="min-w-0 flex-1 truncate">{record.lead_name}</span>
                      <span className="max-w-[40%] truncate text-xs text-muted-foreground">
                        {nameOf.get(record.to_user_id) ?? "Colaborador"}
                      </span>
                      {record.is_redistribution && (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">Redistribuído</span>
                      )}
                    </div>
                  ))}
                </div>
                {details.yesterdayRecords.length > 200 && (
                  <p className="text-center text-xs text-muted-foreground">
                    Mostrando 200 de {details.yesterdayRecords.length} leads.
                  </p>
                )}
              </>
            )}
          </TabsContent>

          {/* Histórico completo desta roleta */}
          <TabsContent value="history" className="mt-4">
            <DistributionTimeline configId={config.id} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function Rule({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span>{children}</span>
    </li>
  );
}

function summarize(records: { to_user_id: string }[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of records) counts.set(r.to_user_id, (counts.get(r.to_user_id) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

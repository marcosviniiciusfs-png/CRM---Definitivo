import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrganization } from "@/contexts/OrganizationContext";
import { useOrganizationReady } from "@/hooks/useOrganizationReady";
import { usePermissions } from "@/hooks/usePermissions";
import { LoadingAnimation } from "@/components/LoadingAnimation";
import { RouletteAnalyticsBar } from "@/components/roulette/RouletteAnalyticsBar";
import { RouletteCard } from "@/components/roulette/RouletteCard";
import { CreateRouletteModal } from "@/components/roulette/CreateRouletteModal";
import { RedistributeFromCollaboratorPanel } from "@/components/roulette/RedistributeFromCollaboratorPanel";
import { RedistributeBatchDialog } from "@/components/RedistributeBatchDialog";
import { RedistributeFirstStageDialog } from "@/components/roulette/RedistributeFirstStageDialog";
import { RedistributeStageDialog, type StageOption } from "@/components/roulette/RedistributeStageDialog";
import { toast } from "sonner";
import {
  Plus,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";

/** IDs das primeiras etapas (menor position, sem won/lost) de cada funil da organização. */
async function loadFirstStageIds(organizationId: string): Promise<string[]> {
  const { data } = await supabase
    .from("funnel_stages")
    .select("id, funnel_id, position, sales_funnels!inner(organization_id)")
    .eq("sales_funnels.organization_id", organizationId)
    .not("stage_type", "in", "(won,lost)")
    .order("position", { ascending: true });
  const firstByFunnel = new Map<string, string>();
  for (const stage of data || []) {
    if (!firstByFunnel.has(stage.funnel_id)) firstByFunnel.set(stage.funnel_id, stage.id);
  }
  return [...firstByFunnel.values()];
}

export default function LeadDistribution() {
  const { isReady, isLoading: orgLoading } = useOrganizationReady();
  const { organizationId } = useOrganization();
  const permissions = usePermissions();
  const queryClient = useQueryClient();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editConfig, setEditConfig] = useState<any>(null);
  const [redistributeOpen, setRedistributeOpen] = useState(false);
  const [redistributeLostOpen, setRedistributeLostOpen] = useState(false);
  const [redistributeFirstOpen, setRedistributeFirstOpen] = useState(false);
  const [redistributeStageOpen, setRedistributeStageOpen] = useState(false);

  // Redistribution progress state
  const [redistProgress, setRedistProgress] = useState({ current: 0, total: 0, isRunning: false });

  // Fetch configs for roulette cards
  const { data: configs, isLoading: configsLoading } = useQuery({
    queryKey: ["lead-distribution-configs", organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data, error } = await supabase
        .from("lead_distribution_configs")
        .select("*")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Fetch funnels map
  const { data: funnelsMap } = useQuery({
    queryKey: ["funnels-map", organizationId],
    queryFn: async () => {
      if (!organizationId) return {} as Record<string, string>;
      const { data } = await supabase
        .from("sales_funnels")
        .select("id, name")
        .eq("organization_id", organizationId);
      const map: Record<string, string> = {};
      (data || []).forEach((f: any) => { map[f.id] = f.name; });
      return map;
    },
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Unassigned count
  const { data: unassignedCount } = useQuery({
    queryKey: ["unassigned-leads-count", organizationId],
    queryFn: async () => {
      if (!organizationId) return 0;
      const { count } = await supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .is("responsavel_user_id", null);
      return count || 0;
    },
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Lost leads count
  const { data: lostLeadsCount } = useQuery({
    queryKey: ["lost-leads-count", organizationId],
    queryFn: async () => {
      if (!organizationId) return 0;
      // Buscar IDs dos estágios do tipo "lost" dos funis da organização
      const { data: funnels } = await supabase
        .from("sales_funnels")
        .select("id")
        .eq("organization_id", organizationId);
      if (!funnels?.length) return 0;

      const funnelIds = funnels.map(f => f.id);
      const { data: lostStages } = await supabase
        .from("funnel_stages")
        .select("id")
        .in("funnel_id", funnelIds)
        .eq("stage_type", "lost");
      if (!lostStages?.length) return 0;

      const stageIds = lostStages.map(s => s.id);
      const { count } = await supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .in("funnel_stage_id", stageIds);
      return count || 0;
    },
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Redistribute mutation - receives configId from dialog
  const redistributeMutation = useMutation({
    mutationFn: async (configId: string | null) => {
      if (!organizationId) return { redistributed: 0, skipped: 0 };

      setRedistProgress({ current: 0, total: 0, isRunning: true });

      let totalRedistributed = 0;
      let totalSkipped = 0;
      let hasMore = true;
      let iteration = 0;
      const MAX_ITERATIONS = 500;
      const DELAY_MS = 800;

      while (hasMore && iteration < MAX_ITERATIONS) {
        iteration++;
        const { data, error } = await supabase.functions.invoke("redistribute-unassigned-leads", {
          body: { organization_id: organizationId, config_id: configId },
        });
        if (error) throw error;

        const count = data?.redistributed_count || 0;
        const total = data?.total || 0;
        const skipped = data?.skipped || 0;
        totalRedistributed += count;
        totalSkipped += skipped;

        setRedistProgress(prev => ({
          ...prev,
          current: totalRedistributed,
          total: Math.max(prev.total, total),
        }));

        hasMore = data?.has_more === true;

        // Guarda anti-loop-vazio: se nao processou nenhum mas diz has_more,
        // significa que faltam roletas/agentes. Saimos para nao loopar.
        if (count === 0 && hasMore) {
          break;
        }

        // Delay entre iteracoes para nao travar e dar folga ao banco
        if (hasMore && iteration < MAX_ITERATIONS) {
          await new Promise(resolve => setTimeout(resolve, DELAY_MS));
        }
      }

      setRedistProgress(prev => ({ ...prev, isRunning: false }));
      return { redistributed: totalRedistributed, skipped: totalSkipped };
    },
    onSuccess: ({ redistributed, skipped }) => {
      queryClient.invalidateQueries({ queryKey: ["unassigned-leads-count"] });
      queryClient.invalidateQueries({ queryKey: ["lead-distribution-configs"] });
      if (redistributed > 0) {
        const msg = skipped > 0
          ? `${redistributed} ${redistributed === 1 ? "lead redistribuído" : "leads redistribuídos"}. ${skipped} ${skipped === 1 ? "lead esperando" : "leads esperando"} uma roleta ou um responsável.`
          : `${redistributed} ${redistributed === 1 ? "lead redistribuído" : "leads redistribuídos"}.`;
        toast.success(msg);
      } else if (skipped > 0) {
        toast.warning(`${skipped} ${skipped === 1 ? "lead esperando" : "leads esperando"} uma roleta ou um responsável.`);
      } else {
        toast.info("Nenhum lead para redistribuir.");
      }
      setRedistributeOpen(false);
      setTimeout(() => setRedistProgress({ current: 0, total: 0, isRunning: false }), 3000);
    },
    onError: () => {
      toast.error("Não foi possível redistribuir os leads. Tente novamente.");
      setRedistProgress({ current: 0, total: 0, isRunning: false });
    },
  });

  // Redistribute lost leads mutation
  const redistributeLostMutation = useMutation({
    mutationFn: async (configId: string | null) => {
      if (!organizationId) return { redistributed: 0, skipped: 0 };

      setRedistProgress({ current: 0, total: 0, isRunning: true });

      let totalRedistributed = 0;
      let totalSkipped = 0;
      let hasMore = true;
      let iteration = 0;
      const MAX_ITERATIONS = 500;
      const DELAY_MS = 800;

      while (hasMore && iteration < MAX_ITERATIONS) {
        iteration++;
        const { data, error } = await supabase.functions.invoke("redistribute-lost-leads", {
          body: { organization_id: organizationId, config_id: configId },
        });
        if (error) throw error;

        const count = data?.redistributed_count || 0;
        const total = data?.total || 0;
        const skipped = data?.skipped || 0;
        totalRedistributed += count;
        totalSkipped += skipped;

        setRedistProgress(prev => ({
          ...prev,
          current: totalRedistributed,
          total: Math.max(prev.total, total),
        }));

        hasMore = data?.has_more === true;

        if (count === 0 && hasMore) {
          break;
        }

        if (hasMore && iteration < MAX_ITERATIONS) {
          await new Promise(resolve => setTimeout(resolve, DELAY_MS));
        }
      }

      setRedistProgress(prev => ({ ...prev, isRunning: false }));
      return { redistributed: totalRedistributed, skipped: totalSkipped };
    },
    onSuccess: ({ redistributed, skipped }) => {
      queryClient.invalidateQueries({ queryKey: ["lost-leads-count"] });
      queryClient.invalidateQueries({ queryKey: ["unassigned-leads-count"] });
      queryClient.invalidateQueries({ queryKey: ["lead-distribution-configs"] });
      if (redistributed > 0) {
        const msg = skipped > 0
          ? `${redistributed} ${redistributed === 1 ? "lead perdido redistribuído" : "leads perdidos redistribuídos"}. ${skipped} ${skipped === 1 ? "lead esperando" : "leads esperando"} uma roleta ou um responsável.`
          : `${redistributed} ${redistributed === 1 ? "lead perdido redistribuído" : "leads perdidos redistribuídos"}.`;
        toast.success(msg);
      } else if (skipped > 0) {
        toast.warning(`${skipped} ${skipped === 1 ? "lead perdido esperando" : "leads perdidos esperando"} uma roleta ou um responsável.`);
      } else {
        toast.info("Nenhum lead perdido para redistribuir.");
      }
      setRedistributeLostOpen(false);
      setTimeout(() => setRedistProgress({ current: 0, total: 0, isRunning: false }), 3000);
    },
    onError: () => {
      toast.error("Não foi possível redistribuir os leads perdidos. Tente novamente.");
      setRedistProgress({ current: 0, total: 0, isRunning: false });
    },
  });

  // Leads na primeira etapa de cada funil (ex.: Novo Lead)
  const { data: firstStageLeadsCount } = useQuery({
    queryKey: ["first-stage-leads-count", organizationId],
    queryFn: async () => {
      if (!organizationId) return 0;
      const ids = await loadFirstStageIds(organizationId);
      if (ids.length === 0) return 0;
      const { count } = await supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId)
        .in("funnel_stage_id", ids);
      return count || 0;
    },
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Etapas de todos os funis com a contagem de leads (para o diálogo de redistribuição por etapa)
  const { data: stageOptions } = useQuery({
    queryKey: ["redistribute-stage-options", organizationId],
    queryFn: async (): Promise<StageOption[]> => {
      if (!organizationId) return [];
      const { data: stages } = await supabase
        .from("funnel_stages")
        .select("id, name, position, funnel_id, sales_funnels!inner(name, organization_id)")
        .eq("sales_funnels.organization_id", organizationId)
        .order("position", { ascending: true });
      const rows = (stages || []) as any[];
      const counts = await Promise.all(rows.map(async (stage) => {
        const { count } = await supabase
          .from("leads")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", organizationId)
          .eq("funnel_stage_id", stage.id);
        return count || 0;
      }));
      return rows.map((stage, index) => ({
        id: stage.id,
        name: stage.name,
        funnelName: stage.sales_funnels?.name ?? "Funil",
        count: counts[index],
      }));
    },
    enabled: !!organizationId && redistributeStageOpen,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });

  // Redistribuir leads da primeira etapa: cada chamada processa um lote; o cursor (after_id) avança por id
  const redistributeFirstStageMutation = useMutation({
    mutationFn: async ({ configId, destinationUserId, stageIds, total }: { configId: string | null; destinationUserId: string | null; stageIds?: string[] | null; total?: number }) => {
      if (!organizationId) return { redistributed: 0, skipped: 0 };

      setRedistProgress({ current: 0, total: total ?? firstStageLeadsCount ?? 0, isRunning: true });

      let totalRedistributed = 0;
      let totalSkipped = 0;
      let hasMore = true;
      let afterId: string | null = null;
      let iteration = 0;
      const MAX_ITERATIONS = 2000;
      const DELAY_MS = 300;

      while (hasMore && iteration < MAX_ITERATIONS) {
        iteration++;
        const { data, error }: { data: any; error: any } = await supabase.functions.invoke("redistribute-first-stage-leads", {
          body: {
            organization_id: organizationId,
            config_id: configId,
            destination_user_id: destinationUserId,
            stage_ids: stageIds && stageIds.length > 0 ? stageIds : undefined,
            after_id: afterId,
          },
        });
        if (error) throw error;
        if (data?.success === false) throw new Error(data.error || "Falha ao redistribuir");

        totalRedistributed += data?.redistributed_count || 0;
        totalSkipped += data?.skipped || 0;
        afterId = data?.next_after_id ?? afterId;
        hasMore = data?.has_more === true && !!afterId;

        setRedistProgress(prev => ({ ...prev, current: totalRedistributed }));

        if (hasMore) {
          await new Promise(resolve => setTimeout(resolve, DELAY_MS));
        }
      }

      setRedistProgress(prev => ({ ...prev, isRunning: false }));
      return { redistributed: totalRedistributed, skipped: totalSkipped };
    },
    onSuccess: ({ redistributed, skipped }) => {
      queryClient.invalidateQueries({ queryKey: ["first-stage-leads-count"] });
      queryClient.invalidateQueries({ queryKey: ["unassigned-leads-count"] });
      queryClient.invalidateQueries({ queryKey: ["lead-distribution-configs"] });
      if (redistributed > 0) {
        const msg = `${redistributed} ${redistributed === 1 ? "lead redistribuído" : "leads redistribuídos"}.`;
        if (skipped > 0) {
          toast.warning(`${msg} ${skipped} ${skipped === 1 ? "lead ficou" : "leads ficaram"} sem roleta ou colaborador disponível.`);
        } else {
          toast.success(msg);
        }
      } else {
        toast.info("Nenhum lead foi redistribuído.");
      }
      setRedistributeFirstOpen(false);
      setTimeout(() => setRedistProgress({ current: 0, total: 0, isRunning: false }), 3000);
    },
    onError: (err: Error) => {
      console.error("Erro ao redistribuir leads da primeira etapa:", err);
      toast.error("Não foi possível redistribuir os leads. Tente novamente.");
      setRedistProgress({ current: 0, total: 0, isRunning: false });
    },
  });

  // Redistribuir leads de um colaborador (loop client-side: cada chamada
  // processa 1 batch, frontend mostra progresso entre chamadas)
  const redistributeFromCollaboratorMutation = useMutation({
    mutationFn: async ({
      userIds,
      configId,
      destinationUserId,
    }: {
      userIds: string[];
      configId: string | null;
      destinationUserId: string | null;
    }) => {
      if (!organizationId) return { redistributed: 0, skipped: 0 };

      setRedistProgress({ current: 0, total: 0, isRunning: true });

      let totalRedistributed = 0;
      let totalSkipped = 0;
      let hasMore = true;
      let iteration = 0;
      const MAX_ITERATIONS = 500;
      const DELAY_MS = 800;

      while (hasMore && iteration < MAX_ITERATIONS) {
        iteration++;
        const { data, error } = await supabase.functions.invoke("redistribute-from-collaborator", {
          body: {
            organization_id: organizationId,
            collaborator_user_ids: userIds,
            config_id: configId,
            destination_user_id: destinationUserId,
          },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);

        const count = data?.redistributed_count || 0;
        const total = data?.total || 0;
        const skipped = data?.skipped || 0;
        const serverErrors = Array.isArray(data?.errors) ? data.errors.filter(Boolean) : [];
        if (count === 0 && serverErrors.length > 0) {
          throw new Error(serverErrors[0]);
        }
        totalRedistributed += count;
        totalSkipped += skipped;

        setRedistProgress(prev => ({
          ...prev,
          current: totalRedistributed,
          total: Math.max(prev.total, total),
        }));

        hasMore = data?.has_more === true;

        // Anti-loop: se servidor diz has_more=true mas processou 0, sai
        if (count === 0 && hasMore) break;

        // Delay entre iteracoes para UI atualizar e nao travar o banco
        if (hasMore && iteration < MAX_ITERATIONS) {
          await new Promise(resolve => setTimeout(resolve, DELAY_MS));
        }
      }

      setRedistProgress(prev => ({ ...prev, isRunning: false }));
      return { redistributed: totalRedistributed, skipped: totalSkipped };
    },
    onSuccess: ({ redistributed, skipped }) => {
      queryClient.invalidateQueries({ queryKey: ["unassigned-leads-count"] });
      queryClient.invalidateQueries({ queryKey: ["lead-distribution-configs"] });
      queryClient.invalidateQueries({ queryKey: ["multi-collaborator-active-leads-count"] });
      if (redistributed > 0) {
        const msg = skipped > 0
          ? `${redistributed} ${redistributed === 1 ? "lead redistribuído" : "leads redistribuídos"}. ${skipped} ${skipped === 1 ? "lead esperando" : "leads esperando"} uma roleta ou um responsável.`
          : `${redistributed} ${redistributed === 1 ? "lead redistribuído" : "leads redistribuídos"}.`;
        toast.success(msg);
      } else if (skipped > 0) {
        toast.warning(`${skipped} ${skipped === 1 ? "lead esperando" : "leads esperando"} uma roleta ou um responsável.`);
      } else {
        toast.info("Nenhum lead foi redistribuído.");
      }
      setTimeout(() => setRedistProgress({ current: 0, total: 0, isRunning: false }), 3000);
    },
    onError: (err: Error) => {
      console.error("Erro ao redistribuir leads do colaborador:", err);
      toast.error("Não foi possível redistribuir os leads. Tente novamente.");
      setRedistProgress({ current: 0, total: 0, isRunning: false });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (configId: string) => {
      const { error } = await supabase.from("lead_distribution_configs").delete().eq("id", configId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-distribution-configs"] });
      toast.success("Roleta excluída.");
    },
    onError: () => toast.error("Não foi possível excluir a roleta. Tente novamente."),
  });

  const activeRouletteCount = (configs ?? []).filter((config) => config.is_active).length;

  if (orgLoading || !isReady) return <LoadingAnimation />;

  return (
    <div className="space-y-4 max-w-6xl mx-auto min-w-0 overflow-hidden px-3 pt-2 pb-2 sm:px-5 sm:pt-4">
      {/* Cabeçalho no mesmo padrão do Funil de vendas */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.01em] text-foreground truncate">Roleta de leads</h1>
          <p className="text-xs sm:text-[13px] text-muted-foreground tabular-nums">
            {activeRouletteCount} de {configs?.length ?? 0} {(configs?.length ?? 0) === 1 ? "roleta ativa" : "roletas ativas"}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9 gap-1.5">
                <RefreshCw className="h-4 w-4" />
                Redistribuir
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled={!unassignedCount} onSelect={() => setRedistributeOpen(true)}>
                Leads sem responsável ({unassignedCount ?? 0})
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!lostLeadsCount} onSelect={() => setRedistributeLostOpen(true)}>
                Leads na etapa Perdido ({lostLeadsCount ?? 0})
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!firstStageLeadsCount} onSelect={() => setRedistributeFirstOpen(true)}>
                Leads da primeira etapa do funil ({firstStageLeadsCount ?? 0})
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setRedistributeStageOpen(true)}>
                Leads de uma etapa…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {permissions.canCreateRoulettes && (
            <Button size="sm" onClick={() => { setEditConfig(null); setCreateModalOpen(true); }} className="h-9 gap-1.5">
              <Plus className="h-4 w-4" />
              Nova roleta
            </Button>
          )}
        </div>
      </div>

      {/* Analytics bar */}
      <RouletteAnalyticsBar />

      {/* Redistribution progress bar */}
      {redistProgress.isRunning && redistProgress.total > 0 && (
        <div className="rounded-xl border bg-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-primary animate-spin" />
              <span className="text-sm font-medium">Redistribuindo leads...</span>
            </div>
            <span className="text-xs text-muted-foreground">
              {redistProgress.current} / {redistProgress.total}
            </span>
          </div>
          <Progress
            value={redistProgress.total > 0 ? (redistProgress.current / redistProgress.total) * 100 : 0}
            className="h-2"
          />
        </div>
      )}

      {/* Completed progress bar (brief flash) */}
      {!redistProgress.isRunning && redistProgress.current > 0 && redistProgress.total > 0 && (
        <div className="rounded-xl border bg-emerald-50 dark:bg-emerald-500/10 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
              {redistProgress.current} {redistProgress.current === 1 ? "lead redistribuído" : "leads redistribuídos"}
            </span>
          </div>
          <Progress value={100} className="h-2" />
        </div>
      )}

      {/* Redistribuir leads de um colaborador */}
      <RedistributeFromCollaboratorPanel
        onConfirm={async (userIds, configId, destinationUserId) => {
          await redistributeFromCollaboratorMutation.mutateAsync({ userIds, configId, destinationUserId });
        }}
        isPending={redistributeFromCollaboratorMutation.isPending}
      />

      {/* Roletas */}
      <div>
          {configsLoading ? (
            <LoadingAnimation text="Carregando roletas" />
          ) : !configs?.length ? (
            <div className="rounded-xl border bg-card py-16 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted mb-4">
                <RefreshCw className="h-6 w-6 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-muted-foreground mb-1">Nenhuma roleta ainda.</p>
              <p className="text-xs text-muted-foreground mb-4">
                Crie uma roleta para começar a distribuir leads automaticamente.
              </p>
              {permissions.canCreateRoulettes && (
                <Button onClick={() => { setEditConfig(null); setCreateModalOpen(true); }} variant="outline" className="gap-2">
                  <Plus className="h-4 w-4" /> Criar roleta
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {configs.map(config => (
                <RouletteCard
                  key={config.id}
                  config={config as any}
                  funnelName={funnelsMap?.[(config as any).funnel_id] || null}
                  onEdit={() => { setEditConfig(config); setCreateModalOpen(true); }}
                  onDelete={() => {
                    if (confirm("Excluir esta roleta? Não dá para desfazer.")) {
                      deleteMutation.mutate(config.id);
                    }
                  }}
                  canDelete={permissions.canDeleteRoulettes}
                />
              ))}
            </div>
          )}
      </div>

      {/* Create/Edit modal */}
      <CreateRouletteModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        editConfig={editConfig}
      />

      {/* Redistribute dialog - now passes configId properly */}
      <RedistributeBatchDialog
        open={redistributeOpen}
        onOpenChange={setRedistributeOpen}
        organizationId={organizationId}
        onConfirm={(configId) => redistributeMutation.mutate(configId)}
        isPending={redistributeMutation.isPending}
        showAutoOption={true}
        title="Redistribuir leads sem responsável"
        description="Escolha qual roleta vai redistribuir os leads."
      />

      {/* Redistribute stages dialog */}
      <RedistributeStageDialog
        open={redistributeStageOpen}
        onOpenChange={setRedistributeStageOpen}
        organizationId={organizationId}
        stages={stageOptions ?? []}
        roulettes={(configs ?? []).filter(c => c.is_active).map(c => ({ id: c.id, name: c.name }))}
        isPending={redistributeFirstStageMutation.isPending}
        onConfirm={({ stageIds, total, configId, destinationUserId }) => {
          redistributeFirstStageMutation.mutate(
            { configId, destinationUserId, stageIds, total },
            { onSuccess: () => setRedistributeStageOpen(false) },
          );
        }}
      />

      {/* Redistribute first stage dialog */}
      <RedistributeFirstStageDialog
        open={redistributeFirstOpen}
        onOpenChange={setRedistributeFirstOpen}
        organizationId={organizationId}
        roulettes={(configs ?? []).filter(c => c.is_active).map(c => ({ id: c.id, name: c.name }))}
        totalLeads={firstStageLeadsCount ?? 0}
        isPending={redistributeFirstStageMutation.isPending}
        onConfirm={(target) => redistributeFirstStageMutation.mutate(target)}
      />

      {/* Redistribute lost leads dialog */}
      <RedistributeBatchDialog
        open={redistributeLostOpen}
        onOpenChange={setRedistributeLostOpen}
        organizationId={organizationId}
        onConfirm={(configId) => redistributeLostMutation.mutate(configId)}
        isPending={redistributeLostMutation.isPending}
        showAutoOption={true}
        title="Redistribuir leads perdidos"
        description="Esses leads saem da etapa Perdido, voltam para o início do funil e são redistribuídos entre os colaboradores."
      />
    </div>
  );
}

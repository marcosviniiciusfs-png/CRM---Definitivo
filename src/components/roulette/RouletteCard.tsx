import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrganization } from "@/contexts/OrganizationContext";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Settings2, Trash2, Pause, MessageSquare, Globe, Phone, Mail, Eye } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { getInitials, getAvatarColor } from "./utils";
import { getMethodInfo } from "./methodInfo";
import { useRouletteDetails, buildRoulettePreview } from "./useRouletteDetails";
import { RouletteDetailsDialog } from "./RouletteDetailsDialog";

interface DistributionConfig {
  id: string;
  name: string;
  description?: string;
  source_type: string;
  distribution_method: string;
  distribution_weights?: unknown;
  is_active: boolean;
  eligible_agents?: string[];
  funnel_id?: string | null;
  filter_rules?: any;
  auto_redistribute: boolean;
  triggers: any;
}

interface RouletteCardProps {
  config: DistributionConfig;
  funnelName: string | null;
  onEdit: () => void;
  onDelete: () => void;
  canDelete: boolean;
}

const MAX_AVATARS = 5;

function getSourceIcon(source: string) {
  switch (source) {
    case "whatsapp": return <MessageSquare className="h-3.5 w-3.5" />;
    case "facebook": return <Globe className="h-3.5 w-3.5" />;
    case "webhook": return <Mail className="h-3.5 w-3.5" />;
    default: return <Phone className="h-3.5 w-3.5" />;
  }
}

function getSourceLabel(source: string): string {
  switch (source) {
    case "all": return "Todos os canais";
    case "whatsapp": return "WhatsApp";
    case "facebook": return "Facebook";
    case "webhook": return "Webhook";
    default: return source;
  }
}

export function RouletteCard({ config, funnelName, onEdit, onDelete, canDelete }: RouletteCardProps) {
  const { organizationId } = useOrganization();
  const queryClient = useQueryClient();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { data: details, isLoading } = useRouletteDetails(config, organizationId);
  const preview = details ? buildRoulettePreview(config, details) : null;
  const method = getMethodInfo(config.distribution_method);
  const agentsCount = details?.agents.length ?? 0;
  const visibleAgents = details?.agents.slice(0, MAX_AVATARS) ?? [];
  const hiddenAgents = Math.max(agentsCount - MAX_AVATARS, 0);
  const lastAt = details?.todayHistory[0]?.created_at ?? details?.recentHistory[0]?.created_at ?? null;

  const toggleMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("lead_distribution_configs")
        .update({ is_active: !config.is_active })
        .eq("id", config.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-distribution-configs"] });
      toast.success(config.is_active ? "Roleta pausada." : "Roleta ativada.");
    },
    onError: () => toast.error("Não foi possível alterar o status da roleta. Tente novamente."),
  });

  return (
    <article
      className={`flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm transition-shadow hover:shadow-md ${
        config.is_active ? "" : "opacity-75"
      }`}
    >
      {/* Cabeçalho: nome e chave de ativação */}
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-foreground">{config.name}</h3>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            {getSourceIcon(config.source_type)}
            <span className="truncate">{getSourceLabel(config.source_type)}</span>
            <span aria-hidden>·</span>
            <span className="truncate">{funnelName ? funnelName : "Genérica"}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className={`text-[11px] font-medium ${config.is_active ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
            {config.is_active ? "Ativa" : "Pausada"}
          </span>
          <Switch
            checked={config.is_active}
            onCheckedChange={() => toggleMutation.mutate()}
            disabled={toggleMutation.isPending}
            aria-label={config.is_active ? "Pausar roleta" : "Ativar roleta"}
          />
        </div>
      </header>

      {/* Método em linguagem simples */}
      <div className="rounded-lg bg-muted/50 px-3 py-2">
        <p className="text-xs font-semibold text-foreground">{method.label}</p>
        <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{method.short}</p>
      </div>

      {/* Colaboradores */}
      <div className="flex items-center gap-1">
        {visibleAgents.map((agent) => (
          <div
            key={agent.user_id}
            title={agent.full_name}
            className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white ${getAvatarColor(agent.full_name)} ${
              agent.status !== "available" ? "opacity-40" : ""
            }`}
          >
            {getInitials(agent.full_name)}
          </div>
        ))}
        {hiddenAgents > 0 && (
          <span className="ml-1 text-xs text-muted-foreground">+{hiddenAgents}</span>
        )}
        {!isLoading && agentsCount === 0 && (
          <span className="text-xs text-muted-foreground">Nenhum colaborador elegível</span>
        )}
        {(preview?.unavailable.length ?? 0) > 0 && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Pause className="h-3 w-3" /> {preview?.unavailable.length} fora
          </span>
        )}
      </div>

      {/* Próximo lead */}
      <div className="flex items-center justify-between rounded-lg border px-3 py-2">
        <span className="text-xs text-muted-foreground">Próximo lead</span>
        <span className="truncate pl-2 text-xs font-semibold">
          {config.distribution_method === "random"
            ? "Sorteio"
            : preview?.next?.full_name ?? (isLoading ? "…" : "—")}
        </span>
      </div>

      {/* Números do dia */}
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className="text-[11px] text-muted-foreground">Hoje</dt>
          <dd className="text-sm font-semibold tabular-nums">{details?.todayHistory.length ?? 0}</dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">Ontem</dt>
          <dd className="text-sm font-semibold tabular-nums">{details?.yesterdayRecords.length ?? 0}</dd>
        </div>
        <div>
          <dt className="text-[11px] text-muted-foreground">Última</dt>
          <dd className="truncate text-[11px] font-medium">
            {lastAt ? formatDistanceToNow(new Date(lastAt), { addSuffix: true, locale: ptBR }) : "—"}
          </dd>
        </div>
      </dl>

      {/* Ações */}
      <footer className="mt-auto flex items-center gap-2 border-t pt-3">
        <Button variant="outline" size="sm" className="h-8 flex-1 gap-1.5" onClick={() => setDetailsOpen(true)}>
          <Eye className="h-3.5 w-3.5" /> Ver distribuição
        </Button>
        <Button variant="ghost" size="sm" className="h-8 gap-1.5" onClick={onEdit}>
          <Settings2 className="h-3.5 w-3.5" /> Configurar
        </Button>
        {canDelete && (
          <Button variant="ghost" size="icon" className="h-8 w-8 hover:text-destructive" onClick={onDelete} aria-label="Excluir roleta">
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </footer>

      {details && (
        <RouletteDetailsDialog
          open={detailsOpen}
          onOpenChange={setDetailsOpen}
          config={config}
          funnelName={funnelName}
          details={details}
        />
      )}
    </article>
  );
}

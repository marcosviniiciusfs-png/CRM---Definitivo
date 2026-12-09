import { useState, useEffect } from "react";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesInsert } from "@/integrations/supabase/types";
import { useOrganization } from "@/contexts/OrganizationContext";
import { useOrganizationMembers } from "@/hooks/useOrganizationMembers";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { AlertTriangle, Check, Info } from "lucide-react";
import { getAvatarColor, getInitials } from "./utils";
import { METHOD_INFO } from "./methodInfo";

interface CreateRouletteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editConfig?: any | null;
}

const METHOD_ORDER = ["round_robin", "weighted", "conversion_priority", "random", "load_based"];

const SOURCE_OPTIONS = [
  { value: "all", label: "Todos os canais", hint: "WhatsApp, Facebook e formulários" },
  { value: "whatsapp", label: "WhatsApp", hint: "Só leads que chegam pelo WhatsApp" },
  { value: "facebook", label: "Facebook Leads", hint: "Só leads de anúncios do Facebook" },
  { value: "webhook", label: "Webhook (formulários)", hint: "Só leads de formulários externos" },
];

type FormState = {
  name: string;
  description: string;
  source_type: string;
  funnel_id: string;
  distribution_method: string;
  eligible_agents: string[];
  distribution_weights: Record<string, number>;
  is_active: boolean;
};

const EMPTY_FORM: FormState = {
  name: "",
  description: "",
  source_type: "all",
  funnel_id: "",
  distribution_method: "round_robin",
  eligible_agents: [],
  distribution_weights: {},
  is_active: true,
};

function distributeEqually(agentIds: string[]): Record<string, number> {
  if (agentIds.length === 0) return {};
  const base = Math.floor(100 / agentIds.length);
  const remainder = 100 - base * agentIds.length;
  return Object.fromEntries(agentIds.map((id, index) => [id, base + (index < remainder ? 1 : 0)]));
}

/** Mantém a porcentagem de quem já estava e divide o restante entre quem entrou agora. */
function keepWeightsForAgents(agentIds: string[], current: Record<string, number>): Record<string, number> {
  const kept = agentIds.filter((id) => (current[id] || 0) > 0);
  if (kept.length === 0) return distributeEqually(agentIds);
  const next: Record<string, number> = {};
  for (const id of agentIds) next[id] = current[id] || 0;
  const missing = agentIds.filter((id) => !(current[id] > 0));
  if (missing.length > 0) {
    const used = kept.reduce((sum, id) => sum + current[id], 0);
    const left = Math.max(0, 100 - used);
    const base = Math.floor(left / missing.length);
    const remainder = left - base * missing.length;
    missing.forEach((id, index) => {
      next[id] = base + (index < remainder ? 1 : 0);
    });
  }
  return next;
}

export function CreateRouletteModal({ open, onOpenChange, editConfig }: CreateRouletteModalProps) {
  const { organizationId } = useOrganization();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  const { data: funnels } = useQuery({
    queryKey: ["create-roulette-funnels", organizationId],
    queryFn: async () => {
      if (!organizationId) return [];
      const { data } = await supabase.from("sales_funnels").select("id, name").eq("organization_id", organizationId).eq("is_active", true).order("name");
      return data || [];
    },
    enabled: !!organizationId,
    staleTime: 5 * 60 * 1000,
  });

  const { data: rawMembers } = useOrganizationMembers(organizationId);
  const members = rawMembers?.filter((m) => m.user_id).map((m) => ({
    user_id: m.user_id!,
    full_name: m.full_name || (m as any).display_name || m.email || "Sem nome",
  })) || [];

  useEffect(() => {
    if (editConfig && open) {
      const agents: string[] = editConfig.eligible_agents || [];
      setForm({
        name: editConfig.name || "",
        description: editConfig.description || "",
        source_type: editConfig.source_type || "all",
        funnel_id: editConfig.funnel_id || "",
        distribution_method: editConfig.distribution_method || "round_robin",
        eligible_agents: agents,
        distribution_weights: Object.keys(editConfig.distribution_weights || {}).length > 0
          ? editConfig.distribution_weights
          : distributeEqually(agents),
        is_active: editConfig.is_active ?? true,
      });
    } else if (!open) {
      setForm(EMPTY_FORM);
    }
  }, [editConfig, open]);

  const selectedMembers = form.eligible_agents
    .map((id) => members.find((m) => m.user_id === id))
    .filter((m): m is { user_id: string; full_name: string } => !!m);
  const totalWeight = form.eligible_agents.reduce((total, id) => total + (Number(form.distribution_weights[id]) || 0), 0);
  const isWeighted = form.distribution_method === "weighted";
  const weightsValid = !isWeighted || (form.eligible_agents.length > 0 && totalWeight === 100 &&
    form.eligible_agents.every((id) => (form.distribution_weights[id] || 0) > 0));
  const canSave = form.name.trim().length > 0 && weightsValid;

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!organizationId) throw new Error("Sem organizacao");
      const payload: TablesInsert<"lead_distribution_configs"> = {
        ...form,
        distribution_weights: isWeighted ? form.distribution_weights : {},
        organization_id: organizationId,
        funnel_id: form.funnel_id || null,
        triggers: ["new_lead"],
        auto_redistribute: false,
        redistribution_timeout_minutes: 60,
        source_identifiers: [] as string[],
        filter_rules: { logic: "AND", conditions: [] } as Json,
      };
      if (editConfig?.id) {
        const { error } = await supabase.from("lead_distribution_configs").update(payload).eq("id", editConfig.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("lead_distribution_configs").insert(payload);
        if (error) throw error;
      }
      for (const agentId of form.eligible_agents) {
        await supabase.from("agent_distribution_settings").upsert({
          user_id: agentId,
          organization_id: organizationId,
          is_active: true,
          is_paused: false,
          max_capacity: 200,
          capacity_enabled: false,
          priority_weight: 1,
        }, { onConflict: "user_id,organization_id", ignoreDuplicates: true });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-distribution-configs"] });
      toast.success(editConfig ? "Roleta atualizada." : "Roleta criada.");
      onOpenChange(false);
    },
    onError: (err: Error) => {
      console.error("Erro ao salvar roleta:", err);
      toast.error("Não foi possível salvar a roleta. Tente novamente.");
    },
  });

  const toggleAgent = (userId: string, checked: boolean) => {
    const nextAgents = checked
      ? [...form.eligible_agents, userId]
      : form.eligible_agents.filter((id) => id !== userId);
    setForm({
      ...form,
      eligible_agents: nextAgents,
      distribution_weights: isWeighted
        ? keepWeightsForAgents(nextAgents, form.distribution_weights)
        : distributeEqually(nextAgents),
    });
  };

  // Resumo em linguagem simples do que essa roleta vai fazer.
  const sourceLabel = SOURCE_OPTIONS.find((s) => s.value === form.source_type)?.label ?? "Todos os canais";
  const funnelLabel = funnels?.find((f) => f.id === form.funnel_id)?.name;
  const methodLabel = METHOD_INFO[form.distribution_method]?.label ?? form.distribution_method;
  const agentsSummary = selectedMembers.length === 0
    ? "todos os colaboradores ativos"
    : isWeighted
      ? selectedMembers.map((m) => `${m.full_name.split(" ")[0]} ${form.distribution_weights[m.user_id] || 0}%`).join(", ")
      : `${selectedMembers.length} ${selectedMembers.length === 1 ? "colaborador" : "colaboradores"}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto p-0">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{editConfig ? "Configurar roleta" : "Nova roleta"}</DialogTitle>
          <DialogDescription>Preencha as três partes. O resumo no fim mostra o que a roleta vai fazer.</DialogDescription>
        </DialogHeader>

        <div className="space-y-6 px-6 py-5">
          {/* 1. Identificação */}
          <section className="space-y-4">
            <SectionTitle number={1} title="Identificação" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="roulette-name">Nome da roleta *</Label>
                <Input
                  id="roulette-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex: WhatsApp B2B"
                />
              </div>
              <div className="space-y-2">
                <Label>Funil</Label>
                <Select value={form.funnel_id || "__none__"} onValueChange={(v) => setForm({ ...form, funnel_id: v === "__none__" ? "" : v })}>
                  <SelectTrigger><SelectValue placeholder="Todos os funis" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">Todos os funis</SelectItem>
                    {funnels?.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Os leads distribuídos por esta roleta entram nesse funil.</p>
              </div>
            </div>
            <div className="space-y-2">
              <Label>De onde vêm os leads</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {SOURCE_OPTIONS.map((option) => (
                  <OptionRow
                    key={option.value}
                    selected={form.source_type === option.value}
                    onClick={() => setForm({ ...form, source_type: option.value })}
                    title={option.label}
                    description={option.hint}
                  />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="roulette-description">Descrição (opcional)</Label>
              <Textarea
                id="roulette-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Para que serve esta roleta"
                rows={2}
              />
            </div>
          </section>

          {/* 2. Como distribuir */}
          <section className="space-y-4">
            <SectionTitle number={2} title="Como distribuir" />
            <div className="grid gap-2 sm:grid-cols-2">
              {METHOD_ORDER.map((value) => {
                const info = METHOD_INFO[value];
                return (
                  <OptionRow
                    key={value}
                    selected={form.distribution_method === value}
                    onClick={() => setForm({
                      ...form,
                      distribution_method: value,
                      distribution_weights: value === "weighted"
                        ? keepWeightsForAgents(form.eligible_agents, form.distribution_weights)
                        : form.distribution_weights,
                    })}
                    title={info.label}
                    description={info.short}
                  />
                );
              })}
            </div>
            {form.distribution_method === "load_based" && (
              <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>Hoje a carga não é calculada: o lead vai sempre para o primeiro colaborador da lista. Prefira Rodízio ou Porcentagem.</p>
              </div>
            )}
            <div className="flex gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <p>{METHOD_INFO[form.distribution_method]?.explain}</p>
            </div>
          </section>

          {/* 3. Quem recebe */}
          <section className="space-y-4">
            <SectionTitle number={3} title="Quem recebe os leads" />
            <p className="text-xs text-muted-foreground">
              Marque quem entra nesta roleta. Se não marcar ninguém, todos os colaboradores ativos entram.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {members.length === 0 && (
                <p className="col-span-full py-4 text-center text-xs text-muted-foreground">Nenhum colaborador encontrado.</p>
              )}
              {members.map((member) => {
                const checked = form.eligible_agents.includes(member.user_id);
                return (
                  <label
                    key={member.user_id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors ${
                      checked ? "border-primary bg-primary/5" : "hover:border-primary/30"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleAgent(member.user_id, e.target.checked)}
                      className="h-4 w-4 rounded"
                    />
                    <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${getAvatarColor(member.full_name)}`}>
                      {getInitials(member.full_name)}
                    </div>
                    <span className="min-w-0 flex-1 truncate text-sm">{member.full_name}</span>
                  </label>
                );
              })}
            </div>

            {isWeighted && selectedMembers.length > 0 && (
              <div className="space-y-3 rounded-xl border p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">Porcentagem de cada um</p>
                    <p className="text-xs text-muted-foreground">Quem tem percentual maior recebe mais leads no dia.</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setForm({ ...form, distribution_weights: distributeEqually(form.eligible_agents) })}>
                    Dividir igualmente
                  </Button>
                </div>
                <div className="space-y-2">
                  {selectedMembers.map((member) => (
                    <div key={member.user_id} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 flex-1 truncate text-sm">{member.full_name}</span>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min={1}
                          max={100}
                          step={1}
                          value={form.distribution_weights[member.user_id] ?? ""}
                          onChange={(event) => {
                            const value = Math.max(0, Math.min(100, Number(event.target.value)));
                            setForm({ ...form, distribution_weights: { ...form.distribution_weights, [member.user_id]: value } });
                          }}
                          className="h-9 w-20 text-right"
                          aria-label={`Porcentagem de ${member.full_name}`}
                        />
                        <span className="text-sm text-muted-foreground">%</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                  totalWeight === 100
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600"
                    : "border-destructive/40 bg-destructive/10 text-destructive"
                }`}>
                  <span className="font-medium">Total</span>
                  <span className="font-bold">{totalWeight}% de 100%</span>
                </div>
                {totalWeight !== 100 && <p className="text-xs text-destructive">A soma precisa dar 100%.</p>}
              </div>
            )}
          </section>

          {/* Resumo */}
          <section className="space-y-2 rounded-xl border bg-muted/30 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resumo</p>
            <p className="text-sm leading-relaxed">
              Leads de <strong>{sourceLabel.toLowerCase()}</strong>
              {funnelLabel ? <> do funil <strong>{funnelLabel}</strong></> : <> de <strong>qualquer funil</strong></>} serão
              distribuídos por <strong>{methodLabel.toLowerCase()}</strong> entre <strong>{agentsSummary}</strong>.
            </p>
          </section>
        </div>

        <div className="sticky bottom-0 flex items-center justify-between gap-3 border-t bg-background px-6 py-3">
          <p className="text-xs text-muted-foreground">
            {!form.name.trim() ? "Dê um nome para a roleta." : !weightsValid && isWeighted ? "Ajuste as porcentagens para somar 100%." : "Pronto para salvar."}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !canSave} className="gap-1.5">
              <Check className="h-4 w-4" />
              {saveMutation.isPending ? "Salvando..." : editConfig ? "Salvar alterações" : "Criar roleta"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SectionTitle({ number, title }: { number: number; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">{number}</span>
      <h3 className="text-sm font-semibold">{title}</h3>
    </div>
  );
}

function OptionRow({ selected, onClick, title, description }: { selected: boolean; onClick: () => void; title: string; description: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
        selected ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "hover:border-primary/30"
      }`}
    >
      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
        selected ? "border-primary bg-primary" : "border-muted-foreground/40"
      }`}>
        {selected && <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-xs leading-snug text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}

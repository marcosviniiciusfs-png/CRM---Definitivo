import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Plus, Trash2, GripVertical, Edit } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { StageAutomationConfig } from "./StageAutomationConfig";
import { useOrganizationSegment } from "@/hooks/useOrganizationSegment";
import { applyConsortiumTemplate, consortiumTemplatePreview } from "@/lib/consortiumFunnelTemplate";
import { useQueryClient } from "@tanstack/react-query";
import { useOrganization } from "@/contexts/OrganizationContext";
import {
  MEETING_EVENTS,
  MEETING_EVENT_INFO,
  findMeetingEventOwner,
  isMeetingEvent,
  type MeetingEvent,
} from "@/lib/stageEvents";

interface Stage {
  id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string | null;
  position: number;
  stage_type: string;
  linked_event: string | null;
  stage_config?: any;
  is_final: boolean;
  default_value: number | null;
  max_days_in_stage: number | null;
  required_fields: string[];
}

interface FunnelStagesConfigProps {
  funnelId: string;
}

const SortableStageItem = ({
  stage,
  onEdit,
  onDelete,
}: {
  stage: Stage;
  onEdit: () => void;
  onDelete: () => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: stage.id,
    disabled: stage.is_final,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <Card ref={setNodeRef} style={style} className="p-4">
      <div className="flex items-center gap-3">
        {!stage.is_final && (
          <div {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing">
            <GripVertical className="h-5 w-5 text-muted-foreground" />
          </div>
        )}
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: stage.color }}
        >
          {stage.icon && <span className="text-lg">{stage.icon}</span>}
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h4 className="font-semibold">{stage.name}</h4>
            {stage.is_final && (
              <Badge variant="secondary" className="text-xs">
                Final
              </Badge>
            )}
            {!stage.is_final && stage.stage_type && stage.stage_type !== "custom" && (
              <Badge variant="outline" className="text-xs">
                {stage.stage_type === "won" && "🎉 Ganho"}
                {stage.stage_type === "lost" && "❌ Perdido"}
                {stage.stage_type === "discarded" && "🗑️ Descartado"}
                {stage.stage_type === "send_message" && "💬 Mensagem"}
                {stage.stage_type === "create_task" && "✅ Tarefa"}
                {stage.stage_type === "assign_agent" && "👤 Atribuir"}
              </Badge>
            )}
            {isMeetingEvent(stage.linked_event) && (
              <Badge variant="outline" className="text-xs">
                {MEETING_EVENT_INFO[stage.linked_event].label}
              </Badge>
            )}
          </div>
          {stage.description && (
            <p className="text-sm text-muted-foreground">{stage.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Edit className="h-4 w-4" />
          </Button>
          {!stage.is_final && (
            <Button variant="ghost" size="sm" onClick={onDelete}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
};

export const FunnelStagesConfig = ({ funnelId }: FunnelStagesConfigProps) => {
  const queryClient = useQueryClient();
  const { isConsorcio } = useOrganizationSegment();
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [stages, setStages] = useState<Stage[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingStage, setEditingStage] = useState<Stage | null>(null);
  const [showAutomation, setShowAutomation] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#3B82F6");
  const [stageType, setStageType] = useState("custom");
  const [linkedEvent, setLinkedEvent] = useState<MeetingEvent | "none">("none");
  const [stageConfig, setStageConfig] = useState<any>({});
  const [defaultValue, setDefaultValue] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [requiredFields, setRequiredFields] = useState("");
  const { organizationId } = useOrganization();
  const [channels, setChannels] = useState<{ id: string; label: string; connected: boolean }[]>([]);

  // Canais da organização para a etapa "Enviar mensagem" escolher o número de envio.
  useEffect(() => {
    if (!organizationId || stageType !== "send_message") return;
    supabase
      .from("whatsapp_instances")
      .select("id, instance_name, channel_name, phone_number, status")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        setChannels((data || []).map((c) => ({
          id: c.id,
          label: [c.channel_name || c.instance_name, c.phone_number].filter(Boolean).join(" · "),
          connected: c.status === "CONNECTED",
        })));
      });
  }, [organizationId, stageType]);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  useEffect(() => {
    loadStages();
  }, [funnelId]);

  const loadStages = async () => {
    try {
      const { data, error } = await supabase
        .from("funnel_stages")
        .select("*")
        .eq("funnel_id", funnelId)
        .order("position");

      if (error) throw error;
      
      const formattedStages = (data || []).map(stage => ({
        ...stage,
        required_fields: Array.isArray(stage.required_fields) 
          ? (stage.required_fields as string[])
          : []
      })) as Stage[];
      
      setStages(formattedStages);
      
      // Após carregar, verificar se precisa criar etapas padrão
      await checkAndCreateDefaultStages(formattedStages);
    } catch (error) {
      console.error("Erro ao carregar etapas:", error);
      toast.error("Não foi possível carregar as etapas. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const checkAndCreateDefaultStages = async (currentStages: Stage[]) => {
    try {
      // Verificar se é funil padrão
      const { data: funnelData } = await supabase
        .from("sales_funnels")
        .select("is_default")
        .eq("id", funnelId)
        .single();

      if (!funnelData?.is_default) return;

      // Verificar se só tem etapas finais (Ganho e Perdido)
      const customStages = currentStages.filter(s => !s.is_final);
      if (customStages.length > 0) return;

      // Criar etapas padrão do Pipeline
      const defaultStages: Array<{
        name: string;
        color: string;
        icon: string;
        position: number;
        description: string;
        linked_event?: MeetingEvent;
      }> = [
        { name: "Novo Lead", color: "#3B82F6", icon: "📋", position: 0, description: "Leads recém-chegados" },
        { name: "Qualificação / Aquecido", color: "#06B6D4", icon: "🔥", position: 1, description: "Leads sendo qualificados" },
        { name: "Agendamento Realizado", color: "#EAB308", icon: "📅", position: 2, description: "Reunião agendada", linked_event: "scheduled" },
        { name: "Reunião Feita", color: "#F97316", icon: "🤝", position: 3, description: "Reunião realizada com o lead", linked_event: "attended" },
        { name: "Proposta / Negociação", color: "#8B5CF6", icon: "📝", position: 4, description: "Proposta enviada, em negociação" },
        { name: "Aprovação / Análise", color: "#6366F1", icon: "🔍", position: 5, description: "Aguardando aprovação do cliente" },
        { name: "Pós-venda / Ativação", color: "#34D399", icon: "✨", position: 6, description: "Cliente em processo de ativação" },
      ];

      const stagesToInsert: TablesInsert<"funnel_stages">[] = defaultStages.map(stage => ({
        funnel_id: funnelId,
        linked_event: stage.linked_event ?? null,
        name: stage.name,
        color: stage.color,
        icon: stage.icon,
        position: stage.position,
        description: stage.description,
        stage_type: "custom",
        is_final: false,
        default_value: null as number | null,
        max_days_in_stage: null as number | null,
        required_fields: [] as string[],
        stage_config: {},
      }));

      const { error } = await supabase
        .from("funnel_stages")
        .insert(stagesToInsert);

      if (error) throw error;

      // Recarregar etapas sem recursão
      const { data: newData } = await supabase
        .from("funnel_stages")
        .select("*")
        .eq("funnel_id", funnelId)
        .order("position");

      if (newData) {
        const formattedStages = newData.map(stage => ({
          ...stage,
          required_fields: Array.isArray(stage.required_fields) 
            ? (stage.required_fields as string[])
            : []
        })) as Stage[];
        setStages(formattedStages);
      }
      
      toast.success("Etapas padrão criadas. Você já pode configurá-las.");
    } catch (error) {
      console.error("Erro ao criar etapas padrão:", error);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (!over || active.id === over.id) return;

    const oldIndex = stages.findIndex((s) => s.id === active.id);
    const newIndex = stages.findIndex((s) => s.id === over.id);

    const reorderedStages = arrayMove(stages, oldIndex, newIndex);
    // The editor always renders final stages at the end. Persist that same
    // canonical order so the Pipeline never receives duplicate/tied positions.
    const newStages = [
      ...reorderedStages.filter((stage) => !stage.is_final),
      ...reorderedStages.filter((stage) => stage.is_final),
    ];
    setStages(newStages);

    // Atualizar posições no banco
    try {
      const updates = newStages
        .map((stage, index) => ({
          id: stage.id,
          position: index,
        }));

      const results = await Promise.all(updates.map((update) =>
        supabase
          .from("funnel_stages")
          .update({ position: update.position })
          .eq("id", update.id)
          .eq("funnel_id", funnelId)
          .select("id")
          .maybeSingle()
      ));

      const failedUpdate = results.find(({ data, error }) => error || !data);
      if (failedUpdate) {
        throw failedUpdate.error || new Error("Uma ou mais etapas nao foram reordenadas");
      }

      await queryClient.invalidateQueries({ queryKey: ["pipeline-funnels"] });
      toast.success("Ordem atualizada.");
    } catch (error) {
      console.error("Erro ao atualizar ordem:", error);
      toast.error("Não foi possível atualizar a ordem das etapas. Tente novamente.");
      loadStages();
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Preencha o nome da etapa.");
      return;
    }

    const customStagesCount = stages.filter((s) => !s.is_final).length;
    if (!editingStage && customStagesCount >= 12) {
      toast.error("Você pode ter no máximo 12 etapas personalizadas.");
      return;
    }

    setSaving(true);
    try {
      const isFinalStage = editingStage?.is_final ?? false;
      const stageData: TablesInsert<"funnel_stages"> = {
        funnel_id: funnelId,
        name: name.trim(),
        description: description || null,
        color,
        icon: null,
        // Preserve the structural semantics of won/lost stages while editing.
        stage_type: isFinalStage ? editingStage!.stage_type : stageType,
        // Etapas finais (ganho/perdido) não representam evento da reunião.
        linked_event: isFinalStage || linkedEvent === "none" ? null : linkedEvent,
        stage_config: stageConfig,
        default_value: defaultValue ? parseFloat(defaultValue) : null,
        max_days_in_stage: maxDays ? parseInt(maxDays) : null,
        required_fields: requiredFields
          ? requiredFields.split(",").map((f) => f.trim())
          : [],
        is_final: isFinalStage,
        position: editingStage?.position ?? customStagesCount,
      };

      if (editingStage) {
        const { data, error } = await supabase
          .from("funnel_stages")
          .update(stageData)
          .eq("id", editingStage.id)
          .eq("funnel_id", funnelId)
          .select("id")
          .maybeSingle();

        if (error) throw error;
        if (!data) throw new Error("Etapa nao atualizada: permissao insuficiente ou registro inexistente");
        toast.success("Etapa atualizada.");
      } else {
        const { data, error } = await supabase
          .from("funnel_stages")
          .insert({
            ...stageData,
            position: customStagesCount,
          })
          .select("id")
          .single();

        if (error) throw error;
        if (!data) throw new Error("Etapa nao criada");
        toast.success("Etapa criada. Adicione outra ou siga para as origens.");
      }

      resetForm();
      await Promise.all([
        loadStages(),
        queryClient.invalidateQueries({ queryKey: ["pipeline-funnels"] }),
      ]);
    } catch (error) {
      console.error("Erro ao salvar etapa:", error);
      const isPermissionError =
        typeof error === "object" && error !== null &&
        (("code" in error && error.code === "42501") ||
          ("message" in error && String(error.message).toLowerCase().includes("permiss")));
      toast.error(isPermissionError
        ? "Você não tem permissão para alterar as etapas deste funil."
        : "Não foi possível salvar a etapa. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (stageId: string) => {
    try {
      const { error } = await supabase
        .from("funnel_stages")
        .delete()
        .eq("id", stageId);

      if (error) throw error;
      toast.success("Etapa excluída.");
      await Promise.all([
        loadStages(),
        queryClient.invalidateQueries({ queryKey: ["pipeline-funnels"] }),
      ]);
    } catch (error) {
      console.error("Erro ao excluir etapa:", error);
      toast.error("Não foi possível excluir a etapa. Tente novamente.");
    }
  };

  const resetForm = () => {
    setName("");
    setDescription("");
    setColor("#3B82F6");
    setStageType("custom");
    setLinkedEvent("none");
    setStageConfig({});
    setDefaultValue("");
    setMaxDays("");
    setRequiredFields("");
    setEditingStage(null);
    setShowForm(false);
  };

  const startEdit = (stage: Stage) => {
    setName(stage.name);
    setDescription(stage.description || "");
    setColor(stage.color);
    setStageType(stage.stage_type || "custom");
    setLinkedEvent(isMeetingEvent(stage.linked_event) ? stage.linked_event : "none");
    setStageConfig(stage.stage_config || {});
    setDefaultValue(stage.default_value?.toString() || "");
    setMaxDays(stage.max_days_in_stage?.toString() || "");
    setRequiredFields(
      Array.isArray(stage.required_fields) ? stage.required_fields.join(", ") : ""
    );
    setEditingStage(stage);
    setShowForm(true);
  };

  const linkedEventOwner =
    linkedEvent === "none" ? null : findMeetingEventOwner(stages, linkedEvent, editingStage?.id);

  const handleApplyConsortiumTemplate = async () => {
    if (applyingTemplate) return;
    setApplyingTemplate(true);
    try {
      await applyConsortiumTemplate(funnelId, stages);
      await queryClient.invalidateQueries({ queryKey: ["pipeline-funnels"] });
      await loadStages();
      toast.success("Etapas do modelo de consórcio criadas.");
    } catch (error) {
      console.error("Erro ao aplicar o modelo de consórcio:", error);
      toast.error(error instanceof Error ? error.message : "Não foi possível criar as etapas. Tente de novo.");
    } finally {
      setApplyingTemplate(false);
    }
  };

  if (loading) {
    return <div className="text-center py-8">Carregando etapas...</div>;
  }

  if (showAutomation) {
    return (
      <StageAutomationConfig
        stageId={showAutomation}
        onBack={() => setShowAutomation(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold">Etapas do funil</h3>
          <p className="text-sm text-muted-foreground">
            Configure o comportamento de cada etapa: enviar mensagens automáticas, criar tarefas, atribuir responsáveis e mais. Arraste para reordenar. O máximo é de 12 etapas personalizadas.
          </p>
        </div>
        {!showForm && stages.filter((s) => !s.is_final).length < 12 && (
          <Button onClick={() => setShowForm(true)} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Nova etapa
          </Button>
        )}
      </div>

      {isConsorcio && !showForm && stages.every((s) => s.is_final || s.stage_type !== "custom") && (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Modelo de consórcio</p>
            <p className="text-[13px] text-muted-foreground">{consortiumTemplatePreview()}</p>
          </div>
          <Button variant="outline" size="sm" className="shrink-0" onClick={handleApplyConsortiumTemplate} disabled={applyingTemplate}>
            {applyingTemplate ? "Criando etapas..." : "Usar este modelo"}
          </Button>
        </Card>
      )}

      {showForm && (
        <Card className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Nome da etapa *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Qualificação"
              />
            </div>

            <div className="space-y-2">
              <Label>Cor</Label>
              <div className="flex gap-2">
                <Input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-20"
                />
                <Input value={color} onChange={(e) => setColor(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Descrição</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva esta etapa"
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label>Comportamento da etapa</Label>
            <Select value={stageType} onValueChange={setStageType}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o comportamento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">
                  <div className="flex flex-col items-start py-1">
                    <div className="flex items-center gap-2">
                      <span>📋</span> Normal (processo)
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Etapa comum do processo de vendas, sem ação automática.
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="won">
                  <div className="flex flex-col items-start py-1">
                    <div className="flex items-center gap-2">
                      <span>🎉</span> Ganho/convertido
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Marca o lead como venda realizada e registra na produção mensal.
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="lost">
                  <div className="flex flex-col items-start py-1">
                    <div className="flex items-center gap-2">
                      <span>❌</span> Perdido
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Marca o lead como oportunidade perdida (o lead recusou ou desistiu).
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="discarded">
                  <div className="flex flex-col items-start py-1">
                    <div className="flex items-center gap-2">
                      <span>🗑️</span> Descartado/arquivado
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Remove leads inválidos (spam, número errado, teste).
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="send_message">
                  <div className="flex flex-col items-start py-1">
                    <div className="flex items-center gap-2">
                      <span>💬</span> Enviar mensagem automática
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Envia uma mensagem de WhatsApp quando o lead entra nesta etapa.
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="create_task">
                  <div className="flex flex-col items-start py-1">
                    <div className="flex items-center gap-2">
                      <span>✅</span> Criar tarefa de follow-up
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Cria uma tarefa no Kanban para acompanhamento.
                    </span>
                  </div>
                </SelectItem>
                <SelectItem value="assign_agent">
                  <div className="flex flex-col items-start py-1">
                    <div className="flex items-center gap-2">
                      <span>👤</span> Atribuir a um responsável
                    </div>
                    <span className="text-xs text-muted-foreground">
                      Transfere o lead para um responsável específico.
                    </span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {!editingStage?.is_final && (
            <div className="space-y-2">
              <Label>Esta etapa representa</Label>
              <Select
                value={linkedEvent}
                onValueChange={(value) => setLinkedEvent(value as MeetingEvent | "none")}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um evento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">
                    <div className="flex flex-col items-start py-1">
                      <span>Nenhum evento</span>
                      <span className="text-xs text-muted-foreground">
                        Etapa de processo, sem evento do atendimento.
                      </span>
                    </div>
                  </SelectItem>
                  {MEETING_EVENTS.map((event) => (
                    <SelectItem key={event} value={event}>
                      <div className="flex flex-col items-start py-1">
                        <span>{MEETING_EVENT_INFO[event].label}</span>
                        <span className="text-xs text-muted-foreground">
                          {MEETING_EVENT_INFO[event].description}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                O painel e os lembretes usam este evento para contar agendamentos e comparecimentos.
                Cada evento fica em uma etapa só por funil.
              </p>
              {linkedEventOwner && (
                <p className="text-xs text-amber-600 dark:text-amber-400">
                  Hoje a etapa “{linkedEventOwner.name}” representa este evento. Ao salvar, ele passa
                  para esta etapa.
                </p>
              )}
            </div>
          )}

          {stageType === "send_message" && (
            <div className="space-y-2 p-3 bg-muted rounded-lg">
              <Label>Mensagem a enviar</Label>
              <Textarea
                value={stageConfig.message_template || ""}
                onChange={(e) => setStageConfig({...stageConfig, message_template: e.target.value})}
                placeholder="Olá {{nome}}, obrigado pelo interesse."
                rows={3}
              />
              <p className="text-xs text-muted-foreground">
                Use {"{{nome}}"} para incluir o nome do lead
              </p>
              <Label className="pt-2 block">Enviar pelo canal</Label>
              <Select
                value={stageConfig.whatsapp_instance_id || "auto"}
                onValueChange={(value) => {
                  const next = { ...stageConfig };
                  if (value === "auto") delete next.whatsapp_instance_id;
                  else next.whatsapp_instance_id = value;
                  setStageConfig(next);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Canal do lead (ou o primeiro conectado)</SelectItem>
                  {channels.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.connected ? c.label : `${c.label} (desconectado)`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Com um canal escolhido, a mensagem sai só por ele. Se ele estiver desconectado, a mensagem não é enviada.
              </p>
            </div>
          )}

          {stageType === "create_task" && (
            <div className="space-y-4 p-3 bg-muted rounded-lg">
              <div className="space-y-2">
                <Label>Título da tarefa</Label>
                <Input
                  value={stageConfig.task_title || ""}
                  onChange={(e) => setStageConfig({...stageConfig, task_title: e.target.value})}
                  placeholder="Ex.: Follow-up com o lead"
                />
              </div>
              <div className="space-y-2">
                <Label>Tempo estimado (minutos)</Label>
                <Input
                  type="number"
                  value={stageConfig.estimated_time || ""}
                  onChange={(e) => setStageConfig({...stageConfig, estimated_time: parseInt(e.target.value) || ""})}
                  placeholder="30"
                />
              </div>
            </div>
          )}

          {stageType === "assign_agent" && (
            <div className="space-y-2 p-3 bg-muted rounded-lg">
              <Label>E-mail do responsável</Label>
              <Input
                value={stageConfig.agent_email || ""}
                onChange={(e) => setStageConfig({...stageConfig, agent_email: e.target.value})}
                placeholder="vendedor@empresa.com"
              />
              <p className="text-xs text-muted-foreground">
                O lead será atribuído automaticamente para este agente
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label>Valor padrão (R$)</Label>
            <Input
              type="number"
              value={defaultValue}
              onChange={(e) => setDefaultValue(e.target.value)}
              placeholder="0.00"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Máximo de dias na etapa</Label>
              <Input
                type="number"
                value={maxDays}
                onChange={(e) => setMaxDays(e.target.value)}
                placeholder="Ex.: 7"
              />
            </div>

            <div className="space-y-2">
              <Label>Campos obrigatórios</Label>
              <Input
                value={requiredFields}
                onChange={(e) => setRequiredFields(e.target.value)}
                placeholder="Ex.: e-mail, telefone"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={resetForm}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Salvando..." : editingStage ? "Atualizar" : "Adicionar"}
            </Button>
          </div>
        </Card>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={stages.filter((s) => !s.is_final).map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2">
            {stages
              .filter((s) => !s.is_final)
              .map((stage) => (
                <SortableStageItem
                  key={stage.id}
                  stage={stage}
                  onEdit={() => startEdit(stage)}
                  onDelete={() => handleDelete(stage.id)}
                />
              ))}
          </div>
        </SortableContext>

        {/* Etapas Finais (não reordenáveis) */}
        <div className="mt-4 pt-4 border-t space-y-2">
          <h4 className="text-sm font-medium text-muted-foreground">Etapas finais</h4>
          {stages
            .filter((s) => s.is_final)
            .map((stage) => (
              <SortableStageItem
                key={stage.id}
                stage={stage}
                onEdit={() => startEdit(stage)}
                onDelete={() => {}}
              />
            ))}
        </div>
      </DndContext>
    </div>
  );
};

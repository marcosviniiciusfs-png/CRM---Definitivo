import { PipelineColumn } from "@/components/PipelineColumn";
import { MobilePipelineView } from "@/components/MobilePipelineView";
import { lazy, Suspense, useState, useEffect, useRef, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Lead } from "@/types/chat";
import { DndContext, DragEndEvent, DragOverlay, DragStartEvent, closestCorners, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { arrayMove } from "@dnd-kit/sortable";
import { LeadCard } from "@/components/LeadCard";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Settings2, Search, Plus, Download, Upload, CalendarIcon, Users, Shield, LayoutGrid, List, Check, Lock, Unlock, Pencil, MoreVertical, MoreHorizontal, SlidersHorizontal, X, ArrowRight, UserCog, MessageSquarePlus, Trash2, Filter, Copy } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { FunnelPermissionsDialog } from "@/components/FunnelPermissionsDialog";
import { useNavigate } from "react-router-dom";
import saleConfirmationIcon from "@/assets/sale-confirmation-icon.gif";
import { useOrganizationReady } from "@/hooks/useOrganizationReady";
import { LoadingAnimation } from "@/components/LoadingAnimation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { formatBRLCompact } from "@/lib/money";
import { useOrganizationSegment } from "@/hooks/useOrganizationSegment";
import { ConsortiumSaleDialog } from "@/components/consortium/ConsortiumSaleDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { usePermissions } from "@/hooks/usePermissions";
import { useIsMobile } from "@/hooks/use-mobile";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { format, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";
import { useToggleNoShow } from "@/hooks/useToggleNoShow";
import type { StatusReuniao } from "@/types/chat";
import { findRepeatedPhoneLeadIds, isLeadDuplicateRecord } from "@/lib/leadDuplicate";
import { isDemoRoute } from "@/lib/demoMode";
import { parseMeetingSchedule, toMeetingScheduleLocalISOString } from "@/lib/meetingSchedule";
import {
  ATTENTION_FILTERS,
  getLeadAttention,
  type AttentionFilter,
  type LeadAttentionResult,
  type LeadOpenTask,
} from "@/lib/leadCardState";

const AddLeadModal = lazy(() => import("@/components/AddLeadModal").then((module) => ({ default: module.AddLeadModal })));
const ImportLeadsModal = lazy(() => import("@/components/ImportLeadsModal").then((module) => ({ default: module.ImportLeadsModal })));
const EditLeadModal = lazy(() => import("@/components/EditLeadModal").then((module) => ({ default: module.EditLeadModal })));
const LeadDetailsDialog = lazy(() => import("@/components/LeadDetailsDialog").then((module) => ({ default: module.LeadDetailsDialog })));
const BulkAssignDialog = lazy(() => import("@/components/BulkAssignDialog").then((module) => ({ default: module.BulkAssignDialog })));
const BulkMoveStageDialog = lazy(() => import("@/components/BulkMoveStageDialog").then((module) => ({ default: module.BulkMoveStageDialog })));
const BulkAddNoteDialog = lazy(() => import("@/components/BulkAddNoteDialog").then((module) => ({ default: module.BulkAddNoteDialog })));
const BulkDeleteDialog = lazy(() => import("@/components/BulkDeleteDialog").then((module) => ({ default: module.BulkDeleteDialog })));

// Constantes vazias estáveis para evitar novas referências
const EMPTY_ITEMS: any[] = [];
const EMPTY_TAGS: Array<{ id: string; name: string; color: string }> = [];

type LeadItems = Record<string, any[]>;
type LeadTagsMap = Record<string, Array<{ id: string; name: string; color: string }>>;

// Mapeamento de ícones emoji para funis
const ICON_EMOJI_MAP: Record<string, string> = {
  "target": "🎯",
  "briefcase": "💼",
  "book": "📓",
  "headphones": "🎧",
  "shopping-cart": "🛒",
  "trophy": "🏆",
  "star": "⭐",
  "zap": "⚡",
  "crown": "👑",
  "home": "🏠",
  "package": "📦",
  "store": "🏪",
  "phone": "📱",
  "laptop": "💻",
  "car": "🚗",
  "plane": "✈️",
  "graduation-cap": "🎓",
  "stethoscope": "🩺",
  "utensils": "🍽️",
  "dumbbell": "💪",
};

// Etapas padrão (quando não há funil customizado)
const DEFAULT_STAGES = [
  { id: "NOVO_LEAD", title: "Novo Lead", color: "bg-blue-500" },
  { id: "QUALIFICACAO", title: "Qualificação / Aquecido", color: "bg-cyan-500" },
  { id: "AGENDAMENTO", title: "Agendamento Realizado", color: "bg-yellow-500" },
  { id: "REUNIAO", title: "Reunião Feita", color: "bg-orange-500" },
  { id: "PROPOSTA", title: "Proposta / Negociação", color: "bg-purple-500" },
  { id: "APROVACAO", title: "Aprovação / Análise", color: "bg-indigo-500" },
  { id: "VENDA", title: "Venda Realizada", color: "bg-green-500" },
  { id: "POS_VENDA", title: "Pós-venda / Ativação", color: "bg-emerald-500" },
  { id: "PERDIDO", title: "Perdido", color: "bg-red-500" },
];

const makeDemoLead = (
  id: string,
  stage: string,
  position: number,
  name: string,
  source: string,
  value: number,
  minutesAgo: number,
  description: string,
): Lead => {
  const date = new Date(Date.now() - minutesAgo * 60_000).toISOString();
  return {
    id,
    nome_lead: name,
    telefone_lead: "(11) 9" + id.slice(-8, -4) + "-" + id.slice(-4),
    email: `${name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".")}@demo.local`,
    created_at: date,
    updated_at: date,
    organization_id: "00000000-0000-4000-8000-000000000002",
    source,
    stage,
    funnel_id: null,
    funnel_stage_id: null,
    position,
    avatar_url: null,
    responsavel: null,
    responsavel_user_id: null,
    valor: value,
    descricao_negocio: description,
    additional_data: null,
    duplicate_attempts_count: 0,
    status_reuniao: null,
  };
};

const DEMO_PIPELINE_LEADS: Lead[] = [
  makeDemoLead("00000000-0000-4000-8000-000000010001", "NOVO_LEAD", 1, "Ana Paula", "WhatsApp", 8900, 12, "Quer automatizar o atendimento inicial."),
  makeDemoLead("00000000-0000-4000-8000-000000010002", "NOVO_LEAD", 2, "Clínica Sul", "Facebook Leads", 14500, 34, "Formulário de campanha para avaliação comercial."),
  makeDemoLead("00000000-0000-4000-8000-000000010003", "QUALIFICACAO", 1, "Bruno Martins", "Indicação", 12000, 76, "Validando quantidade de usuários e canais."),
  makeDemoLead("00000000-0000-4000-8000-000000010004", "QUALIFICACAO", 2, "Marina Costa", "Instagram", 7200, 118, "Pediu demonstração rápida do funil."),
  makeDemoLead("00000000-0000-4000-8000-000000010005", "AGENDAMENTO", 1, "Construtora Vértice", "Site", 26000, 180, "Reunião marcada com diretoria comercial."),
  makeDemoLead("00000000-0000-4000-8000-000000010006", "AGENDAMENTO", 2, "Studio Norte", "WhatsApp", 9900, 220, "Quer integrar mensagens e tarefas."),
  makeDemoLead("00000000-0000-4000-8000-000000010007", "REUNIAO", 1, "Dra. Helena", "Google Ads", 18400, 310, "Reunião feita, aguardando confirmação de escopo."),
  makeDemoLead("00000000-0000-4000-8000-000000010008", "PROPOSTA", 1, "Rede Prime", "Facebook Leads", 24900, 420, "Proposta enviada para três unidades."),
  makeDemoLead("00000000-0000-4000-8000-000000010009", "PROPOSTA", 2, "Lucas Ferreira", "Indicação", 6800, 510, "Negociando plano de entrada."),
  makeDemoLead("00000000-0000-4000-8000-000000010010", "APROVACAO", 1, "Omega Fit", "Instagram", 32800, 640, "Aguardando financeiro aprovar contrato."),
  makeDemoLead("00000000-0000-4000-8000-000000010011", "VENDA", 1, "Hurtz Company", "Site", 41000, 760, "Venda fechada, implantação em andamento."),
  makeDemoLead("00000000-0000-4000-8000-000000010012", "POS_VENDA", 1, "Nova Saúde", "WhatsApp", 17700, 880, "Cliente em ativação, checklist iniciado."),
  makeDemoLead("00000000-0000-4000-8000-000000010013", "PERDIDO", 1, "Grupo Alfa", "Google Ads", 11200, 940, "Sem orçamento para este trimestre."),
  makeDemoLead("00000000-0000-4000-8000-000000010014", "REUNIAO", 2, "Camila Rocha", "Webinar", 15300, 1040, "Precisa apresentar proposta ao sócio."),
];

const sortFunnelStages = (stages: any[]) => [...stages].sort((a: any, b: any) => {
  if (Boolean(a.is_final) !== Boolean(b.is_final)) return a.is_final ? 1 : -1;
  return a.position - b.position;
});

/** Início de um dia escolhido no calendário, no horário de Brasília (UTC-03), em ISO. */
function brDayStartIso(day: Date): string {
  const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  return new Date(`${key}T00:00:00-03:00`).toISOString();
}

/** Período de criação do lead no banco, em dias de Brasília: do dia inicial ao dia final, inclusive. */
function applyCreatedAtRange(q: any, range: { from?: Date; to?: Date }): any {
  let out = q;
  if (range.from) out = out.gte('created_at', brDayStartIso(range.from));
  if (range.to) {
    const nextDay = new Date(range.to.getFullYear(), range.to.getMonth(), range.to.getDate() + 1);
    out = out.lt('created_at', brDayStartIso(nextDay));
  }
  return out;
}

const Pipeline = () => {
  const navigate = useNavigate();
  const { user, organizationId, isReady } = useOrganizationReady();
  const queryClient = useQueryClient();
  const permissions = usePermissions();
  // Owner/admin visibility is a base-role guarantee. Do not let a transient
  // granular-permission state restrict the first Pipeline request.
  const canViewOrganizationLeads = permissions.role === 'owner'
    || permissions.role === 'admin'
    || permissions.canViewAllLeads;
  const { toast: toastUI } = useToast();
  const isMobile = useIsMobile();
  const toggleNoShow = useToggleNoShow();
  const isDemo = isDemoRoute();
  const { isConsorcio, terms: segmentTerms } = useOrganizationSegment();

  const handleToggleNoShow = useCallback((leadId: string, currentStatus: StatusReuniao | null | undefined) => {
    toggleNoShow.mutate({ leadId, currentStatus: currentStatus ?? null });
  }, [toggleNoShow]);

  // States for features migrated from Leads page
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showExportStageDialog, setShowExportStageDialog] = useState(false);
  const [exportStageId, setExportStageId] = useState<string | null>(null);
  const [exportingStage, setExportingStage] = useState(false);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [responsibleFilter, setResponsibleFilter] = useState<string>("all");
  const [colaboradores, setColaboradores] = useState<any[]>([]);
  const [dateRange, setDateRange] = useState<{ from: Date | undefined; to: Date | undefined }>({
    from: undefined,
    to: undefined,
  });
  // Unique channel ID per mount to avoid Supabase channel name conflicts on re-navigation
  const channelIdRef = useRef<string>(`leads-ch-${Date.now()}`);
  const [userProfile, setUserProfile] = useState<{ full_name: string } | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  // Estado para o dialog de detalhes no list view
  const [detailsLeadId, setDetailsLeadId] = useState<string | null>(null);
  const [detailsLeadName, setDetailsLeadName] = useState<string>('');
  const leadIdsRef = useRef<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Refs para evitar stale closure na subscrição Realtime (sem recriar o canal ao mudar funil)
  const activeFunnelRef = useRef<any>(null);
  const usingCustomFunnelRef = useRef<boolean>(false);
  const orgIdRef = useRef<string | undefined>(undefined);
  const pauseRealtimeRef = useRef<boolean>(false);
  // Refs de segurança: permissões e userId para filtrar eventos Realtime sem stale closure
  const canViewAllLeadsRef = useRef<boolean>(false);
  const currentUserIdRef = useRef<string | undefined>(undefined);
  // Team leader: IDs dos membros da equipe do usuário (incluindo o próprio)
  const teamMemberIdsRef = useRef<string[]>([]);
  const [teamMemberIds, setTeamMemberIds] = useState<string[]>([]);
  const [stages, setStages] = useState<any[]>(DEFAULT_STAGES);
  const [usingCustomFunnel, setUsingCustomFunnel] = useState(false);
  const [activeFunnel, setActiveFunnel] = useState<any>(null);
  const [allFunnels, setAllFunnels] = useState<any[]>([]);
  const [selectedFunnelId, setSelectedFunnelId] = useState<string | null>(null);
  const [leadItems, setLeadItems] = useState<LeadItems>({});
  const [leadTagsMap, setLeadTagsMap] = useState<LeadTagsMap>({});
  const [isTabTransitioning, setIsTabTransitioning] = useState(false);
  const [wonConfirmation, setWonConfirmation] = useState<{
    show: boolean;
    lead: Lead | null;
    targetStage: string;
    event: DragEndEvent | null;
  }>({ show: false, lead: null, targetStage: '', event: null });
  const [leadToDelete, setLeadToDelete] = useState<Lead | null>(null);
  const [permissionsFunnelId, setPermissionsFunnelId] = useState<string | null>(null);
  // Mapa user_id -> { full_name, avatar_url } para exibir no card
  const [profilesMap, setProfilesMap] = useState<Record<string, { full_name: string; avatar_url: string | null }>>({});
  const getResponsibleLabel = useCallback((lead: Lead) => {
    if (!lead.responsavel_user_id) return 'Sem responsável';
    return profilesMap[lead.responsavel_user_id]?.full_name || 'Responsável não identificado';
  }, [profilesMap]);
  // Mapa leadId -> { reuniao, venda } para ícones de agendamento nos cards
  const [agendamentosMap, setAgendamentosMap] = useState<Record<string, { reuniao?: string | null; venda?: string | null }>>({});
  // Mapa leadId -> { fromName, minutes } para badge de redistribuição nos cards
  const [redistributedMap, setRedistributedMap] = useState<Record<string, { fromName: string; minutes: number; triggerSource: string }>>({});

  // Scrollbar fixa customizada
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const scrollTrackRef = useRef<HTMLDivElement>(null);
  const scrollThumbRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const showScrollbarRef = useRef(false);
  const dragStartRef = useRef<{ mouseX: number; scrollLeft: number } | null>(null);
  const [showScrollbar, setShowScrollbar] = useState(false);
  const [isDraggingScrollbar, setIsDraggingScrollbar] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [attentionFilter, setAttentionFilter] = useState<AttentionFilter | null>(null);
  const [leadTasksMap, setLeadTasksMap] = useState<Record<string, LeadOpenTask[]>>({});
  // Relógio de 1 minuto para o "Responder · X min" do card andar sozinho.
  const [attentionNow, setAttentionNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setAttentionNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // View mode: 'kanban' or 'list'
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');

  // Bulk selection for list view
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());

  // Bulk action dialogs
  const [bulkMoveStageOpen, setBulkMoveStageOpen] = useState(false);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkAddNoteOpen, setBulkAddNoteOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Interface para estado de paginação por etapa
  interface StagePaginationState {
    loadedCount: number;      // Quantos leads estão carregados
    totalCount: number;       // Total no banco (para exibir "X de Y")
    isLoading: boolean;       // Loading state para o botão
    hasMore: boolean;         // Se há mais leads para carregar
  }

  // Estado de paginação por etapa
  const [stagePagination, setStagePagination] = useState<Record<string, StagePaginationState>>({});

  // Atualiza a posição e tamanho do thumb da scrollbar
  const updateScrollbarThumb = useCallback(() => {
    const scrollContainer = scrollContainerRef.current;
    if (scrollContainer) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainer;
      const hasOverflow = scrollWidth > clientWidth + 1;
      if (showScrollbarRef.current !== hasOverflow) {
        showScrollbarRef.current = hasOverflow;
        setShowScrollbar(hasOverflow);
      }

      if (hasOverflow && scrollThumbRef.current) {
        const thumbWidth = (clientWidth / scrollWidth) * 100;
        const maxScrollLeft = scrollWidth - clientWidth;
        const thumbPosition = maxScrollLeft > 0 ? (scrollLeft / maxScrollLeft) * (100 - thumbWidth) : 0;
        scrollThumbRef.current.style.width = `${thumbWidth}%`;
        scrollThumbRef.current.style.marginLeft = `${thumbPosition}%`;
      }
    }
  }, []);

  // Atualizar estado a cada pixel fazia o Pipeline inteiro renderizar de novo.
  // O indicador visual agora é sincronizado diretamente, no máximo uma vez por frame.
  const handleScrollContainerScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      updateScrollbarThumb();
    });
  }, [updateScrollbarThumb]);

  // Clique na track da scrollbar
  const handleScrollbarTrackClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrollContainerRef.current || e.target !== e.currentTarget) return;
    const track = e.currentTarget;
    const rect = track.getBoundingClientRect();
    const clickPosition = (e.clientX - rect.left) / rect.width;
    const { scrollWidth, clientWidth } = scrollContainerRef.current;
    const maxScrollLeft = scrollWidth - clientWidth;
    scrollContainerRef.current.scrollTo({
      left: clickPosition * maxScrollLeft,
      behavior: 'smooth'
    });
  }, []);

  // Handler para iniciar o drag do thumb
  const handleThumbMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Salva a posição inicial do mouse e do scroll
    if (scrollContainerRef.current) {
      dragStartRef.current = {
        mouseX: e.clientX,
        scrollLeft: scrollContainerRef.current.scrollLeft
      };
    }

    setIsDraggingScrollbar(true);
  }, []);

  // Effect para lidar com drag global do scrollbar
  useEffect(() => {
    if (!isDraggingScrollbar) return;

    // Previne seleção de texto durante o drag
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'grabbing';

    const handleMouseMove = (e: MouseEvent) => {
      if (!scrollContainerRef.current || !scrollTrackRef.current || !dragStartRef.current) return;

      const track = scrollTrackRef.current;
      const rect = track.getBoundingClientRect();
      const { scrollWidth, clientWidth } = scrollContainerRef.current;
      const maxScrollLeft = scrollWidth - clientWidth;

      // Calcula o delta do movimento do mouse
      const mouseDelta = e.clientX - dragStartRef.current.mouseX;

      // Converte o delta do mouse para delta de scroll (proporcionalmente)
      const trackWidth = rect.width;
      const thumbWidth = (clientWidth / scrollWidth) * trackWidth;
      const scrollableTrackWidth = trackWidth - thumbWidth;
      const scrollDelta = (mouseDelta / scrollableTrackWidth) * maxScrollLeft;

      // Aplica o delta à posição inicial
      const newScrollLeft = Math.max(0, Math.min(maxScrollLeft, dragStartRef.current.scrollLeft + scrollDelta));
      scrollContainerRef.current.scrollLeft = newScrollLeft;
    };

    const handleMouseUp = () => {
      setIsDraggingScrollbar(false);
      dragStartRef.current = null;
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };

    // Escuta em múltiplos eventos para garantir que o drag pare
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('mouseleave', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('mouseleave', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [isDraggingScrollbar]);

  // Atualiza scrollbar quando stages/leads mudam
  useEffect(() => {
    updateScrollbarThumb();
    const timer = window.setTimeout(updateScrollbarThumb, 100);
    const resizeObserver = typeof ResizeObserver === 'undefined' || !scrollContainerRef.current
      ? null
      : new ResizeObserver(updateScrollbarThumb);
    if (resizeObserver && scrollContainerRef.current) {
      resizeObserver.observe(scrollContainerRef.current);
    }
    return () => {
      window.clearTimeout(timer);
      resizeObserver?.disconnect();
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [stages, leads, selectedFunnelId, updateScrollbarThumb]);

  // Configurar sensores: apenas PointerSensor (desktop) - mobile usa MobilePipelineView
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    })
  );

  // Manter refs sincronizadas com o estado (para uso na callback da subscrição Realtime)
  useEffect(() => { activeFunnelRef.current = activeFunnel; }, [activeFunnel]);
  useEffect(() => { usingCustomFunnelRef.current = usingCustomFunnel; }, [usingCustomFunnel]);
  useEffect(() => { orgIdRef.current = organizationId ?? undefined; }, [organizationId]);
  // Sincronizar refs de segurança com permissões e userId atuais
  useEffect(() => { canViewAllLeadsRef.current = canViewOrganizationLeads; }, [canViewOrganizationLeads]);
  useEffect(() => { currentUserIdRef.current = user?.id; }, [user?.id]);
  useEffect(() => { teamMemberIdsRef.current = teamMemberIds; }, [teamMemberIds]);

  // Buscar IDs dos membros da equipe quando canViewTeamLeads está ativo
  useEffect(() => {
    if (isDemo) {
      setTeamMemberIds([]);
      return;
    }
    if (!user?.id || !organizationId || !permissions.canViewTeamLeads || canViewOrganizationLeads) {
      setTeamMemberIds([]);
      return;
    }
    const fetchTeamMembers = async () => {
      // Encontrar as equipes do usuário
      const { data: myTeams } = await supabase
        .from('team_members')
        .select('team_id')
        .eq('user_id', user.id);
      if (!myTeams || myTeams.length === 0) {
        setTeamMemberIds([user.id]);
        return;
      }
      const teamIds = myTeams.map(t => t.team_id);
      // Buscar todos os membros dessas equipes
      const { data: members } = await supabase
        .from('team_members')
        .select('user_id')
        .in('team_id', teamIds);
      const ids = [...new Set((members || []).map(m => m.user_id))];
      if (ids.length === 0) {
        setTeamMemberIds([user.id]);
      } else if (!ids.includes(user.id)) {
        ids.push(user.id);
        setTeamMemberIds(ids);
      } else {
        setTeamMemberIds(ids);
      }
    };
    fetchTeamMembers();
  }, [isDemo, user?.id, organizationId, permissions.canViewTeamLeads, canViewOrganizationLeads]);

  // Inicialização de áudio e subscrição a novos leads
  useEffect(() => {
    // Inicializar áudio de notificação
    audioRef.current = new Audio("/notification.mp3");
    audioRef.current.volume = 0.5;
    if (isDemo) return;

    // Usar nome único por mount para evitar conflito de channel ao re-navegar
    const channelName = channelIdRef.current;

    // Subscrever a novos leads e agendamentos (canal criado apenas uma vez; valores dinâmicos via refs)
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'lead_activities',
        },
        (payload) => {
          const activityType = payload.new?.activity_type;
          const leadId = payload.new?.lead_id;
          if (!leadId || (activityType !== 'Agendamento Reunião' && activityType !== 'Agendamento Venda')) return;
          try {
            const schedule = parseMeetingSchedule(payload.new.content);
            if (!schedule) return;
            const isoDate = toMeetingScheduleLocalISOString(schedule);
            setAgendamentosMap(prev => {
              const current = prev[leadId] || {};
              if (activityType === 'Agendamento Reunião') {
                return { ...prev, [leadId]: { ...current, reuniao: isoDate } };
              } else {
                return { ...prev, [leadId]: { ...current, venda: isoDate } };
              }
            });
          } catch (err) {
            console.warn('Erro ao parsear agendamento realtime:', err);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'lead_distribution_history',
        },
        async (payload) => {
          const row = payload.new as any;
          if (!row.lead_id) return;

          // A roleta cria o lead primeiro e atribui o responsavel em seguida.
          // Membros que so podem ver os proprios leads descartam o INSERT ainda
          // sem responsavel. O historico e gravado depois do UPDATE, portanto
          // este e o momento seguro para refazer a consulta e exibir o card ao
          // colaborador sorteado sem exigir refresh manual.
          const currentOrgId = orgIdRef.current;
          if (!currentOrgId || row.organization_id === currentOrgId) {
            queryClient.invalidateQueries({ queryKey: ['pipeline-leads', currentOrgId] });
          }

          if (!row.is_redistribution) return;
          // Buscar nome do colaborador anterior e timeout do config
          const [profileRes, configRes] = await Promise.all([
            row.from_user_id
              ? supabase.from('profiles').select('full_name').eq('user_id', row.from_user_id).maybeSingle()
              : Promise.resolve({ data: null }),
            row.config_id
              ? supabase.from('lead_distribution_configs').select('redistribution_timeout_minutes').eq('id', row.config_id).maybeSingle()
              : Promise.resolve({ data: null }),
          ]);
          setRedistributedMap(prev => ({
            ...prev,
            [row.lead_id]: {
              fromName: (profileRes.data as any)?.full_name || '',
              minutes: (configRes.data as any)?.redistribution_timeout_minutes || 0,
              triggerSource: (row as any).trigger_source || '',
            },
          }));
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'leads'
        },
        (payload) => {
          // Pausar processamento durante drag (usar ref para não recriar o canal)
          if (pauseRealtimeRef.current) return;

          const newLead = payload.new as Lead;

          // Filtro por organização (segurança – usar ref para valor atualizado)
          const currentOrgId = orgIdRef.current;
          if (currentOrgId && (newLead as any).organization_id !== currentOrgId) return;

          // Garantir que o lead pertence ao funil atualmente selecionado (usar refs, sem stale closure)
          const af = activeFunnelRef.current;
          const uc = usingCustomFunnelRef.current;

          if (uc && af) {
            if (newLead.funnel_id !== af.id) {
              return;
            }
          } else if (!uc && newLead.funnel_id !== null) {
            // Se estamos no funil padrão, ignorar leads de funis customizados
            return;
          }

          // SEGURANÇA: Verificar permissão antes de exibir o lead via Realtime.
          // Membros sem canViewAllLeads só podem ver leads atribuídos a eles ou à sua equipe.
          // Sem este filtro, leads sem responsável apareceriam momentaneamente para todos.
          if (!canViewAllLeadsRef.current) {
            const assignedTo = (newLead as any).responsavel_user_id;
            const tmIds = teamMemberIdsRef.current;
            if (tmIds.length > 0) {
              // Líder de equipe: pode ver leads de todos os membros da equipe
              if (!tmIds.includes(assignedTo)) return;
            } else {
              // Membro comum: só vê leads próprios
              if (assignedTo !== currentUserIdRef.current) return;
            }
          }

          // Verificar se é realmente um lead novo (não carregado anteriormente)
          if (!leadIdsRef.current.has(newLead.id)) {
            // Adicionar ao estado
            setLeads(prev => [newLead, ...prev]);
            leadIdsRef.current.add(newLead.id);
            // Carregar perfil do responsável se disponível
            const uid = (newLead as any).responsavel_user_id;
            if (uid) {
              supabase
                .from('profiles')
                .select('user_id, full_name, avatar_url')
                .eq('user_id', uid)
                .single()
                .then(({ data }) => {
                  if (data) {
                    setProfilesMap(prev => ({
                      ...prev,
                      [data.user_id]: { full_name: data.full_name || '', avatar_url: data.avatar_url },
                    }));
                  }
                });
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [isDemo, queryClient]); // Valores dinâmicos do funil são acessados via refs.

  // Carregar perfil do usuário
  useEffect(() => {
    const loadUserProfile = async () => {
      if (isDemo) {
        setUserProfile({ full_name: "Usuário Demo" });
        return;
      }
      if (!user?.id) return;

      try {
        const { data: profileData } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('user_id', user.id)
          .limit(1)
          .maybeSingle();

        if (isMounted && profileData?.full_name) {
          setUserProfile({ full_name: profileData.full_name });
        }
      } catch (error) {
        console.error('Erro ao buscar perfil:', error);
      }
    };

    let isMounted = true;
    loadUserProfile();
    return () => { isMounted = false; };
  }, [isDemo, user?.id]);

  // Cache de colaboradores com React Query (10 min)
  const { data: cachedColaboradores } = useQuery({
    queryKey: ['pipeline-colaboradores', organizationId, isDemo],
    queryFn: async () => {
      if (isDemo) return [];
      if (!organizationId) return [];
      const { data: membersData } = await supabase
        .from('organization_members').select('user_id, email, display_name')
        .eq('organization_id', organizationId);
      if (!membersData || membersData.length === 0) return [];
      const userIds = membersData.map((m: any) => m.user_id).filter(Boolean);
      const pMap: Record<string, string | null> = {};
      if (userIds.length > 0) {
        const { data: profiles } = await supabase.from('profiles').select('user_id, full_name').in('user_id', userIds);
        if (profiles) profiles.forEach(p => { pMap[p.user_id] = p.full_name; });
      }
      const rpcMap: Record<string, string | null> = {};
      const { data: rpcMembers } = await supabase.rpc('get_organization_members_masked');
      (rpcMembers || []).forEach((rm: any) => { if (rm.user_id) rpcMap[rm.user_id] = rm.full_name; });
      return membersData.map((m: any) => ({
        user_id: m.user_id,
        full_name: pMap[m.user_id] || rpcMap[m.user_id] || m.display_name || m.email || 'Sem nome',
      }));
    },
    enabled: isDemo || (!!organizationId && isReady),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 20,
  });

  useEffect(() => {
    if (cachedColaboradores) setColaboradores(cachedColaboradores);
  }, [cachedColaboradores]);

  const handleExportCSV = () => {
    import("xlsx").then((XLSX) => {
      const data = filteredLeads.map((lead) => ({
        "Nome": lead.nome_lead || "",
        "Email": (lead as any).email || "",
        "Telefone": lead.telefone_lead || "",
        "Responsável": getResponsibleLabel(lead),
        "Etapa": lead.stage || "NOVO",
        "Origem": lead.source || "",
        "Valor (R$)": lead.valor ? parseFloat(String(lead.valor)) : 0,
        "Criado em": format(new Date(lead.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR }),
      }));

      const worksheet = XLSX.utils.json_to_sheet(data);
      worksheet["!cols"] = [
        { wch: 30 }, // Nome
        { wch: 30 }, // Email
        { wch: 18 }, // Telefone
        { wch: 25 }, // Responsável
        { wch: 18 }, // Etapa
        { wch: 15 }, // Origem
        { wch: 15 }, // Valor
        { wch: 20 }, // Criado em
      ];

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Leads");
      XLSX.writeFile(workbook, `leads_${format(new Date(), "yyyy-MM-dd")}.xlsx`);

      toastUI({ title: "Exportação concluída", description: `${filteredLeads.length} ${filteredLeads.length === 1 ? "lead exportado" : "leads exportados"}.` });
    }).catch((err) => {
      console.error("Erro ao exportar:", err);
      toastUI({ title: "Não foi possível exportar", description: "Não foi possível gerar o arquivo Excel. Tente novamente.", variant: "destructive" });
    });
  };

  // Exporta todos os leads de uma etapa, buscando no banco em páginas de 1000.
  // Diferente de handleExportCSV (que usa só os leads carregados na tela),
  // aqui o arquivo traz a etapa inteira, respeitando permissões, funil, período e responsável.
  const handleExportStage = async (stageId: string) => {
    if (!organizationId || !user?.id) return;
    const funnelResult = cachedFunnelResult as any;
    const isCustom = usingCustomFunnel;
    const funnel = selectedFunnelId
      ? funnelResult?.allFunnels?.find((f: any) => f.id === selectedFunnelId) ?? funnelResult?.funnel
      : funnelResult?.funnel;
    const stageTitle = stages.find((s: any) => s.id === stageId)?.title ?? "";

    setExportingStage(true);
    try {
      const XLSX = await import("xlsx");
      const rows: any[] = [];
      const PAGE = 1000;
      for (let from = 0; ; from += PAGE) {
        let q: any = supabase
          .from("leads")
          .select("id, nome_lead, email, telefone_lead, responsavel_user_id, source, valor, created_at")
          .eq("organization_id", organizationId);
        if (!canViewOrganizationLeads) {
          if (permissions.canViewTeamLeads && teamMemberIds.length > 0) q = q.in("responsavel_user_id", teamMemberIds);
          else q = q.eq("responsavel_user_id", user.id);
        }
        if (responsibleFilter !== "all") q = q.eq("responsavel_user_id", responsibleFilter);
        if (isCustom && funnel) q = q.eq("funnel_id", funnel.id).eq("funnel_stage_id", stageId);
        else q = q.is("funnel_id", null).eq("stage", stageId);
        q = applyCreatedAtRange(q, dateRange);
        const { data, error } = await q.order("id", { ascending: true }).range(from, from + PAGE - 1);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < PAGE) break;
      }

      if (rows.length === 0) {
        toastUI({ title: "Nenhum lead nesta etapa", description: "Nenhum lead neste filtro." });
        return;
      }

      const data = rows.map((lead) => ({
        "Nome": lead.nome_lead || "",
        "Email": lead.email || "",
        "Telefone": lead.telefone_lead || "",
        "Responsável": getResponsibleLabel(lead as Lead),
        "Etapa": stageTitle,
        "Origem": lead.source || "",
        "Valor (R$)": lead.valor ? parseFloat(String(lead.valor)) : 0,
        "Criado em": format(new Date(lead.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR }),
      }));

      const worksheet = XLSX.utils.json_to_sheet(data);
      worksheet["!cols"] = [
        { wch: 30 }, { wch: 30 }, { wch: 18 }, { wch: 25 },
        { wch: 18 }, { wch: 15 }, { wch: 15 }, { wch: 20 },
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Leads");
      const slug = stageTitle.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "_").toLowerCase();
      XLSX.writeFile(workbook, `etapa_${slug || "leads"}_${format(new Date(), "yyyy-MM-dd")}.xlsx`);

      toastUI({
        title: "Exportação concluída",
        description: `${rows.length} ${rows.length === 1 ? "lead exportado" : "leads exportados"}.`,
      });
      setShowExportStageDialog(false);
    } catch (err) {
      console.error("Erro ao exportar etapa:", err);
      toastUI({ title: "Não foi possível exportar a etapa", description: "Tente novamente.", variant: "destructive" });
    } finally {
      setExportingStage(false);
    }
  };

  // Funnel order is shared organization state. Always revalidate it when the
  // Pipeline mounts or regains focus so changes made on another device appear.
  const { data: cachedFunnelResult } = useQuery({
    queryKey: ['pipeline-funnels', organizationId, user?.id, permissions.canManagePipeline, isDemo],
    queryFn: async () => {
      if (isDemo) return { isCustom: false, funnel: null, allFunnels: [] };
      if (!organizationId) return { isCustom: false, funnel: null, allFunnels: [] };
      const { data: funnels, error } = await supabase
        .from('sales_funnels')
        .select('*, stages:funnel_stages(*)')
        .eq('organization_id', organizationId)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });
      if (error || !funnels || funnels.length === 0)
        return { isCustom: false, funnel: null, allFunnels: [] };
      let visibleFunnels = funnels;
      if (!permissions.canManagePipeline && user?.id) {
        const { data: accessList } = await supabase
          .from('funnel_collaborators').select('funnel_id')
          .eq('user_id', user.id).eq('organization_id', organizationId);
        const accessibleIds = new Set((accessList || []).map((a: any) => a.funnel_id));
        visibleFunnels = funnels.filter((f: any) => !f.is_restricted || accessibleIds.has(f.id));
      }
      return { isCustom: visibleFunnels.length > 0, funnel: visibleFunnels[0] || null, allFunnels: visibleFunnels };
    },
    enabled: isDemo || (!!organizationId && !!user?.id && !permissions.loading && isReady),
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 10,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  // Cache de leads com React Query (2 min)
  const pipelineCacheKey = ['pipeline-leads', organizationId, user?.id,
    selectedFunnelId, canViewOrganizationLeads, responsibleFilter, isDemo,
    dateRange.from?.getTime() ?? null, dateRange.to?.getTime() ?? null];

  const { data: cachedLeadsResult, isFetching: isFetchingLeads } = useQuery({
    queryKey: pipelineCacheKey,
    queryFn: async () => {
      if (isDemo) {
        const paginationInit: Record<string, StagePaginationState> = {};
        DEFAULT_STAGES.forEach((stage) => {
          const total = DEMO_PIPELINE_LEADS.filter((lead) => lead.stage === stage.id).length;
          paginationInit[stage.id] = {
            loadedCount: total,
            totalCount: total,
            isLoading: false,
            hasMore: false,
          };
        });
        return { allLeads: DEMO_PIPELINE_LEADS, paginationInit };
      }
      if (!user?.id || !organizationId) return null;
      const funnelResult = cachedFunnelResult;
      const isCustom = funnelResult?.isCustom ?? false;
      const funnel = selectedFunnelId
        ? funnelResult?.allFunnels?.find((f: any) => f.id === selectedFunnelId) ?? funnelResult?.funnel
        : funnelResult?.funnel;
      let stageIds: string[] = [];
      if (isCustom && funnel?.stages?.length) {
        stageIds = sortFunnelStages(funnel.stages).map((s: any) => s.id);
      } else {
        stageIds = DEFAULT_STAGES.map(s => s.id);
      }
      if (stageIds.length === 0) return null;
      // Filtros base comuns a todas as queries
      const applyBaseFilters = (q: any) => {
        q = q.eq('organization_id', organizationId);
        if (!canViewOrganizationLeads && user?.id) {
          if (permissions.canViewTeamLeads && teamMemberIds.length > 0) {
            q = q.in('responsavel_user_id', teamMemberIds);
          } else {
            q = q.eq('responsavel_user_id', user.id);
          }
        }
        if (responsibleFilter !== 'all') {
          q = q.eq('responsavel_user_id', responsibleFilter);
        }
        return q;
      };
      const applyStageFilter = (q: any, stageId: string) => {
        if (isCustom && funnel) {
          q = q.eq('funnel_id', funnel.id).eq('funnel_stage_id', stageId);
        } else {
          q = q.is('funnel_id', null).eq('stage', stageId);
        }
        return q;
      };

      const applyDateFilter = (q: any) => applyCreatedAtRange(q, dateRange);

      // 1) Buscar contagens por stage via RPC otimizada (GROUP BY no banco)
      //    Substitui N queries de count por uma única query
      const rpcParams: any = {
        p_organization_id: organizationId,
        p_funnel_id: isCustom && funnel ? funnel.id : null,
      };
      if (responsibleFilter !== 'all') {
        rpcParams.p_responsavel_user_id = responsibleFilter;
      } else if (!canViewOrganizationLeads && user?.id) {
        if (permissions.canViewTeamLeads && teamMemberIds.length > 0) {
          rpcParams.p_responsavel_user_ids = teamMemberIds;
        } else {
          rpcParams.p_responsavel_user_id = user.id;
        }
      }
      // Com filtro de data, a contagem de cada coluna precisa respeitar o período:
      // consulta por etapa (a RPC não recebe datas). Sem filtro, usa a RPC.
      let countData: any = null;
      let rpcError: any = null;
      if (dateRange.from || dateRange.to) {
        const counted = await Promise.all(stageIds.map(async (sid) => {
          let cq: any = supabase.from('leads').select('id', { count: 'exact', head: true });
          cq = applyDateFilter(applyStageFilter(applyBaseFilters(cq), sid));
          const { count, error } = await cq;
          if (error) rpcError = error;
          return { stage_id: sid, lead_count: count || 0 };
        }));
        countData = counted;
      } else {
        const res = await supabase.rpc('get_pipeline_stage_counts', rpcParams);
        countData = res.data;
        rpcError = res.error;
      }
      const countMap: Record<string, number> = {};
      if (!rpcError && countData && Array.isArray(countData)) {
        (countData || []).forEach((row: any) => {
          countMap[row.stage_id] = row.lead_count;
        });
      } else if (rpcError) {
        console.warn('[Pipeline] RPC get_pipeline_stage_counts failed, falling back to per-stage counts:', rpcError);
      }
      // Para stages que não têm leads, inicializar com 0
      stageIds.forEach(sid => { if (!countMap[sid]) countMap[sid] = 0; });

      // 2) Buscar dados paginados por stage em paralelo (sem count — já temos)
      const perStage = await Promise.all(stageIds.map(async (stageId) => {
        const stageCount = countMap[stageId] || 0;
        if (stageCount === 0) {
          return { stageId, count: 0, leads: [] as Lead[] };
        }
        let dataQ = supabase.from('leads').select('id,nome_lead,telefone_lead,email,stage,funnel_stage_id,funnel_id,position,avatar_url,responsavel,responsavel_user_id,valor,updated_at,created_at,source,descricao_negocio,duplicate_attempts_count,additional_data,status_reuniao,data_agendamento_reuniao,aguardando_resposta_desde').eq('organization_id', organizationId);
        dataQ = applyBaseFilters(dataQ) as any;
        dataQ = applyStageFilter(dataQ, stageId) as any;
        dataQ = applyDateFilter(dataQ) as any;
        // A primeira coluna é a caixa de entrada do pipeline: nela, priorizamos
        // sempre os leads mais recentes. As demais continuam respeitando a ordem
        // manual definida por arrastar e soltar.
        const dataRes = stageId === stageIds[0]
          ? await dataQ.order('created_at', { ascending: false }).range(0, PAGE_SIZE - 1)
          : await dataQ.order('position', { ascending: true }).order('created_at', { ascending: false }).range(0, PAGE_SIZE - 1);
        return { stageId, count: stageCount, leads: (dataRes.data || []) as Lead[] };
      }));
      const allLeads: Lead[] = perStage.flatMap(r => r.leads);
      const paginationInit: Record<string, StagePaginationState> = {};
      const rpcFailed = !!rpcError || !countData;
      perStage.forEach(r => {
        // Se a RPC falhou e temos exatamente PAGE_SIZE leads, assumir que há mais
        const safeHasMore = rpcFailed
          ? r.leads.length >= PAGE_SIZE
          : r.leads.length < r.count;
        paginationInit[r.stageId] = {
          loadedCount: r.leads.length,
          totalCount: rpcFailed ? r.leads.length : r.count,
          isLoading: false,
          hasMore: safeHasMore,
        };
      });
      return { allLeads, paginationInit };
    },
    enabled: isDemo || (!!organizationId && !!user?.id && !permissions.loading && isReady && !!cachedFunnelResult),
    staleTime: 1000 * 60 * 2,
    gcTime: 1000 * 60 * 5,
  });

  // Sincronização dos caches com o estado local
  useEffect(() => {
    if (!cachedFunnelResult) return;
    const { isCustom, funnel, allFunnels: visible } = cachedFunnelResult as any;
    setAllFunnels(visible || []);
    if (visible?.length === 0) { setStages(DEFAULT_STAGES); setUsingCustomFunnel(false); setActiveFunnel(null); return; }
    const toActivate = selectedFunnelId ? (visible.find((f: any) => f.id === selectedFunnelId) || visible[0]) : visible[0];
    if (!toActivate) return;
    if (toActivate.stages?.length) {
      setStages(sortFunnelStages(toActivate.stages).map((s: any) => ({ id: s.id, title: s.name, color: s.color, icon: s.icon, stageData: s })));
      setUsingCustomFunnel(true);
      setActiveFunnel(toActivate);
      if (selectedFunnelId === null) setSelectedFunnelId(toActivate.id);
    } else {
      setStages(DEFAULT_STAGES); setUsingCustomFunnel(false); setActiveFunnel(null);
    }
  }, [cachedFunnelResult, selectedFunnelId]);

  useEffect(() => {
    if (!cachedLeadsResult) return;
    const { allLeads, paginationInit } = cachedLeadsResult as any;
    setLeads(allLeads);
    setStagePagination(paginationInit);
    leadIdsRef.current = new Set(allLeads.map((l: Lead) => l.id));
    setInitialLoading(false);
    setIsLoadingData(false);
    setIsTabTransitioning(false);
    if (allLeads.length > 0) {
      const responsavelIds = [...new Set(allLeads.map((l: Lead) => l.responsavel_user_id).filter(Boolean))] as string[];
      loadProfiles(responsavelIds);
      void loadAgendamentos(allLeads.map((lead: Lead) => lead.id));
      void loadLeadTasks(allLeads.map((lead: Lead) => lead.id));
    }
  }, [cachedLeadsResult]);

  useEffect(() => {
    if (isReady && organizationId && user?.id && !permissions.loading) {
      setIsLoadingData(isFetchingLeads);
    }
  }, [isFetchingLeads, isReady, organizationId, user?.id, permissions.loading]);

  // O limite vale por etapa. Com dez etapas, 20 cards criavam até 200 árvores
  // de drag de uma vez; 10 mantém o quadro utilizável e reduz o custo inicial.
  const PAGE_SIZE = 10;

  const loadLeads = async (_funnelData?: { isCustom: boolean; funnel: any }, _isTabChange: boolean = false) => {
    queryClient.invalidateQueries({ queryKey: ['pipeline-leads', organizationId] });
  };

  // Carregar mais leads para uma etapa específica
  const loadMoreForStage = async (stageId: string) => {
    if (!organizationId || !user?.id) return;

    const currentPagination = stagePagination[stageId];
    if (!currentPagination || currentPagination.isLoading || !currentPagination.hasMore) return;

    // Set loading state
    setStagePagination(prev => ({
      ...prev,
      [stageId]: { ...prev[stageId], isLoading: true }
    }));

    try {
      const offset = currentPagination.loadedCount;
      const isCustom = usingCustomFunnel;
      const funnel = activeFunnel;

      let query = supabase
        .from('leads')
        .select('id, nome_lead, telefone_lead, email, stage, funnel_stage_id, funnel_id, position, avatar_url, responsavel, responsavel_user_id, valor, updated_at, created_at, source, descricao_negocio, duplicate_attempts_count, additional_data, status_reuniao, data_agendamento_reuniao, aguardando_resposta_desde')
        .eq('organization_id', organizationId);

      // Aplicar filtro de permissão
      if (!canViewOrganizationLeads && user?.id) {
        if (permissions.canViewTeamLeads && teamMemberIds.length > 0) {
          query = query.in('responsavel_user_id', teamMemberIds);
        } else {
          query = query.eq('responsavel_user_id', user.id);
        }
      }

      // Aplicar filtro de responsável (selecionado pelo usuário)
      if (responsibleFilter !== "all") {
        query = query.eq('responsavel_user_id', responsibleFilter);
      }

      // Filtrar por funil e etapa
      if (isCustom && funnel) {
        query = query.eq('funnel_id', funnel.id);
        query = query.eq('funnel_stage_id', stageId);
      } else {
        query = query.is('funnel_id', null);
        query = query.eq('stage', stageId);
      }

      query = applyCreatedAtRange(query, dateRange);

      const isFirstPipelineColumn = stageId === stages[0]?.id;
      const orderedQuery = isFirstPipelineColumn
        ? query.order('created_at', { ascending: false })
        : query.order('position', { ascending: true }).order('created_at', { ascending: false });

      const { data, error } = await orderedQuery.range(offset, offset + PAGE_SIZE - 1);

      if (error) throw error;

      if (data && data.length > 0) {
        // Adicionar novos leads ao estado
        setLeads(prev => {
          const existingIds = new Set(prev.map(l => l.id));
          const newLeads = (data as unknown as Lead[]).filter(l => !existingIds.has(l.id));
          return [...prev, ...newLeads];
        });

        // Atualizar IDs ref
        data.forEach(l => leadIdsRef.current.add(l.id));

        // Atualizar paginação
        setStagePagination(prev => {
          const newLoadedCount = prev[stageId].loadedCount + data.length;
          const totalCount = prev[stageId].totalCount;
          // Se totalCount é confiável (RPC funcionou), usar comparação exata
          // Se RPC falhou (totalCount === loadedCount antigo), usar heurística de PAGE_SIZE
          const rpcFailed = totalCount === prev[stageId].loadedCount;
          const newHasMore = rpcFailed
            ? data.length >= PAGE_SIZE
            : newLoadedCount < totalCount;
          return {
            ...prev,
            [stageId]: {
              ...prev[stageId],
              loadedCount: newLoadedCount,
              totalCount: rpcFailed ? newLoadedCount : totalCount,
              hasMore: newHasMore,
              isLoading: false,
            }
          };
        });

        // Carregar apenas profiles (leve) - dados pesados sob demanda
        const newResponsavelIds = data.map(l => l.responsavel_user_id).filter(Boolean) as string[];
        if (newResponsavelIds.length > 0) {
          loadProfiles(newResponsavelIds);
        }
        void loadAgendamentos(data.map((lead) => lead.id));
        void loadLeadTasks(data.map((lead) => lead.id));
      } else {
        // No more data
        setStagePagination(prev => ({
          ...prev,
          [stageId]: { ...prev[stageId], hasMore: false, isLoading: false }
        }));
      }
    } catch (error) {
      console.error(`Erro ao carregar mais leads da etapa ${stageId}:`, error);
      toast.error("Não foi possível carregar mais leads. Tente novamente.");
      setStagePagination(prev => ({
        ...prev,
        [stageId]: { ...prev[stageId], isLoading: false }
      }));
    }
  };

  const loadLeadItems = async (leadIds: string[]) => {
    if (isDemo) return;
    if (leadIds.length === 0) return;

    const { data, error } = await supabase
      .from('lead_items')
      .select(`
        *,
        items:item_id (
          id,
          name,
          icon,
          sale_price
        )
      `)
      .in('lead_id', leadIds);

    if (!error && data) {
      const itemsMap: LeadItems = {};
      data.forEach((item) => {
        if (!itemsMap[item.lead_id]) {
          itemsMap[item.lead_id] = [];
        }
        itemsMap[item.lead_id].push(item);
      });
      setLeadItems(itemsMap);
    }
  };

  const loadLeadTags = async (leadIds: string[]) => {
    if (isDemo) return;
    if (leadIds.length === 0) return;

    const { data, error } = await supabase
      .from('lead_tag_assignments')
      .select(`
        lead_id,
        lead_tags (
          id,
          name,
          color
        )
      `)
      .in('lead_id', leadIds)
      .limit(250); // 5 tags por lead * 50 leads

    if (!error && data) {
      const tagsMap: LeadTagsMap = {};
      data.forEach((item: any) => {
        if (item.lead_tags) {
          if (!tagsMap[item.lead_id]) {
            tagsMap[item.lead_id] = [];
          }
          tagsMap[item.lead_id].push(item.lead_tags);
        }
      });
      setLeadTagsMap(tagsMap);
    }
  };

  const loadProfiles = async (userIds: string[]) => {
    if (isDemo) return;
    if (userIds.length === 0) return;

    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, full_name, avatar_url')
      .in('user_id', userIds);

    if (!error && data) {
      const map: Record<string, { full_name: string; avatar_url: string | null }> = {};
      data.forEach((p) => {
        map[p.user_id] = { full_name: p.full_name || '', avatar_url: p.avatar_url };
      });
      setProfilesMap((prev) => ({ ...prev, ...map }));
    }
  };

  const loadAgendamentos = async (leadIds: string[]) => {
    if (isDemo) return;
    if (leadIds.length === 0) return;

    const { data: persistedSchedules, error: persistedScheduleError } = await supabase
      .from('leads')
      .select('id, data_agendamento_reuniao')
      .in('id', leadIds);

    const { data, error } = await supabase
      .from('lead_activities')
      .select('lead_id, activity_type, content, created_at')
      .in('lead_id', leadIds)
      .in('activity_type', ['Agendamento Reunião', 'Agendamento Venda'])
      .order('created_at', { ascending: false });

    if (error && persistedScheduleError) {
      console.error('Erro ao carregar agendamentos:', error);
      return;
    }

    if (data || persistedSchedules) {
      const map: Record<string, { reuniao?: string | null; venda?: string | null }> = {};
      persistedSchedules?.forEach((lead) => {
        if (lead.data_agendamento_reuniao) {
          map[lead.id] = { reuniao: lead.data_agendamento_reuniao };
        }
      });
      (data || []).forEach((a: any) => {
        if (!map[a.lead_id]) map[a.lead_id] = {};
        try {
          const schedule = parseMeetingSchedule(a.content);
          const isoDate = schedule ? toMeetingScheduleLocalISOString(schedule) : null;
          if (a.activity_type === 'Agendamento Reunião' && !map[a.lead_id].reuniao) {
            map[a.lead_id].reuniao = isoDate;
          } else if (a.activity_type === 'Agendamento Venda' && !map[a.lead_id].venda) {
            map[a.lead_id].venda = isoDate;
          }
        } catch {
          // Atividades antigas podem conter texto livre em vez de JSON.
        }
      });
      setAgendamentosMap((previous) => {
        const next = { ...previous };
        // Atualiza somente os leads consultados e também remove ícones que foram excluídos.
        leadIds.forEach((leadId) => delete next[leadId]);
        return { ...next, ...map };
      });
    }
  };

  // Tarefas abertas (quadro de tarefas) de cada lead, para o estado do card.
  const loadLeadTasks = async (leadIds: string[]) => {
    if (isDemo) return;
    if (leadIds.length === 0) return;

    const { data, error } = await supabase.rpc('lead_open_tasks', { p_lead_ids: leadIds });
    if (error) {
      console.error('Erro ao carregar tarefas dos leads:', error);
      return;
    }

    const map: Record<string, LeadOpenTask[]> = {};
    leadIds.forEach((leadId) => { map[leadId] = []; });
    (data || []).forEach((task: { lead_id: string; due_date: string | null }) => {
      (map[task.lead_id] ??= []).push({ due_date: task.due_date });
    });
    setLeadTasksMap((previous) => ({ ...previous, ...map }));
  };

  const loadRedistributionData = async (leadIds: string[]) => {
    if (isDemo) return;
    if (leadIds.length === 0) return;

    // Buscar a redistribuição mais recente por lead
    const { data } = await supabase
      .from('lead_distribution_history')
      .select('lead_id, from_user_id, config_id, trigger_source, created_at')
      .in('lead_id', leadIds)
      .eq('is_redistribution', true)
      .order('created_at', { ascending: false });

    if (!data || data.length === 0) return;

    // Pegar apenas a entrada mais recente por lead
    const latestByLead = new Map<string, typeof data[0]>();
    data.forEach((row: any) => {
      if (!latestByLead.has(row.lead_id)) {
        latestByLead.set(row.lead_id, row);
      }
    });

    // Buscar nomes dos "from_user_id" e timeout dos configs
    const fromUserIds = [...new Set(
      [...latestByLead.values()].map((row) => row.from_user_id).filter((id): id is string => Boolean(id))
    )];
    const configIds = [...new Set(
      [...latestByLead.values()].map((row) => row.config_id).filter((id): id is string => Boolean(id))
    )];

    const [profilesRes, configsRes] = await Promise.all([
      fromUserIds.length > 0
        ? supabase.from('profiles').select('user_id, full_name').in('user_id', fromUserIds)
        : Promise.resolve({ data: [] }),
      configIds.length > 0
        ? supabase.from('lead_distribution_configs').select('id, redistribution_timeout_minutes').in('id', configIds)
        : Promise.resolve({ data: [] }),
    ]);

    const profilesById: Record<string, string> = {};
    (profilesRes.data || []).forEach((p: any) => { profilesById[p.user_id] = p.full_name || ''; });

    const configsById: Record<string, number> = {};
    (configsRes.data || []).forEach((c: any) => { configsById[c.id] = c.redistribution_timeout_minutes || 0; });

    const map: Record<string, { fromName: string; minutes: number; triggerSource: string }> = {};
    latestByLead.forEach((row, leadId) => {
      map[leadId] = {
        fromName: row.from_user_id ? (profilesById[row.from_user_id] || '') : '',
        minutes: row.config_id ? (configsById[row.config_id] || 0) : 0,
        triggerSource: (row as any).trigger_source || '',
      };
    });

    setRedistributedMap(map);
  };

  // Pré-calcular datas formatadas para evitar recálculo a cada render
  const leadsWithFormattedDates = useMemo(() => {
    return leads.map(lead => ({
      ...lead,
      formattedDate: new Date(lead.created_at).toLocaleString("pt-BR")
    }));
  }, [leads]);

  // Origens únicas dos leads carregados (para filtro dinâmico)
  const uniqueSources = useMemo(() => {
    const sources = new Set<string>();
    leads.forEach(lead => { if (lead.source) sources.add(lead.source); });
    return Array.from(sources).sort();
  }, [leads]);

  // Filtrar leads por termo de busca (nome ou fonte)
  const filteredLeads = useMemo(() => {
    let result = leadsWithFormattedDates;

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim();
      result = result.filter((lead) =>
        lead.nome_lead?.toLowerCase().includes(term) ||
        lead.email?.toLowerCase().includes(term) ||
        lead.telefone_lead?.toLowerCase().includes(term) ||
        lead.source?.toLowerCase().includes(term) ||
        getResponsibleLabel(lead).toLowerCase().includes(term)
      );
    }

    if (statusFilter !== "all") {
      if (usingCustomFunnel) {
        result = result.filter(lead => lead.funnel_stage_id === statusFilter);
      } else {
        result = result.filter(lead => (lead.stage || "NOVO_LEAD") === statusFilter);
      }
    }

    if (sourceFilter !== "all") {
      result = result.filter(lead => (lead.source || "") === sourceFilter);
    }

    if (responsibleFilter !== "all") {
      result = result.filter(lead => lead.responsavel_user_id === responsibleFilter);
    }

    // O período já é aplicado no banco (dias de Brasília), então não filtra de novo aqui.
    return result;
  }, [leadsWithFormattedDates, searchTerm, statusFilter, sourceFilter, responsibleFilter, getResponsibleLabel, usingCustomFunnel]);

  // Etapas finais (ganho, perdido, descartado) não cobram tarefa.
  const finalStageIds = useMemo(() => new Set(
    stages
      .filter((stage: any) => stage.stageData?.is_final || ['won', 'lost', 'discarded'].includes(stage.stageData?.stage_type))
      .map((stage) => stage.id)
  ), [stages]);

  // Totais do período no banco (independentes da paginação): quantidade, valor e estados de atenção.
  const periodSummaryQuery = useQuery({
    queryKey: ['pipeline-period-summary', organizationId, user?.id, selectedFunnelId, canViewOrganizationLeads,
      responsibleFilter, isDemo, dateRange.from?.getTime() ?? null, dateRange.to?.getTime() ?? null, teamMemberIds.join(',')],
    queryFn: async () => {
      if (!organizationId || !user?.id) return null;
      const funnelResult = cachedFunnelResult as any;
      const isCustom = funnelResult?.isCustom ?? false;
      const funnel = selectedFunnelId
        ? funnelResult?.allFunnels?.find((f: any) => f.id === selectedFunnelId) ?? funnelResult?.funnel
        : funnelResult?.funnel;
      const customStages: any[] = isCustom && funnel?.stages?.length ? funnel.stages : [];
      const finalIds = new Set(
        customStages
          .filter((s: any) => s.is_final || ['won', 'lost', 'discarded'].includes(s.stage_type))
          .map((s: any) => s.id),
      );
      const customStageIds = customStages.map((s: any) => s.id);

      const rows: any[] = [];
      const PAGE = 1000;
      for (let from = 0; ; from += PAGE) {
        let q: any = supabase
          .from('leads')
          .select('id, funnel_stage_id, stage, aguardando_resposta_desde, valor')
          .eq('organization_id', organizationId);
        if (!canViewOrganizationLeads) {
          if (permissions.canViewTeamLeads && teamMemberIds.length > 0) q = q.in('responsavel_user_id', teamMemberIds);
          else q = q.eq('responsavel_user_id', user.id);
        }
        if (responsibleFilter !== 'all') q = q.eq('responsavel_user_id', responsibleFilter);
        if (isCustom && funnel) q = q.eq('funnel_id', funnel.id).in('funnel_stage_id', customStageIds);
        else q = q.is('funnel_id', null).in('stage', DEFAULT_STAGES.map((s) => s.id));
        q = applyCreatedAtRange(q, dateRange);
        const { data, error } = await q.order('id', { ascending: true }).range(from, from + PAGE - 1);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < PAGE) break;
      }

      const taskMap: Record<string, LeadOpenTask[]> = {};
      const ids = rows.map((r) => r.id);
      for (let i = 0; i < ids.length; i += 500) {
        const { data, error } = await supabase.rpc('lead_open_tasks', { p_lead_ids: ids.slice(i, i + 500) });
        if (error) throw error;
        for (const t of (data || []) as any[]) (taskMap[t.lead_id] ??= []).push({ due_date: t.due_date });
      }

      const now = new Date();
      const counts: Record<AttentionFilter, number> = { needs_reply: 0, overdue: 0, today: 0, no_task: 0 };
      let value = 0;
      for (const r of rows) {
        value += Number(r.valor) || 0;
        const stageId = isCustom ? r.funnel_stage_id : (r.stage || 'NOVO');
        const kind = getLeadAttention({
          waitingSince: r.aguardando_resposta_desde,
          openTasks: taskMap[r.id],
          isFinalStage: stageId ? finalIds.has(stageId) : false,
          now,
        }).kind;
        if (kind !== 'normal') counts[kind as AttentionFilter] += 1;
      }
      return { total: rows.length, value, counts };
    },
    enabled: !isDemo && !!organizationId && !!user?.id && !permissions.loading && isReady && !!cachedFunnelResult,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Estado de atenção de cada lead: responder > tarefa atrasada > tarefa hoje > sem tarefa.
  const attentionMap = useMemo(() => {
    const map: Record<string, LeadAttentionResult> = {};
    for (const lead of filteredLeads) {
      const stageId = usingCustomFunnel ? lead.funnel_stage_id : (lead.stage || "NOVO");
      map[lead.id] = getLeadAttention({
        waitingSince: lead.aguardando_resposta_desde,
        openTasks: leadTasksMap[lead.id],
        isFinalStage: stageId ? finalStageIds.has(stageId) : false,
        now: attentionNow,
      });
    }
    return map;
  }, [filteredLeads, leadTasksMap, finalStageIds, usingCustomFunnel, attentionNow]);

  // Memoizar leads por stage para evitar recálculo constante
  const leadsByStage = useMemo(() => {
    const map = new Map<string, Lead[]>(stages.map((stage) => [stage.id, []]));

    for (const lead of filteredLeads) {
      if (attentionFilter && attentionMap[lead.id]?.kind !== attentionFilter) continue;
      const stageId = usingCustomFunnel
        ? lead.funnel_stage_id
        : (lead.stage || "NOVO");
      if (stageId) map.get(stageId)?.push(lead);
    }

    // A primeira etapa recebe os leads recém-chegados; mantenha-os no topo.
    const firstStageId = stages[0]?.id;
    for (const [stageId, stageLeads] of map.entries()) {
      if (stageId === firstStageId) {
        stageLeads.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      } else {
        stageLeads.sort((a, b) => (a.position || 0) - (b.position || 0));
      }
    }

      // A primeira etapa recebe os leads recém-chegados; mantenha-os no topo,
      // independentemente de posições legadas ou de duplicidades de posição.

    return map;
  }, [filteredLeads, stages, usingCustomFunnel, attentionFilter, attentionMap]);

  // Quantos leads carregados estão em cada estado, para os chips de filtro.
  const attentionCounts = useMemo(() => {
    const counts: Record<AttentionFilter, number> = { needs_reply: 0, overdue: 0, today: 0, no_task: 0 };
    for (const result of Object.values(attentionMap)) {
      if (result.kind !== 'normal') counts[result.kind] += 1;
    }
    return counts;
  }, [attentionMap]);
  // Filtros feitos na tela (busca, etapa de status, origem) só valem para os leads carregados.
  const hasClientFilters = !!searchTerm.trim() || statusFilter !== 'all' || sourceFilter !== 'all';
  // Chips: sem filtros de tela, o número vem do período no banco.
  const displayedAttentionCounts = !hasClientFilters && periodSummaryQuery.data
    ? periodSummaryQuery.data.counts
    : attentionCounts;

  // Lead repetido: o sistema reaproveita o lead existente (mesma regra de telefone/e-mail) e conta
  // cada nova entrada em duplicate_attempts_count. Marca o lead que recebeu a repetição.
  // Também marca leads que já estão no sistema com o mesmo telefone (mesma regra do servidor).
  const duplicateLeadIds = useMemo(() => {
    const repeatedPhone = findRepeatedPhoneLeadIds(leads);
    return new Set(
      filteredLeads
        .filter((lead) =>
          (lead.duplicate_attempts_count ?? 0) > 0 ||
          isLeadDuplicateRecord(lead.additional_data) ||
          repeatedPhone.has(lead.id),
        )
        .map((lead) => lead.id),
    );
  }, [leads, filteredLeads]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    pauseRealtimeRef.current = true;
    setActiveId(event.active.id as string);
  }, []);

  const handleDragCancel = useCallback(() => {
    pauseRealtimeRef.current = false;
    setActiveId(null);
  }, []);

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    pauseRealtimeRef.current = false;
    setActiveId(null);

    if (!over) {
      return;
    }

    const leadId = active.id as string;
    const overId = over.id as string;

    const activeLead = leads.find((l) => l.id === leadId);
    if (!activeLead) return;

    // Verificar permissão de mover leads no pipeline
    // Membros podem mover leads atribuídos a eles, leads de membros da sua equipe (líder), ou se tiverem permissão geral
    const isLeadAssignedToUser = activeLead.responsavel_user_id === user?.id;
    const isLeadFromTeamMember = permissions.canViewTeamLeads && teamMemberIds.includes(activeLead.responsavel_user_id || '');
    if (permissions.role === 'member' && !permissions.canMoveLeadsPipeline && !isLeadAssignedToUser && !isLeadFromTeamMember) {
      toast.error("Você só pode mover leads atribuídos a você ou à sua equipe. Peça acesso ao administrador para mover outros leads.");
      return;
    }

    // Determinar o stage de destino - usar campo correto baseado no tipo de funil
    const isDroppedOverStage = stages.some((s) => s.id === overId);
    const overLead = leads.find((l) => l.id === overId);

    // Obter stage atual do lead baseado no tipo de funil
    const activeStage = usingCustomFunnel
      ? (activeLead.funnel_stage_id || stages[0]?.id)
      : (activeLead.stage || "NOVO");

    // Determinar stage de destino baseado no tipo de funil
    const targetStage = isDroppedOverStage
      ? overId
      : usingCustomFunnel
        ? (overLead?.funnel_stage_id || activeStage)
        : (overLead?.stage || activeStage);

    // Se for dropado no mesmo lugar, não fazer nada
    if (targetStage === activeStage && (isDroppedOverStage || leadId === overId)) {
      return;
    }

    // Verificar se o stage de destino é um stage de ganho (won)
    const targetStageData = stages.find(s => s.id === targetStage);
    if (targetStageData?.stageData?.stage_type === 'won' && activeStage !== targetStage) {
      // Verificar se o lead tem valor definido (no consórcio o crédito vem da cota registrada)
      if (!isConsorcio && (!activeLead.valor || activeLead.valor <= 0)) {
        toast.error("Este lead não tem valor definido. Adicione um valor antes de confirmar a venda.");
        return;
      }

      // Mostrar dialog de confirmação
      setWonConfirmation({
        show: true,
        lead: activeLead,
        targetStage,
        event,
      });
      return;
    }

    // Processar movimentação normal
    await processLeadMove(event, leadId, overId, activeLead, targetStage, activeStage, isDroppedOverStage, overLead);
  }, [leads, stages, user?.id, usingCustomFunnel, activeFunnel, permissions.role, permissions.canMoveLeadsPipeline, permissions.canViewTeamLeads, teamMemberIds, isConsorcio]);

  const processLeadMove = async (
    event: DragEndEvent,
    leadId: string,
    overId: string,
    activeLead: Lead,
    targetStage: string,
    activeStage: string,
    isDroppedOverStage: boolean,
    overLead?: Lead
  ) => {

    try {
      if (isDroppedOverStage) {
        // Dropado diretamente em uma coluna
        const targetStageLeads = leadsByStage.get(targetStage) || [];
        const newPosition = targetStageLeads.length;

        // Atualizar estado local
        setLeads((prev) =>
          prev.map((l) =>
            l.id === leadId
              ? usingCustomFunnel
                ? { ...l, funnel_stage_id: targetStage, position: newPosition }
                : { ...l, stage: targetStage, position: newPosition }
              : l
          )
        );

        // Atualizar no banco
        const updateData: any = usingCustomFunnel
          ? { funnel_stage_id: targetStage, position: newPosition }
          : { stage: targetStage, position: newPosition };

        // Se for won stage, adicionar data_conclusao
        const targetStageData = stages.find(s => s.id === targetStage);
        if (targetStageData?.stageData?.stage_type === 'won') {
          updateData.data_conclusao = new Date().toISOString();
        }

        const { error } = await supabase
          .from("leads")
          .update(updateData)
          .eq("id", leadId);

        if (error) throw error;

        // Ações da etapa rodam no servidor (trigger + process-stage-actions).
        toast.success("Lead movido.");

      } else if (overLead) {
        // Dropado sobre outro lead
        if (targetStage === activeStage) {
          // Reordenando dentro da mesma coluna
          const stageLeads = leadsByStage.get(activeStage) || [];
          const oldIndex = stageLeads.findIndex((l) => l.id === leadId);
          const newIndex = stageLeads.findIndex((l) => l.id === overId);

          if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) {
            return;
          }

          // Reordenar array - simplificado para manter TODOS os campos
          const reorderedLeads = arrayMove(stageLeads, oldIndex, newIndex);
          const reorderedWithPositions = reorderedLeads.map((lead, index) => ({
            ...lead,
            position: index,
          }));

          // Atualizar estado local
          setLeads((prev) =>
            prev.map((lead) => {
              const reordered = reorderedWithPositions.find((l) => l.id === lead.id);
              return reordered || lead;
            })
          );

          // Atualizar posições no banco
          await Promise.all(
            reorderedWithPositions.map((lead) =>
              supabase
                .from("leads")
                .update({ position: lead.position })
                .eq("id", lead.id)
            )
          );

          // Não executar ações automáticas ao reordenar na mesma coluna
          toast.success("Lead reordenado.");

        } else {
          // Movendo para outra coluna e posicionando sobre outro lead
          const activeStageLeads = leadsByStage.get(activeStage) || [];
          const targetStageLeads = leadsByStage.get(targetStage) || [];

          const newIndex = targetStageLeads.findIndex((l) => l.id === overId);

          if (newIndex === -1) return;

          // Verificar se é etapa won para adicionar data_conclusao
          const targetStageData = stages.find(s => s.id === targetStage);
          const isWonStage = targetStageData?.stageData?.stage_type === 'won';

          // Remover da coluna antiga e recalcular posições (atualizar campo correto)
          const updatedActiveStage = activeStageLeads
            .filter((l) => l.id !== leadId)
            .map((lead, index) => usingCustomFunnel
              ? { ...lead, position: index }
              : { ...lead, position: index }
            );

          // Adicionar na nova coluna na posição correta
          const updatedTargetStage = [...targetStageLeads];
          const leadToMove = usingCustomFunnel
            ? { ...activeLead, funnel_stage_id: targetStage }
            : { ...activeLead, stage: targetStage };
          updatedTargetStage.splice(newIndex, 0, leadToMove);
          const updatedTargetWithPositions = updatedTargetStage.map((lead, index) =>
            usingCustomFunnel
              ? { ...lead, position: index, funnel_stage_id: targetStage }
              : { ...lead, position: index, stage: targetStage }
          );

          // Combinar todos os leads - filtrar por campo correto
          setLeads((prev) => {
            const otherStageLeads = prev.filter((l) => {
              const leadStage = usingCustomFunnel ? l.funnel_stage_id : (l.stage || "NOVO");
              return leadStage !== activeStage && leadStage !== targetStage;
            });
            return [...otherStageLeads, ...updatedActiveStage, ...updatedTargetWithPositions];
          });

          // Atualizar no banco
          const updates = [
            ...updatedActiveStage.map((lead) =>
              supabase.from("leads").update({ position: lead.position }).eq("id", lead.id)
            ),
            ...updatedTargetWithPositions.map((lead) => {
              const updateData: any = usingCustomFunnel
                ? { position: lead.position, funnel_stage_id: lead.funnel_stage_id }
                : { position: lead.position, stage: lead.stage };

              // Adicionar data_conclusao se for won stage e for o lead sendo movido
              if (isWonStage && lead.id === leadId) {
                updateData.data_conclusao = new Date().toISOString();
              }

              return supabase.from("leads").update(updateData).eq("id", lead.id);
            }),
          ];

          await Promise.all(updates);

          toast.success("Lead movido.");
        }
      }
    } catch (error) {
      console.error("Erro ao atualizar lead:", error);
      toast.error("Não foi possível mover o lead. Tente novamente.");
      // Recarregar em caso de erro
      loadLeads(undefined, false);
    }
  };

  const handleDeleteLead = async (lead: Lead) => {
    setLeadToDelete(lead);
  };

  const confirmDeleteLead = async () => {
    if (!leadToDelete) return;
    try {
      const { error } = await supabase
        .from('leads')
        .delete()
        .eq('id', leadToDelete.id);

      if (error) {
        toast.error('Não foi possível excluir o lead. Tente novamente.');
        return;
      }

      setLeads(prev => prev.filter(l => l.id !== leadToDelete.id));
      toast.success(`Lead "${leadToDelete.nome_lead}" excluído.`);
    } catch (err) {
      toast.error('Não foi possível excluir o lead. Tente novamente.');
    } finally {
      setLeadToDelete(null);
    }
  };

  // ========== BULK ACTIONS (Lista) ==========

  const handleSelectByStage = useCallback((stageId: string) => {
    // Mesma logica de leadsByStage (linha ~1150) — `usingCustomFunnel`
    // determina qual coluna usar. Misturar os dois com `||` quebra em casos
    // onde o lead tem ambos os campos populados (UUID em funnel_stage_id
    // mas slug legacy em stage).
    const ids = filteredLeads
      .filter(l => usingCustomFunnel
        ? l.funnel_stage_id === stageId
        : (l.stage || 'NOVO') === stageId
      )
      .map(l => l.id);
    if (ids.length === 0) {
      toast.info('Nenhum lead nesta etapa.');
      return;
    }
    setSelectedLeadIds(prev => {
      const next = new Set(prev);
      ids.forEach(id => next.add(id));
      return next;
    });
    toast.success(`${ids.length} ${ids.length === 1 ? 'lead adicionado' : 'leads adicionados'} à seleção.`);
  }, [filteredLeads, usingCustomFunnel]);

  const handleBulkMoveStage = useCallback(async (stageId: string) => {
    const ids = Array.from(selectedLeadIds);
    if (ids.length === 0) return;
    try {
      const { error } = await supabase
        .from('leads')
        .update({ funnel_stage_id: stageId, stage: stageId })
        .in('id', ids);
      if (error) {
        console.error('[handleBulkMoveStage]', error);
        toast.error('Não foi possível mover os leads. Tente novamente.');
        return;
      }
      setLeads(prev => prev.map(l =>
        selectedLeadIds.has(l.id) ? { ...l, funnel_stage_id: stageId, stage: stageId } : l
      ));
      toast.success(`${ids.length} ${ids.length === 1 ? 'lead movido' : 'leads movidos'}.`);
      setSelectedLeadIds(new Set());
    } catch (err: any) {
      console.error('[handleBulkMoveStage]', err);
      toast.error('Não foi possível mover os leads. Tente novamente.');
    }
  }, [selectedLeadIds]);

  const handleBulkAssign = useCallback(async (userId: string) => {
    const ids = Array.from(selectedLeadIds);
    if (ids.length === 0) return;
    try {
      // Zerar responsavel (texto) para o trigger sync_responsavel_user_id repopular
      const { error } = await supabase
        .from('leads')
        .update({ responsavel_user_id: userId, responsavel: null })
        .in('id', ids);
      if (error) {
        console.error('[handleBulkAssign]', error);
        toast.error('Não foi possível atribuir os leads. Tente novamente.');
        return;
      }
      toast.success(`${ids.length} ${ids.length === 1 ? 'lead atribuído' : 'leads atribuídos'}.`);
      setSelectedLeadIds(new Set());
      // Forçar refetch para ver o nome novo do responsável (trigger atualizou no banco)
      queryClient.invalidateQueries({ queryKey: ['pipeline-leads'] });
    } catch (err: any) {
      console.error('[handleBulkAssign]', err);
      toast.error('Não foi possível atribuir os leads. Tente novamente.');
    }
  }, [selectedLeadIds, queryClient]);

  const handleBulkAddNote = useCallback(async (content: string) => {
    const ids = Array.from(selectedLeadIds);
    if (ids.length === 0 || !user?.id) return;
    try {
      const rows = ids.map(lead_id => ({
        lead_id,
        user_id: user.id,
        activity_type: 'note',
        content,
      }));
      const { error } = await supabase.from('lead_activities').insert(rows);
      if (error) {
        console.error('[handleBulkAddNote]', error);
        toast.error('Não foi possível adicionar a nota. Tente novamente.');
        return;
      }
      toast.success(ids.length === 1 ? 'Nota adicionada em 1 lead.' : `Nota adicionada em ${ids.length} leads.`);
      setSelectedLeadIds(new Set());
    } catch (err: any) {
      console.error('[handleBulkAddNote]', err);
      toast.error('Não foi possível adicionar a nota. Tente novamente.');
    }
  }, [selectedLeadIds, user?.id]);

  const handleBulkDelete = useCallback(async () => {
    const ids = Array.from(selectedLeadIds);
    if (ids.length === 0) return;
    try {
      const { error } = await supabase.from('leads').delete().in('id', ids);
      if (error) {
        console.error('[handleBulkDelete]', error);
        toast.error('Não foi possível excluir os leads. Tente novamente.');
        return;
      }
      setLeads(prev => prev.filter(l => !selectedLeadIds.has(l.id)));
      toast.success(`${ids.length} ${ids.length === 1 ? 'lead excluído' : 'leads excluídos'}.`);
      setSelectedLeadIds(new Set());
    } catch (err: any) {
      console.error('[handleBulkDelete]', err);
      toast.error('Não foi possível excluir os leads. Tente novamente.');
    }
  }, [selectedLeadIds]);

  const handleWonConfirmation = async (confirmed: boolean) => {
    if (!confirmed || !wonConfirmation.lead || !wonConfirmation.event) {
      setWonConfirmation({ show: false, lead: null, targetStage: '', event: null });
      return;
    }

    const { lead, targetStage, event } = wonConfirmation;
    const { active, over } = event;

    if (!over) return;

    const leadId = active.id as string;
    const overId = over.id as string;
    const isDroppedOverStage = stages.some((s) => s.id === overId);
    const overLead = leads.find((l) => l.id === overId);

    // Usar campo correto baseado no tipo de funil
    const activeStage = usingCustomFunnel
      ? (lead.funnel_stage_id || stages[0]?.id)
      : (lead.stage || "NOVO");

    // Fechar o dialog
    setWonConfirmation({ show: false, lead: null, targetStage: '', event: null });

    // Processar a movimentação
    await processLeadMove(event, leadId, overId, lead, targetStage, activeStage, isDroppedOverStage, overLead);
  };

  const handleEditLead = useCallback((lead: Lead) => {
    setEditingLead(lead);
  }, []);

  const handleViewDetails = useCallback((lead: Lead) => {
    setDetailsLeadId(lead.id);
    setDetailsLeadName(lead.nome_lead || 'Sem nome');
  }, []);

  // Mover lead via mobile (sem drag-and-drop)
  const handleMobileLeadMove = useCallback(async (leadId: string, targetStageId: string) => {
    const activeLead = leads.find(l => l.id === leadId);
    if (!activeLead) return;

    const currentStage = usingCustomFunnel
      ? (activeLead.funnel_stage_id || stages[0]?.id)
      : (activeLead.stage || 'NOVO_LEAD');

    if (currentStage === targetStageId) return;

    // Verificar permissão
    const isLeadAssignedToUser = activeLead.responsavel_user_id === user?.id;
    const isLeadFromTeamMember = permissions.canViewTeamLeads && teamMemberIds.includes(activeLead.responsavel_user_id || '');
    if (permissions.role === 'member' && !permissions.canMoveLeadsPipeline && !isLeadAssignedToUser && !isLeadFromTeamMember) {
      toast.error("Você só pode mover leads atribuídos a você.");
      return;
    }

    // Verificar se é etapa won
    const targetStageData = stages.find(s => s.id === targetStageId);
    if (targetStageData?.stageData?.stage_type === 'won') {
      if (!isConsorcio && (!activeLead.valor || activeLead.valor <= 0)) {
        toast.error('Este lead não tem valor definido. Adicione um valor antes de confirmar a venda.');
        return;
      }
      const syntheticEvent = {
        active: { id: leadId },
        over: { id: targetStageId },
      } as unknown as DragEndEvent;
      setWonConfirmation({ show: true, lead: activeLead, targetStage: targetStageId, event: syntheticEvent });
      return;
    }

    try {
      const updateData: any = usingCustomFunnel
        ? { funnel_stage_id: targetStageId }
        : { stage: targetStageId };

      setLeads(prev => prev.map(l =>
        l.id === leadId
          ? usingCustomFunnel
            ? { ...l, funnel_stage_id: targetStageId }
            : { ...l, stage: targetStageId }
          : l
      ));

      const { error } = await supabase.from('leads').update(updateData).eq('id', leadId);
      if (error) throw error;

      toast.success(`Lead movido para ${targetStageData?.title || 'a próxima etapa'}.`);
    } catch (err) {
      console.error('Erro ao mover lead:', err);
      toast.error('Não foi possível mover o lead. Tente novamente.');
      loadLeads(undefined, false);
    }
  }, [leads, stages, usingCustomFunnel, user?.id, permissions, teamMemberIds, isConsorcio]);

  // Handler otimizado para mudança de aba com transição suave
  const handleTabChange = useCallback((value: string) => {
    setIsTabTransitioning(true);
    setSelectedFunnelId(value);
  }, []);

  const activeLead = useMemo(() =>
    leads.find((lead) => lead.id === activeId),
    [leads, activeId]
  );
  const isDraggingActive = activeId !== null;

  // Guard: Aguardar inicialização completa (auth + org)
  if (!isReady || !organizationId) {
    return <LoadingAnimation text="Carregando funil..." />;
  }

  // Guard: membros com cargo personalizado que não têm permissão para ver o pipeline
  if (!permissions.loading && permissions.role === 'member' && permissions.customRoleId !== null && !permissions.canViewPipeline) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] text-center px-4">
        <Shield className="h-16 w-16 text-muted-foreground/50 mb-4" />
        <h2 className="text-xl font-semibold">Acesso restrito</h2>
        <p className="text-muted-foreground max-w-md">
          Você não tem permissão para ver o funil de vendas.
          Peça acesso ao administrador da organização.
        </p>
      </div>
    );
  }

  if (initialLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-32" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {stages.map((stage) => (
            <div key={stage.id} className="space-y-4">
              <Skeleton className="h-12 w-full" />
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-32 w-full" />
              ))}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Resumo do cabeçalho (DESIGN.md: o número que importa no topo da página).
  // Sem filtros de busca/status/origem (feitos na tela), o total vem do banco: já respeita período e responsável.
  let summaryLeadCount = 0;
  let summaryTotalValue = 0;
  if (!hasClientFilters && periodSummaryQuery.data) {
    summaryLeadCount = periodSummaryQuery.data.total;
    summaryTotalValue = periodSummaryQuery.data.value;
  } else {
    for (const stageLeads of leadsByStage.values()) {
      summaryLeadCount += stageLeads.length;
      for (const lead of stageLeads) summaryTotalValue += Number(lead.valor) || 0;
    }
  }

  return (
    <>
      {/* Header Section - Always Visible */}
      <div className="flex flex-col h-full px-3 pt-2 pb-2 sm:px-5 sm:pt-4">
        <div className="space-y-3 flex-shrink-0 mb-3">
          {/* Linha 1: Título + Ações */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.01em] text-foreground truncate">
                Funil de vendas
              </h1>
              <p className="text-xs sm:text-[13px] text-muted-foreground tabular-nums">
                {summaryLeadCount} {summaryLeadCount === 1 ? "lead" : "leads"}
                {summaryTotalValue > 0 && <> · {formatBRLCompact(summaryTotalValue)} {segmentTerms.pipelineTotalSuffix}</>}
              </p>
            </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
              {/* View Mode Toggle */}
              <div className="flex items-center gap-0.5 rounded-md border bg-card p-0.5">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={viewMode === 'kanban'}
                  className={cn(
                    "h-7 rounded px-2.5 text-[13px] text-muted-foreground",
                    viewMode === 'kanban' && "bg-accent text-foreground"
                  )}
                  onClick={() => setViewMode('kanban')}
                >
                  <LayoutGrid className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Quadro</span>
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-pressed={viewMode === 'list'}
                  className={cn(
                    "h-7 rounded px-2.5 text-[13px] text-muted-foreground",
                    viewMode === 'list' && "bg-accent text-foreground"
                  )}
                  onClick={() => setViewMode('list')}
                >
                  <List className="h-4 w-4 sm:mr-1" />
                  <span className="hidden sm:inline">Lista</span>
                </Button>
              </div>

              {isMobile ? (
                <>
                  {/* Mobile: Menu overflow para ações secundárias */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="h-9 w-9 p-0">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={handleExportCSV}>
                        <Upload className="h-4 w-4 mr-2" />
                        Exportar
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setExportStageId(null); setShowExportStageDialog(true); }}>
                        <Upload className="h-4 w-4 mr-2" />
                        Exportar etapa
                      </DropdownMenuItem>
                      {canViewOrganizationLeads && (
                        <DropdownMenuItem onClick={() => setShowImportModal(true)}>
                          <Download className="h-4 w-4 mr-2" />
                          Importar
                        </DropdownMenuItem>
                      )}
                      {(permissions.role === "owner" || permissions.role === "admin") && (
                        <DropdownMenuItem onClick={() => navigate("/funnel-builder")}>
                          <Settings2 className="h-4 w-4 mr-2" />
                          Gerenciar funis
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {/* No celular, adicionar lead fica no botão flutuante (DESIGN.md). */}
                  {permissions.canCreateLeads && (
                    <Button
                      className="fixed right-4 z-40 h-14 w-14 rounded-full p-0 shadow-[0_8px_24px_hsl(var(--primary)/0.3)] [&_svg]:size-6"
                      style={{ bottom: "calc(4.75rem + env(safe-area-inset-bottom, 0px))" }}
                      onClick={() => setShowAddModal(true)}
                      aria-label="Adicionar lead"
                    >
                      <Plus />
                    </Button>
                  )}
                </>
              ) : (
                <>
                  {/* Ações secundárias num só menu; o botão vermelho fica sozinho (DESIGN.md). */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm" className="h-8 px-3">
                        <MoreHorizontal className="h-4 w-4" />
                        Mais
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {(permissions.role === "owner" || permissions.role === "admin") && (
                        <DropdownMenuItem onClick={() => navigate("/funnel-builder")}>
                          <Settings2 className="h-4 w-4 mr-2" />
                          Gerenciar funis
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem onClick={handleExportCSV}>
                        <Upload className="h-4 w-4 mr-2" />
                        Exportar
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => { setExportStageId(null); setShowExportStageDialog(true); }}>
                        <Upload className="h-4 w-4 mr-2" />
                        Exportar etapa
                      </DropdownMenuItem>
                      {canViewOrganizationLeads && (
                        <DropdownMenuItem onClick={() => setShowImportModal(true)}>
                          <Download className="h-4 w-4 mr-2" />
                          Importar
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {permissions.canCreateLeads && (
                    <Button size="sm" className="h-8 px-3" onClick={() => setShowAddModal(true)}>
                      <Plus className="h-4 w-4" />
                      Adicionar lead
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Linha 2: Busca + Filtros */}
          {isMobile ? (
            /* Mobile: busca + botão filtros */
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Buscar leads"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 h-9 pr-8 text-sm"
                />
                {searchTerm && (
                  <button
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 flex items-center justify-center rounded-full bg-muted text-muted-foreground active:bg-muted/80"
                    onClick={() => setSearchTerm('')}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className={cn("h-9 px-2.5 flex-shrink-0", (statusFilter !== 'all' || sourceFilter !== 'all' || responsibleFilter !== 'all' || dateRange.from || dateRange.to) && "border-primary text-primary")}
                onClick={() => setShowFilterSheet(true)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="sr-only sm:not-sr-only sm:ml-1">Filtros</span>
                {(statusFilter !== 'all' || sourceFilter !== 'all' || responsibleFilter !== 'all' || dateRange.from || dateRange.to) && (
                  <span className="ml-1 h-4 w-4 rounded-full bg-primary text-primary-foreground text-[10px] flex items-center justify-center">
                    {[statusFilter !== 'all', sourceFilter !== 'all', responsibleFilter !== 'all', !!dateRange.from, !!dateRange.to].filter(Boolean).length}
                  </span>
                )}
              </Button>
            </div>
          ) : (
            /* Desktop: busca + filtros inline */
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="relative flex-1 min-w-[140px] sm:min-w-[180px] max-w-full sm:max-w-xs">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nome ou e-mail"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-8 h-8"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-auto gap-2 bg-card text-[13px]">
                  <SelectValue placeholder="Etapa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as etapas</SelectItem>
                  {stages.map(stage => (
                    <SelectItem key={stage.id} value={stage.id}>{stage.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sourceFilter} onValueChange={setSourceFilter}>
                <SelectTrigger className="h-8 w-auto gap-2 bg-card text-[13px]">
                  <SelectValue placeholder="Origem" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as origens</SelectItem>
                  {uniqueSources.map(source => (
                    <SelectItem key={source} value={source}>{source}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={responsibleFilter} onValueChange={setResponsibleFilter}>
                <SelectTrigger className="h-8 w-auto gap-2 bg-card text-[13px]">
                  <SelectValue placeholder="Responsável" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os responsáveis</SelectItem>
                  {colaboradores.map(c => (
                    <SelectItem key={c.user_id} value={c.user_id}>
                      {c.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn("h-8 text-sm", (dateRange.from || dateRange.to) && "border-primary text-primary")}
                  >
                    <CalendarIcon className="h-4 w-4 mr-2" />
                    {dateRange.from && dateRange.to
                      ? `${format(dateRange.from, "dd/MM", { locale: ptBR })} - ${format(dateRange.to, "dd/MM", { locale: ptBR })}`
                      : "Período"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <div className="flex flex-col gap-1 p-2 border-b">
                    <Button variant="ghost" size="sm" className="justify-start text-xs"
                      onClick={() => setDateRange({ from: subDays(new Date(), 7), to: new Date() })}>
                      Últimos 7 dias
                    </Button>
                    <Button variant="ghost" size="sm" className="justify-start text-xs"
                      onClick={() => setDateRange({ from: subDays(new Date(), 30), to: new Date() })}>
                      Últimos 30 dias
                    </Button>
                    <Button variant="ghost" size="sm" className="justify-start text-xs"
                      onClick={() => setDateRange({ from: undefined, to: undefined })}>
                      Limpar filtro
                    </Button>
                  </div>
                  <Calendar
                    mode="range"
                    selected={{ from: dateRange.from, to: dateRange.to }}
                    onSelect={(range) => setDateRange({ from: range?.from, to: range?.to })}
                    numberOfMonths={1}
                    locale={ptBR}
                  />
                </PopoverContent>
              </Popover>
            </div>
          )}

          {/* Linha 3: estado de atenção dos leads carregados */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide" role="group" aria-label="Filtrar por atenção">
            {ATTENTION_FILTERS.map((filter) => {
              const active = attentionFilter === filter.kind;
              const count = displayedAttentionCounts[filter.kind];
              // Responder usa a cor de atenção e Atrasadas a de erro; as outras ficam neutras.
              const tone =
                count > 0 && filter.kind === 'needs_reply'
                  ? "border-transparent bg-warning-tint text-warning hover:bg-warning-tint hover:text-warning"
                  : count > 0 && filter.kind === 'overdue'
                  ? "border-transparent bg-destructive-tint text-destructive hover:bg-destructive-tint hover:text-destructive"
                  : "text-foreground/80";
              return (
                <Button
                  key={filter.kind}
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-pressed={active}
                  className={cn(
                    "h-7 shrink-0 gap-1.5 rounded-full px-3 text-xs font-semibold",
                    active ? "border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background" : tone
                  )}
                  onClick={() => setAttentionFilter(active ? null : filter.kind)}
                >
                  {filter.label}
                  <span className={cn("tabular-nums", active ? "opacity-80" : "opacity-75")}>
                    {count}
                  </span>
                </Button>
              );
            })}
            {attentionFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 shrink-0 px-2 text-xs"
                onClick={() => setAttentionFilter(null)}
              >
                Limpar
              </Button>
            )}
          </div>
        </div>

        {/* View Mode Content */}
        <div className="flex-1 min-h-0 flex flex-col">
        {viewMode === 'list' ? (
          isMobile ? (
            /* Mobile List View - cards verticais */
            <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5" style={{ WebkitOverflowScrolling: 'touch' }}>
              {selectedLeadIds.size > 0 && (
                <div className="bg-primary/10 dark:bg-primary/20 border border-primary/20 dark:border-primary/30 rounded-lg p-2.5 flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-primary">
                    {selectedLeadIds.size} {selectedLeadIds.size === 1 ? 'selecionado' : 'selecionados'}
                  </span>
                  <div className="flex items-center gap-1 ml-auto flex-wrap">
                    {/* Selecionar por etapa */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm" className="h-8 w-8 p-0" title="Selecionar por etapa">
                          <Filter className="h-3.5 w-3.5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="max-h-64 overflow-y-auto">
                        {stages.map(s => (
                          <DropdownMenuItem key={s.id} onClick={() => handleSelectByStage(s.id)}>
                            {s.title}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>

                    {permissions.canMoveLeadsPipeline && (
                      <Button variant="outline" size="sm" className="h-8 w-8 p-0" title="Mover etapa"
                        onClick={() => setBulkMoveStageOpen(true)}>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}

                    {permissions.canAssignLeads && (
                      <Button variant="outline" size="sm" className="h-8 w-8 p-0" title="Atribuir"
                        onClick={() => setBulkAssignOpen(true)}>
                        <UserCog className="h-3.5 w-3.5" />
                      </Button>
                    )}

                    <Button variant="outline" size="sm" className="h-8 w-8 p-0" title="Adicionar nota"
                      onClick={() => setBulkAddNoteOpen(true)}>
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                    </Button>

                    {permissions.canDeleteLeads && (
                      <Button variant="destructive" size="sm" className="h-8 w-8 p-0" title="Excluir"
                        onClick={() => setBulkDeleteOpen(true)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}

                    <Button variant="ghost" size="sm" className="h-8 px-2 text-xs"
                      onClick={() => setSelectedLeadIds(new Set())}>
                      Limpar
                    </Button>
                  </div>
                </div>
              )}
              {filteredLeads.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Users className="h-12 w-12 mb-4 opacity-50" />
                  <p className="text-lg font-medium">Nenhum lead neste filtro.</p>
                  <p className="text-sm">Ajuste os filtros ou adicione um lead.</p>
                </div>
              ) : (
                filteredLeads.map((lead) => {
                  const isSelected = selectedLeadIds.has(lead.id);
                  const stage = stages.find(s => s.id === (lead.funnel_stage_id || lead.stage));
                  const responsible = lead.responsavel_user_id ? profilesMap[lead.responsavel_user_id] : null;
                  return (
                    <div
                      key={lead.id}
                      className={cn(
                        "flex items-center gap-2.5 p-2.5 border rounded-lg bg-card cursor-pointer active:scale-[0.99] transition-transform",
                        isSelected && "border-primary bg-primary/5"
                      )}
                      onClick={() => {
                        setDetailsLeadId(lead.id);
                        setDetailsLeadName(lead.nome_lead || 'Sem nome');
                      }}
                    >
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(checked) => {
                          setSelectedLeadIds(prev => {
                            const next = new Set(prev);
                            if (checked) next.add(lead.id);
                            else next.delete(lead.id);
                            return next;
                          });
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-medium text-sm truncate">{lead.nome_lead || 'Sem nome'}</span>
                          {duplicateLeadIds.has(lead.id) && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-px text-[9px] font-medium text-amber-700 flex-shrink-0"
                              title="Novo registro criado para um lead que já existia no CRM"
                            >
                              <Copy className="h-2.5 w-2.5" />
                              Duplicado
                            </span>
                          )}
                          {lead.valor && (
                            <span className="text-xs font-medium text-green-600 dark:text-green-400 flex-shrink-0">
                              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(lead.valor)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          {lead.telefone_lead && (
                            <span className="text-[11px] text-muted-foreground truncate">{lead.telefone_lead}</span>
                          )}
                          {stage && (
                            <span className="text-[10px] px-1.5 py-px rounded-full bg-muted text-muted-foreground">
                              {stage.title}
                            </span>
                          )}
                          {lead.source && (
                            <span className="text-[10px] px-1.5 py-px rounded-full bg-muted text-muted-foreground">
                              {lead.source}
                            </span>
                          )}
                          <span className="text-[10px] text-muted-foreground truncate">
                            {lead.responsavel_user_id
                              ? (responsible?.full_name || 'Responsável não identificado')
                              : 'Sem responsável'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 flex-shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-primary"
                          onClick={(e) => { e.stopPropagation(); setEditingLead(lead); }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); handleDeleteLead(lead); }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
          /* Desktop List View */
          <div className="border rounded-lg overflow-hidden bg-card dark:bg-card flex flex-col flex-1 min-h-0">
            {selectedLeadIds.size > 0 && (
              <div className="bg-primary/10 dark:bg-primary/20 border-b border-primary/20 dark:border-primary/30 p-3 flex items-center gap-3 flex-wrap">
                <span className="text-sm font-medium text-primary">
                  {selectedLeadIds.size} {selectedLeadIds.size === 1 ? 'lead selecionado' : 'leads selecionados'}
                </span>
                <div className="flex items-center gap-2 ml-auto flex-wrap">
                  {/* Selecionar por etapa */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" size="sm">
                        <Filter className="h-4 w-4 mr-1" />
                        Selecionar etapa
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="max-h-64 overflow-y-auto">
                      {stages.map(s => (
                        <DropdownMenuItem key={s.id} onClick={() => handleSelectByStage(s.id)}>
                          {s.title}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {/* Mover etapa */}
                  {permissions.canMoveLeadsPipeline && (
                    <Button variant="outline" size="sm" onClick={() => setBulkMoveStageOpen(true)}>
                      <ArrowRight className="h-4 w-4 mr-1" />
                      Mover etapa
                    </Button>
                  )}

                  {/* Atribuir */}
                  {permissions.canAssignLeads && (
                    <Button variant="outline" size="sm" onClick={() => setBulkAssignOpen(true)}>
                      <UserCog className="h-4 w-4 mr-1" />
                      Atribuir
                    </Button>
                  )}

                  {/* Adicionar nota */}
                  <Button variant="outline" size="sm" onClick={() => setBulkAddNoteOpen(true)}>
                    <MessageSquarePlus className="h-4 w-4 mr-1" />
                    Nota
                  </Button>

                  {/* Excluir */}
                  {permissions.canDeleteLeads && (
                    <Button variant="destructive" size="sm" onClick={() => setBulkDeleteOpen(true)}>
                      <Trash2 className="h-4 w-4 mr-1" />
                      Excluir
                    </Button>
                  )}

                  {/* Limpar seleção */}
                  <Button variant="ghost" size="sm" onClick={() => setSelectedLeadIds(new Set())}>
                    Limpar seleção
                  </Button>
                </div>
              </div>
            )}
            <div className="bg-muted/50 dark:bg-muted/20 flex items-center px-3 py-2.5 text-xs font-medium text-muted-foreground border-b border-border dark:border-border">
              <Checkbox
                checked={selectedLeadIds.size === filteredLeads.length && filteredLeads.length > 0}
                onCheckedChange={(checked) => {
                  if (checked) setSelectedLeadIds(new Set(filteredLeads.map(l => l.id)));
                  else setSelectedLeadIds(new Set());
                }}
                className="mr-3"
              />
              <span className="w-[200px]">Nome</span>
              <span className="w-[120px]">Telefone</span>
              <span className="w-[150px]">Etapa</span>
              <span className="w-[100px]">{segmentTerms.value}</span>
              <span className="w-[100px]">Origem</span>
              <span className="w-[120px]">Responsável</span>
              <span className="flex-1">Data</span>
              <span className="w-[90px]"></span>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              {filteredLeads.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <Users className="h-12 w-12 mb-4 opacity-50" />
                  <p className="text-lg font-medium">Nenhum lead neste filtro.</p>
                  <p className="text-sm">Ajuste os filtros ou adicione um lead.</p>
                </div>
              ) : (
                filteredLeads.map((lead) => {
                  const isSelected = selectedLeadIds.has(lead.id);
                  const stage = stages.find(s => s.id === (lead.funnel_stage_id || lead.stage));
                  const responsible = lead.responsavel_user_id ? profilesMap[lead.responsavel_user_id] : null;
                  return (
                    <div
                      key={lead.id}
                      className={cn(
                        "flex items-center px-3 py-2.5 text-sm border-b border-border/50 dark:border-border/30 hover:bg-muted/30 dark:hover:bg-muted/20 transition-colors cursor-pointer bg-card dark:bg-card",
                        isSelected && "bg-primary/10 dark:bg-primary/20"
                      )}
                      onClick={() => {
                        setDetailsLeadId(lead.id);
                        setDetailsLeadName(lead.nome_lead || 'Sem nome');
                      }}
                    >
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(checked) => {
                          setSelectedLeadIds(prev => {
                            const next = new Set(prev);
                            if (checked) next.add(lead.id);
                            else next.delete(lead.id);
                            return next;
                          });
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="mr-3"
                      />
                      <div className="w-[200px] min-w-0 flex items-center gap-1.5 pr-2">
                        <span className="font-medium truncate text-foreground">{lead.nome_lead || "Sem nome"}</span>
                        {duplicateLeadIds.has(lead.id) && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-px text-[9px] font-medium text-amber-700 flex-shrink-0"
                            title="Novo registro criado para um lead que já existia no CRM"
                          >
                            <Copy className="h-2.5 w-2.5" />
                            Duplicado
                          </span>
                        )}
                      </div>
                      <span className="w-[120px] truncate text-muted-foreground">{lead.telefone_lead || "-"}</span>
                      <span className="w-[150px]">
                        <span className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium",
                          stage?.color
                            ? "bg-muted/50 dark:bg-muted/30 text-foreground"
                            : "bg-muted text-muted-foreground"
                        )}>
                          {stage?.title || lead.stage || "-"}
                        </span>
                      </span>
                      <span className="w-[100px] font-medium text-foreground">
                        {lead.valor
                          ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(lead.valor)
                          : "-"}
                      </span>
                      <span className="w-[100px] truncate text-muted-foreground">{lead.source || "-"}</span>
                      <span className="w-[120px] truncate text-muted-foreground">
                        {lead.responsavel_user_id
                          ? (responsible?.full_name || 'Responsável não identificado')
                          : 'Sem responsável'}
                      </span>
                      <span className="flex-1 text-muted-foreground">
                        {new Date(lead.created_at).toLocaleDateString('pt-BR')}
                      </span>
                      <span className="w-[90px] flex justify-end gap-1">
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-primary"
                          onClick={(e) => { e.stopPropagation(); setEditingLead(lead); }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                          onClick={(e) => { e.stopPropagation(); handleDeleteLead(lead); }}>
                          ×
                        </Button>
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          )

        ) : isMobile ? (
          /* Mobile Kanban View - sem drag-and-drop */
          <div className="flex flex-col flex-1 min-h-0">
            <MobilePipelineView
              stages={stages}
              leadsByStage={leadsByStage}
              attentionMap={attentionMap}
              selectedFunnelId={selectedFunnelId}
              allFunnels={allFunnels}
              onTabChange={handleTabChange}
              onEdit={handleEditLead}
              onViewDetails={handleViewDetails}
              onDelete={handleDeleteLead}
              onLeadMove={handleMobileLeadMove}
              leadTagsMap={leadTagsMap}
              profilesMap={profilesMap}
              duplicateLeadIds={duplicateLeadIds}
              agendamentosMap={agendamentosMap}
              redistributedMap={redistributedMap}
              stagePagination={stagePagination}
              onLoadMore={loadMoreForStage}
            />
          </div>
        ) : (
          /* Desktop Kanban View - com drag-and-drop */
          <DndContext
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={handleDragCancel}
            sensors={sensors}
          >
            <div data-dragging-active={isDraggingActive} className="flex-1 min-h-0 overflow-hidden flex flex-col">
              {allFunnels.length > 0 ? (
                <Tabs
                  value={selectedFunnelId || allFunnels[0]?.id || "default"}
                  onValueChange={handleTabChange}
                  className="w-full pipeline-tabs flex-1 min-h-0 flex flex-col"
                >
                  <TabsList className="w-full justify-start border-b rounded-none h-auto p-0 bg-transparent">
                    {allFunnels.map((funnel) => {
                      const iconEmoji = funnel.icon ? ICON_EMOJI_MAP[funnel.icon] : null;
                      return (
                        <div key={funnel.id} className="flex items-center">
                          <TabsTrigger
                            value={funnel.id}
                            className="rounded-none border-b-2 border-transparent px-3 py-2 text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none"
                          >
                            <div className="flex items-center gap-2">
                              {iconEmoji && (
                                <span className="text-base">{iconEmoji}</span>
                              )}
                              <span>{funnel.name}</span>
                              {funnel.is_default && (
                                <span className="text-xs text-muted-foreground">(padrão)</span>
                              )}
                            </div>
                          </TabsTrigger>
                          {/* Botão de controle de acesso - apenas para admins */}
                          {permissions.canManagePipeline && (
                            <button
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setPermissionsFunnelId(funnel.id);
                              }}
                              className={cn(
                                "ml-0.5 p-0.5 rounded transition-colors",
                                funnel.is_restricted === true
                                  ? "text-amber-500 hover:text-amber-400"
                                  : "text-muted-foreground hover:text-foreground"
                              )}
                              title={funnel.is_restricted === true ? "Funil restrito. Clique para gerenciar o acesso." : "Funil aberto. Clique para gerenciar o acesso."}
                              aria-label={`Gerenciar acesso ao funil ${funnel.name}`}
                            >
                              {funnel.is_restricted === true ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </TabsList>

                  <TabsContent
                    value={selectedFunnelId || allFunnels[0]?.id || "default"}
                    className="mt-2"
                  >
                    <div
                      ref={scrollContainerRef}
                      onScroll={handleScrollContainerScroll}
                      className={cn(
                        "flex pb-4 scrollbar-hide pipeline-content flex-1 min-h-0",
                        !isMobile && "gap-3 overflow-x-auto overflow-y-hidden",
                        isTabTransitioning && "transitioning"
                      )}
                      style={isMobile ? {
                        flexDirection: 'column',
                        gap: '16px',
                        overflowX: 'hidden',
                        overflowY: 'auto',
                      } : undefined}
                      data-dragging-active={isDraggingActive}
                    >
                      {stages.map((stage) => {
                        const stageLeads = leadsByStage.get(stage.id) || [];
                        return (
                          <PipelineColumn
                            key={`${selectedFunnelId}-${stage.id}`}
                            id={stage.id}
                            title={stage.title}
                            count={stageLeads.length}
                            color={stage.color}
                            leads={stageLeads}
                            isEmpty={stageLeads.length === 0}
                            onLeadUpdate={() => loadLeads(undefined, false)}
                            onEdit={setEditingLead}
                            onViewDetails={handleViewDetails}
                            onDelete={handleDeleteLead}
                            leadItems={leadItems}
                            leadTagsMap={leadTagsMap}
                            profilesMap={profilesMap}
                            duplicateLeadIds={duplicateLeadIds}
                            agendamentosMap={agendamentosMap}
                            redistributedMap={redistributedMap}
                            attentionMap={attentionMap}
                            pagination={stagePagination[stage.id]}
                            onLoadMore={() => loadMoreForStage(stage.id)}
                            onToggleNoShow={handleToggleNoShow}
                          />
                        );
                      })}
                    </div>
                  </TabsContent>
                </Tabs>
              ) : (
                <div
                  ref={scrollContainerRef}
                  onScroll={handleScrollContainerScroll}
                  className={cn(
                    "flex pb-4 scrollbar-hide pipeline-content",
                    !isMobile && "gap-3 overflow-x-auto",
                    isTabTransitioning && "transitioning"
                  )}
                  style={isMobile ? {
                    flexDirection: 'column',
                    gap: '16px',
                    overflowX: 'hidden',
                    overflowY: 'auto',
                  } : undefined}
                  data-dragging-active={isDraggingActive}
                >
                  {stages.map((stage) => {
                    const stageLeads = leadsByStage.get(stage.id) || [];
                    return (
                      <PipelineColumn
                        key={`default-${stage.id}`}
                        id={stage.id}
                        title={stage.title}
                        count={stageLeads.length}
                        color={stage.color}
                        leads={stageLeads}
                        isEmpty={stageLeads.length === 0}
                        onLeadUpdate={() => loadLeads(undefined, false)}
                        onEdit={handleEditLead}
                        onViewDetails={handleViewDetails}
                        onDelete={handleDeleteLead}
                        leadItems={leadItems}
                        leadTagsMap={leadTagsMap}
                        profilesMap={profilesMap}
                        duplicateLeadIds={duplicateLeadIds}
                        agendamentosMap={agendamentosMap}
                        redistributedMap={redistributedMap}
                        attentionMap={attentionMap}
                        pagination={stagePagination[stage.id]}
                        onLoadMore={() => loadMoreForStage(stage.id)}
                        onToggleNoShow={handleToggleNoShow}
                      />
                    );
                  })}
                </div>
              )}
            </div>

            <DragOverlay dropAnimation={null}>
              {activeLead ? (
                <LeadCard
                  id={activeLead.id}
                  name={activeLead.nome_lead}
                  phone={activeLead.telefone_lead}
                  date={(activeLead as any).formattedDate || new Date(activeLead.created_at).toLocaleString("pt-BR")}
                  avatarUrl={activeLead.avatar_url ?? undefined}
                  stage={activeLead.stage ?? undefined}
                  value={activeLead.valor ?? undefined}
                  createdAt={activeLead.created_at}
                  source={activeLead.source ?? undefined}
                  description={activeLead.descricao_negocio ?? undefined}
                  additionalData={activeLead.additional_data}
                  isDuplicate={duplicateLeadIds.has(activeLead.id)}
                  leadItems={leadItems[activeLead.id] || EMPTY_ITEMS}
                  leadTags={leadTagsMap[activeLead.id] || EMPTY_TAGS}
                  dataAgendamentoReuniao={agendamentosMap[activeLead.id]?.reuniao}
                  statusReuniao={activeLead.status_reuniao}
                  onToggleNoShow={() => handleToggleNoShow(activeLead.id, activeLead.status_reuniao)}
                />
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>
      </div>

      {/* Modal de Edição - FORA do DndContext */}
      {showAddModal && (
        <Suspense fallback={null}>
          <AddLeadModal
            open={showAddModal}
            onClose={() => setShowAddModal(false)}
            onSuccess={() => setShowAddModal(false)}
          />
        </Suspense>
      )}

      {/* Bulk action dialogs */}
      {bulkMoveStageOpen && (
        <Suspense fallback={null}>
          <BulkMoveStageDialog
            open={bulkMoveStageOpen}
            onClose={() => setBulkMoveStageOpen(false)}
            onConfirm={handleBulkMoveStage}
            selectedCount={selectedLeadIds.size}
            stages={stages.map(s => ({ id: s.id, title: s.title || s.name || 'Etapa' }))}
          />
        </Suspense>
      )}

      {bulkAssignOpen && (
        <Suspense fallback={null}>
          <BulkAssignDialog
            open={bulkAssignOpen}
            onClose={() => setBulkAssignOpen(false)}
            onConfirm={handleBulkAssign}
            selectedCount={selectedLeadIds.size}
            colaboradores={(colaboradores || [])
              .filter((c: any) => c.is_active !== false && c.user_id)
              .map((c: any) => ({ user_id: c.user_id, full_name: c.full_name || c.email || 'Colaborador' }))
            }
          />
        </Suspense>
      )}

      {bulkAddNoteOpen && (
        <Suspense fallback={null}>
          <BulkAddNoteDialog
            open={bulkAddNoteOpen}
            onClose={() => setBulkAddNoteOpen(false)}
            onConfirm={handleBulkAddNote}
            selectedCount={selectedLeadIds.size}
          />
        </Suspense>
      )}

      {bulkDeleteOpen && (
        <Suspense fallback={null}>
          <BulkDeleteDialog
            open={bulkDeleteOpen}
            onClose={() => setBulkDeleteOpen(false)}
            onConfirm={handleBulkDelete}
            selectedCount={selectedLeadIds.size}
          />
        </Suspense>
      )}

      <Dialog open={showExportStageDialog} onOpenChange={(open) => { if (!exportingStage) setShowExportStageDialog(open); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Exportar etapa</DialogTitle>
            <DialogDescription>
              Baixa todos os leads da etapa escolhida, com o período e o responsável filtrados na tela.
            </DialogDescription>
          </DialogHeader>
          <Select value={exportStageId ?? undefined} onValueChange={setExportStageId}>
            <SelectTrigger>
              <SelectValue placeholder="Escolha a etapa" />
            </SelectTrigger>
            <SelectContent>
              {stages.map((stage: any) => (
                <SelectItem key={stage.id} value={stage.id}>{stage.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowExportStageDialog(false)} disabled={exportingStage}>
              Cancelar
            </Button>
            <Button
              disabled={!exportStageId || exportingStage}
              onClick={() => exportStageId && handleExportStage(exportStageId)}
            >
              {exportingStage ? "Exportando..." : "Exportar leads"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {showImportModal && (
        <Suspense fallback={null}>
          <ImportLeadsModal
            open={showImportModal}
            onOpenChange={setShowImportModal}
          />
        </Suspense>
      )}

      {editingLead && (
        <Suspense fallback={null}>
          <EditLeadModal
            lead={editingLead}
            open={!!editingLead}
            onClose={() => setEditingLead(null)}
            onUpdate={async () => {
              if (editingLead) {
                const { data } = await supabase
                  .from("leads")
                  .select("id, nome_lead, telefone_lead, email, stage, funnel_stage_id, funnel_id, position, avatar_url, responsavel, responsavel_user_id, valor, updated_at, created_at, source, descricao_negocio, duplicate_attempts_count, additional_data")
                  .eq("id", editingLead.id)
                  .single();
                if (data) {
                  setLeads(prev => prev.map(l => l.id === data.id ? { ...l, ...data } : l));
                  // Se o lead tem um novo responsável, garantir que o perfil está no mapa
                  if (data.responsavel_user_id && !profilesMap[data.responsavel_user_id]) {
                    loadProfiles([data.responsavel_user_id]);
                  }
                }
                // Recarregar agendamentos para refletir ícones de calendário em tempo real
                await loadAgendamentos([editingLead.id]);
                await loadLeadTasks([editingLead.id]);
              }
            }}
          />
        </Suspense>
      )}

      {/* Mobile: Sheet de Filtros */}
      <Sheet open={showFilterSheet} onOpenChange={setShowFilterSheet}>
        <SheetContent side="bottom" className="h-auto max-h-[80vh] rounded-t-xl p-0">
          <SheetHeader className="px-4 pt-4 pb-2 border-b">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-base">Filtros</SheetTitle>
              <Button variant="ghost" size="sm" onClick={() => setShowFilterSheet(false)} className="h-8">
                Fechar
              </Button>
            </div>
            <SheetDescription className="sr-only">Filtros para buscar leads.</SheetDescription>
          </SheetHeader>
          <div className="p-4 space-y-3 overflow-y-auto" style={{ maxHeight: 'calc(80vh - 60px)', WebkitOverflowScrolling: 'touch' }}>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Status</label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-10 bg-background">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os status</SelectItem>
                  {stages.map(stage => (
                    <SelectItem key={stage.id} value={stage.id}>{stage.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Origem</label>
              <Select value={sourceFilter} onValueChange={setSourceFilter}>
                <SelectTrigger className="h-10 bg-background">
                  <SelectValue placeholder="Origem" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as origens</SelectItem>
                  {uniqueSources.map(source => (
                    <SelectItem key={source} value={source}>{source}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Responsável</label>
              <Select value={responsibleFilter} onValueChange={setResponsibleFilter}>
                <SelectTrigger className="h-10 bg-background">
                  <SelectValue placeholder="Responsável" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os responsáveis</SelectItem>
                  {colaboradores.map(c => (
                    <SelectItem key={c.user_id} value={c.user_id}>
                      {c.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-foreground">Período</label>
              <div className="flex gap-2 flex-wrap">
                <Button variant="outline" size="sm" className="text-xs h-9"
                  onClick={() => setDateRange({ from: subDays(new Date(), 7), to: new Date() })}>
                  7 dias
                </Button>
                <Button variant="outline" size="sm" className="text-xs h-9"
                  onClick={() => setDateRange({ from: subDays(new Date(), 30), to: new Date() })}>
                  30 dias
                </Button>
                <Button variant="outline" size="sm" className="text-xs h-9"
                  onClick={() => setDateRange({ from: undefined, to: undefined })}>
                  Limpar
                </Button>
              </div>
              {(dateRange.from || dateRange.to) && (
                <p className="text-xs text-muted-foreground">
                  {dateRange.from ? format(dateRange.from, "dd/MM/yy", { locale: ptBR }) : '...'} — {dateRange.to ? format(dateRange.to, "dd/MM/yy", { locale: ptBR }) : '...'}
                </p>
              )}
              <Calendar
                mode="range"
                selected={{ from: dateRange.from, to: dateRange.to }}
                onSelect={(range) => setDateRange({ from: range?.from, to: range?.to })}
                numberOfMonths={1}
                locale={ptBR}
                className="rounded-md border mx-auto"
              />
            </div>
            <Button
              variant="outline"
              className="w-full h-10"
              onClick={() => {
                setStatusFilter('all');
                setSourceFilter('all');
                setResponsibleFilter('all');
                setDateRange({ from: undefined, to: undefined });
              }}
            >
              Limpar todos os filtros
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Dialog de Detalhes do Lead (list view) */}
      {detailsLeadId && (
        <Suspense fallback={null}>
          <LeadDetailsDialog
            leadId={detailsLeadId}
            leadName={detailsLeadName}
            open
            onOpenChange={(open) => {
              if (!open) {
                setDetailsLeadId(null);
                setDetailsLeadName('');
              }
            }}
            onEdit={() => {
              const lead = leads.find((item) => item.id === detailsLeadId);
              if (lead) handleEditLead(lead);
            }}
          />
        </Suspense>
      )}

      {/* Dialog de Confirmação de Exclusão de Lead */}
      <AlertDialog open={!!leadToDelete} onOpenChange={(open) => !open && setLeadToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir lead</AlertDialogTitle>
            <AlertDialogDescription>
              Excluir o lead{" "}
              <strong>{leadToDelete?.nome_lead || "sem nome"}</strong>?
              Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setLeadToDelete(null)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDeleteLead}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modo consórcio: registrar a cota é a confirmação da venda */}
      {isConsorcio && wonConfirmation.lead && (
        <ConsortiumSaleDialog
          open={wonConfirmation.show}
          onOpenChange={(open) => !open && handleWonConfirmation(false)}
          leadId={wonConfirmation.lead.id}
          leadName={wonConfirmation.lead.nome_lead}
          suggestedCredit={wonConfirmation.lead.valor}
          confirmLabel="Registrar e mover"
          onSaved={() => handleWonConfirmation(true)}
        />
      )}

      {/* Dialog de Confirmação de Venda */}
      <AlertDialog open={!isConsorcio && wonConfirmation.show} onOpenChange={(open) => !open && handleWonConfirmation(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="flex items-center justify-center mb-4">
              <img
                src={saleConfirmationIcon}
                alt="Confirmar venda"
                className="w-24 h-24"
              />
            </div>
            <AlertDialogTitle className="text-center text-2xl">Confirmar venda</AlertDialogTitle>
            <AlertDialogDescription className="space-y-3 pt-2">
              <p className="text-center">
                O lead <strong>{wonConfirmation.lead?.nome_lead}</strong> está sendo movido para uma etapa de venda.
              </p>
              <p className="font-semibold text-primary text-center text-lg">
                Valor: {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(wonConfirmation.lead?.valor || 0)}
              </p>
              <p className="text-sm text-center">
                O valor entra na produção do mês atual. O lead fechou a negociação?
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => handleWonConfirmation(false)}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => handleWonConfirmation(true)}>
              Confirmar venda
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog de Permissões do Funil */}
      {permissionsFunnelId && organizationId && (
        <FunnelPermissionsDialog
          funnel={allFunnels.find((f) => f.id === permissionsFunnelId) || { id: permissionsFunnelId, name: "" }}
          organizationId={organizationId}
          onPermissionsChange={() => {
            queryClient.invalidateQueries({ queryKey: ['pipeline-funnels', organizationId] });
          }}
          onClose={() => {
            setPermissionsFunnelId(null);
            queryClient.invalidateQueries({ queryKey: ['pipeline-funnels', organizationId] });
          }}
        />
      )}

      {/* Barra de rolagem fixa no rodapé */}
      {showScrollbar && (
        <div
          ref={scrollTrackRef}
          className="fixed bottom-3 left-4 sm:left-[var(--sidebar-width,256px)] right-4 sm:right-6 h-2 z-40 bg-muted/20 rounded-full cursor-pointer transition-all hover:h-3 hover:bg-muted/30"
          onClick={handleScrollbarTrackClick}
        >
          <div
            ref={scrollThumbRef}
            className="h-full bg-muted-foreground/25 rounded-full hover:bg-muted-foreground/40 transition-colors cursor-grab active:cursor-grabbing"
            style={{ width: '20%', marginLeft: '0%' }}
            onMouseDown={handleThumbMouseDown}
          />
        </div>
      )}
    </>
  );
};

export default Pipeline;

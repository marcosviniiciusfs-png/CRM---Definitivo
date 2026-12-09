import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  brazilDateKey,
  brazilDayStartIso,
  getAvailability,
  previewConversion,
  previewRoundRobin,
  previewWeighted,
  shiftDateKey,
  type HistoryRow,
  type PreviewAgent,
  type SettingsRow,
  type WorkingHours,
} from "@/lib/roulettePreview";

export interface RouletteConfigInput {
  id: string;
  distribution_method: string;
  distribution_weights?: unknown;
  eligible_agents?: string[] | null;
}

export interface YesterdayRecord {
  id: string;
  lead_id: string;
  to_user_id: string;
  created_at: string;
  is_redistribution: boolean;
  lead_name: string;
}

export interface RouletteDetails {
  agents: (PreviewAgent & { targetRow: SettingsRow })[];
  todayHistory: HistoryRow[];
  recentHistory: HistoryRow[];
  yesterdayRecords: YesterdayRecord[];
  conversion: { wonCount: Map<string, number>; assignedCount: Map<string, number> } | null;
  todayKey: string;
  yesterdayKey: string;
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Lista quem é elegível para esta roleta, na mesma ordem usada pelo distribute-lead (user_id). */
async function loadSettings(organizationId: string, eligible: string[] | null | undefined): Promise<SettingsRow[]> {
  const { data } = await supabase
    .from("agent_distribution_settings")
    .select("user_id, is_active, is_paused, pause_until, working_hours")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .order("user_id", { ascending: true });

  let rows = ((data || []) as unknown as Array<Omit<SettingsRow, "working_hours"> & { working_hours: WorkingHours | null }>)
    .map((row) => ({ ...row, working_hours: row.working_hours ?? null }));

  if (rows.length === 0) {
    // Sem configuração de colaborador: o distribute-lead usa os membros ativos da organização.
    const { data: members } = await supabase
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("user_id", { ascending: true });
    rows = (members || []).filter((m) => !!m.user_id).map((m) => ({
      user_id: m.user_id as string,
      is_active: true,
      is_paused: false,
      pause_until: null,
      working_hours: null,
    }));
  }

  if (eligible && eligible.length > 0) {
    const allowed = new Set(eligible);
    rows = rows.filter((row) => allowed.has(row.user_id));
  }

  // Quem saiu da organização não recebe leads (mesma regra do distribute-lead).
  const ids = rows.map((row) => row.user_id);
  if (ids.length === 0) return [];
  const { data: activeMembers } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .eq("is_active", true)
    .in("user_id", ids);
  const activeIds = new Set((activeMembers || []).map((m) => m.user_id));
  return rows.filter((row) => activeIds.has(row.user_id));
}

export function useRouletteDetails(config: RouletteConfigInput | null, organizationId: string | null | undefined) {
  const todayKey = brazilDateKey(new Date());
  const yesterdayKey = shiftDateKey(todayKey, -1);

  return useQuery({
    queryKey: ["roulette-details", config?.id, organizationId, todayKey],
    enabled: !!config?.id && !!organizationId,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<RouletteDetails> => {
      if (!config || !organizationId) throw new Error("Roleta sem organização");
      const todayStart = brazilDayStartIso(todayKey);
      const yesterdayStart = brazilDayStartIso(yesterdayKey);

      const settings = await loadSettings(organizationId, config.eligible_agents);
      const ids = settings.map((s) => s.user_id);

      const [profilesRes, todayRes, recentRes, yesterdayRes] = await Promise.all([
        ids.length
          ? supabase.from("profiles").select("user_id, full_name").in("user_id", ids)
          : Promise.resolve({ data: [] as { user_id: string; full_name: string | null }[] }),
        supabase
          .from("lead_distribution_history")
          .select("to_user_id, created_at")
          .eq("config_id", config.id)
          .gte("created_at", todayStart)
          .order("created_at", { ascending: false })
          .limit(20000),
        supabase
          .from("lead_distribution_history")
          .select("to_user_id, created_at")
          .eq("config_id", config.id)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("lead_distribution_history")
          .select("id, lead_id, to_user_id, created_at, is_redistribution")
          .eq("config_id", config.id)
          .gte("created_at", yesterdayStart)
          .lt("created_at", todayStart)
          .order("created_at", { ascending: false })
          .limit(1000),
      ]);

      const nameById = new Map((profilesRes.data || []).map((p) => [p.user_id, p.full_name || "Colaborador"]));
      const now = new Date();
      const agents = settings.map((row) => ({
        user_id: row.user_id,
        full_name: nameById.get(row.user_id) || "Colaborador",
        status: getAvailability(row, now),
        targetRow: row,
      }));

      const yesterdayRaw = (yesterdayRes.data || []) as Array<{
        id: string;
        lead_id: string;
        to_user_id: string;
        created_at: string;
        is_redistribution: boolean;
      }>;
      const leadIds = [...new Set(yesterdayRaw.map((r) => r.lead_id))];
      const leadNames = new Map<string, string>();
      if (leadIds.length > 0) {
        const { data: leads } = await supabase.from("leads").select("id, nome_lead").in("id", leadIds.slice(0, 1000));
        for (const lead of leads || []) leadNames.set(lead.id, lead.nome_lead || "Lead sem nome");
      }

      let conversion: RouletteDetails["conversion"] = null;
      if (config.distribution_method === "conversion_priority") {
        const since = new Date(Date.now() - THIRTY_DAYS_MS).toISOString();
        const [wonRes, assignedRes] = await Promise.all([
          supabase
            .from("leads")
            .select("responsavel_user_id, funnel_stages!inner(stage_type)")
            .eq("organization_id", organizationId)
            .not("responsavel_user_id", "is", null)
            .gte("updated_at", since),
          supabase
            .from("lead_distribution_history")
            .select("to_user_id")
            .eq("organization_id", organizationId)
            .gte("created_at", since),
        ]);
        const wonCount = new Map<string, number>();
        for (const lead of (wonRes.data || []) as any[]) {
          if (lead.funnel_stages?.stage_type === "won") {
            wonCount.set(lead.responsavel_user_id, (wonCount.get(lead.responsavel_user_id) || 0) + 1);
          }
        }
        const assignedCount = new Map<string, number>();
        for (const row of (assignedRes.data || []) as { to_user_id: string }[]) {
          assignedCount.set(row.to_user_id, (assignedCount.get(row.to_user_id) || 0) + 1);
        }
        conversion = { wonCount, assignedCount };
      }

      return {
        agents,
        todayHistory: ((todayRes.data || []) as HistoryRow[]),
        recentHistory: ((recentRes.data || []) as HistoryRow[]),
        yesterdayRecords: yesterdayRaw.map((r) => ({
          ...r,
          lead_name: leadNames.get(r.lead_id) || "Lead sem nome",
        })),
        conversion,
        todayKey,
        yesterdayKey,
      };
    },
  });
}

export interface RankedAgent {
  agent: PreviewAgent;
  targetPct?: number;
  todayCount?: number;
  sharePct?: number;
  blockedByStreak?: boolean;
  won?: number;
  assigned?: number;
  rate?: number | null;
}

export interface RoulettePreview {
  next: PreviewAgent | null;
  ranking: RankedAgent[];
  unavailable: (PreviewAgent & { targetRow: SettingsRow })[];
}

/** Calcula quem recebe o próximo lead e a ordem dos colaboradores, pela regra do método da roleta. */
export function buildRoulettePreview(config: RouletteConfigInput, details: RouletteDetails): RoulettePreview {
  const available = details.agents.filter((a) => a.status === "available");
  const unavailable = details.agents.filter((a) => a.status !== "available");
  const plain = (agents: PreviewAgent[]): RankedAgent[] => agents.map((agent) => ({ agent }));

  switch (config.distribution_method) {
    case "round_robin": {
      const order = previewRoundRobin(available, details.recentHistory);
      return { next: order[0] ?? null, ranking: plain(order), unavailable };
    }
    case "weighted": {
      const rows = previewWeighted(available, config.distribution_weights, details.todayHistory);
      return {
        next: rows[0]?.agent ?? null,
        ranking: rows.map((r) => ({
          agent: r.agent,
          targetPct: r.targetPct,
          todayCount: r.todayCount,
          sharePct: r.sharePct,
          blockedByStreak: r.blockedByStreak,
        })),
        unavailable,
      };
    }
    case "conversion_priority": {
      const rows = previewConversion(
        available,
        details.conversion?.wonCount ?? new Map(),
        details.conversion?.assignedCount ?? new Map(),
      );
      return {
        next: rows[0]?.agent ?? null,
        ranking: rows.map((r) => ({ agent: r.agent, won: r.won, assigned: r.assigned, rate: r.rate })),
        unavailable,
      };
    }
    case "load_based":
      // O distribute-lead não calcula a carga atual: sempre sobra o primeiro da lista.
      return { next: available[0] ?? null, ranking: plain(available), unavailable };
    default:
      // Aleatório: não há próximo previsível.
      return { next: null, ranking: plain(available), unavailable };
  }
}

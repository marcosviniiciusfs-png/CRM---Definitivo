import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.0";
import { selectByPercentage } from "../_shared/weighted-distribution.ts";
import {
  authorizationErrorResponse,
  requireOrganizationMember,
} from "../_shared/organization-auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const BATCH_SIZE = 100;

/**
 * Redistribui os leads de etapas escolhidas (stage_ids) ou, sem stage_ids, da PRIMEIRA etapa de cada funil.
 * - destination_user_id informado: todos vão para esse colaborador.
 * - senão: segue a roleta (config_id), ou a roleta certa para cada lead quando config_id é nulo.
 * Os leads continuam na mesma etapa, então o cliente percorre a lista com um cursor (after_id):
 * cada chamada processa um lote ordenado por id e devolve next_after_id.
 */
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { organization_id, config_id, destination_user_id, after_id, stage_ids } = await req.json();

    if (!organization_id) {
      return jsonResponse({ success: false, error: 'organization_id é obrigatório' }, 400);
    }

    await requireOrganizationMember(req, supabase, organization_id, ['owner', 'admin']);

    // Etapas de todos os funis da organização (para validar stage_ids e achar a primeira etapa)
    const { data: funnelStages, error: stagesErr } = await supabase
      .from('funnel_stages')
      .select('id, funnel_id, position, stage_type, sales_funnels!inner(organization_id)')
      .eq('sales_funnels.organization_id', organization_id)
      .order('position', { ascending: true });
    if (stagesErr) throw stagesErr;

    // Primeira etapa de cada funil (menor position, sem won/lost): para onde os leads voltam após redistribuir
    const firstStageByFunnelAll = new Map<string, string>();
    for (const s of (funnelStages || []).filter((s: any) => !['won', 'lost'].includes(s.stage_type))) {
      if (!firstStageByFunnelAll.has(s.funnel_id)) firstStageByFunnelAll.set(s.funnel_id, s.id);
    }

    let firstStageIds: string[];
    if (Array.isArray(stage_ids) && stage_ids.length > 0) {
      // Etapas escolhidas pelo usuário: precisam ser etapas desta organização.
      const orgStageIds = new Set((funnelStages || []).map((s: any) => s.id));
      const invalid = stage_ids.filter((id: string) => !orgStageIds.has(id));
      if (invalid.length > 0) {
        return jsonResponse({ success: false, error: 'Alguma etapa não pertence a esta organização' }, 400);
      }
      firstStageIds = [...new Set<string>(stage_ids)];
    } else {
      // Padrão: primeira etapa de cada funil (menor position, sem won/lost)
      const firstStageByFunnel = new Map<string, string>();
      for (const s of (funnelStages || []).filter((s: any) => !['won', 'lost'].includes(s.stage_type))) {
        if (!firstStageByFunnel.has(s.funnel_id)) firstStageByFunnel.set(s.funnel_id, s.id);
      }
      firstStageIds = [...firstStageByFunnel.values()];
    }
    if (firstStageIds.length === 0) {
      return jsonResponse({ success: true, redistributed_count: 0, total: 0, skipped: 0, has_more: false, next_after_id: null });
    }

    // 2. Próximo lote de leads na primeira etapa
    let batchQuery = supabase
      .from('leads')
      .select('id, source, funnel_id, funnel_stage_id, responsavel_user_id')
      .eq('organization_id', organization_id)
      .in('funnel_stage_id', firstStageIds)
      .order('id', { ascending: true })
      .limit(BATCH_SIZE);
    if (after_id) batchQuery = batchQuery.gt('id', after_id);
    const { data: batchLeads, error: leadsError } = await batchQuery;
    if (leadsError) throw leadsError;

    const leads = batchLeads || [];
    if (leads.length === 0) {
      return jsonResponse({ success: true, redistributed_count: 0, total: 0, skipped: 0, has_more: false, next_after_id: after_id ?? null });
    }
    const nextAfterId = leads[leads.length - 1].id;

    // 3. Quantos ainda faltam depois deste lote
    const { count: remainingCount, error: countError } = await supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organization_id)
      .in('funnel_stage_id', firstStageIds)
      .gt('id', nextAfterId);
    if (countError) throw countError;
    const hasMore = (remainingCount || 0) > 0;

    // 4a. Destino direto: um colaborador ativo da organização
    if (destination_user_id) {
      const { data: member, error: memberErr } = await supabase
        .from('organization_members')
        .select('user_id, email, display_name, is_active')
        .eq('organization_id', organization_id)
        .eq('user_id', destination_user_id)
        .maybeSingle();
      if (memberErr) throw memberErr;
      if (!member?.user_id || !member.is_active) {
        return jsonResponse({ success: false, error: 'Colaborador de destino não é um membro ativo desta organização' }, 400);
      }
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('user_id', destination_user_id)
        .maybeSingle();
      const displayName = profile?.full_name || member.display_name || member.email || 'Sem nome';

      const ids = leads.map((l: any) => l.id);
      const { error: updateError } = await supabase
        .from('leads')
        .update({ responsavel_user_id: destination_user_id, responsavel: displayName })
        .in('id', ids);
      if (updateError) throw updateError;

      await resetToFirstStage(supabase, leads, firstStageByFunnelAll);

      await insertHistory(supabase, organization_id, leads.map((lead: any) => ({
        lead_id: lead.id,
        organization_id,
        config_id: null,
        to_user_id: destination_user_id,
        from_user_id: lead.responsavel_user_id,
        distribution_method: 'manual',
        trigger_source: 'first_stage_redistribution',
        is_redistribution: true,
      })));

      return jsonResponse({
        success: true,
        redistributed_count: ids.length,
        total: leads.length,
        skipped: 0,
        has_more: hasMore,
        next_after_id: nextAfterId,
      });
    }

    // 4b. Roleta: config informada, ou a roleta certa para cada lead
    const { data: configs, error: configsError } = await supabase
      .from('lead_distribution_configs')
      .select('*')
      .eq('organization_id', organization_id)
      .eq('is_active', true);
    if (configsError) throw configsError;
    if (!configs || configs.length === 0) {
      return jsonResponse({ success: false, error: 'Nenhuma roleta ativa encontrada' }, 400);
    }

    const effectiveConfig = config_id ? configs.find((c: any) => c.id === config_id) || null : null;
    if (config_id && !effectiveConfig) {
      return jsonResponse({ success: false, error: 'Roleta não encontrada ou inativa' }, 400);
    }

    const agentsByConfig = new Map<string, any[]>();
    for (const config of configs) {
      agentsByConfig.set(config.id, await getAvailableAgentsFast(supabase, organization_id, config.eligible_agents as string[] | null, config.team_id));
    }

    const fallbackConfig = configs.find((c: any) => c.source_type === 'all' && !c.funnel_id)
      || configs.find((c: any) => (agentsByConfig.get(c.id)?.length ?? 0) > 0)
      || null;

    // Último colaborador de cada roleta, para continuar o rodízio de onde parou
    const lastAgentByConfig = new Map<string, string>();
    for (const config of configs) {
      const { data: lastHistory } = await supabase
        .from('lead_distribution_history')
        .select('to_user_id')
        .eq('organization_id', organization_id)
        .eq('config_id', config.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (lastHistory) lastAgentByConfig.set(config.id, lastHistory.to_user_id);
    }

    type Group = { agents: any[]; agentIndex: number; weightedCounts: Map<string, number>; config: any; leads: any[] };
    const groups = new Map<string, Group>();
    let skippedCount = 0;

    for (const lead of leads) {
      const config = effectiveConfig || findBestConfig(configs, lead) || fallbackConfig;
      const agents = config ? agentsByConfig.get(config.id) : undefined;
      if (!config || !agents || agents.length === 0) { skippedCount++; continue; }

      let group = groups.get(config.id);
      if (!group) {
        let startIndex = 0;
        const lastAgentId = lastAgentByConfig.get(config.id);
        if (lastAgentId) {
          const idx = agents.findIndex((a: any) => a.user_id === lastAgentId);
          if (idx !== -1) startIndex = (idx + 1) % agents.length;
        }
        group = { agents, agentIndex: startIndex, weightedCounts: new Map(), config, leads: [] };
        groups.set(config.id, group);
      }

      const selected = group.config.distribution_method === 'weighted'
        ? selectByPercentage(group.agents, group.config.distribution_weights, group.weightedCounts)
        : group.agents[group.agentIndex];
      if (!selected) { skippedCount++; continue; }
      if (group.config.distribution_method === 'weighted') {
        group.weightedCounts.set(selected.user_id, (group.weightedCounts.get(selected.user_id) || 0) + 1);
      } else {
        group.agentIndex = (group.agentIndex + 1) % group.agents.length;
      }
      group.leads.push({ ...lead, agent: selected });
    }

    let redistributedCount = 0;
    const errors: string[] = [];
    for (const [configId, group] of groups) {
      const byAgent = new Map<string, any[]>();
      for (const item of group.leads) {
        if (!byAgent.has(item.agent.user_id)) byAgent.set(item.agent.user_id, []);
        byAgent.get(item.agent.user_id)!.push(item);
      }

      for (const [agentId, items] of byAgent) {
        const agent = items[0].agent;
        const ids = items.map((i: any) => i.id);
        const { error: updateError } = await supabase
          .from('leads')
          .update({ responsavel_user_id: agentId, responsavel: agent.full_name || agent.email })
          .in('id', ids);
        if (updateError) {
          errors.push(`Batch update failed: ${updateError.message}`);
          continue;
        }
        redistributedCount += ids.length;
        await insertHistory(supabase, organization_id, items.map((item: any) => ({
          lead_id: item.id,
          organization_id,
          config_id: configId,
          to_user_id: agentId,
          from_user_id: item.responsavel_user_id,
          distribution_method: group.config.distribution_method,
          trigger_source: 'first_stage_redistribution',
          is_redistribution: true,
        })));
      }
    }

    await resetToFirstStage(
      supabase,
      [...groups.values()].flatMap((g) => g.leads),
      firstStageByFunnelAll,
    );

    return jsonResponse({
      success: true,
      redistributed_count: redistributedCount,
      total: leads.length,
      skipped: skippedCount,
      has_more: hasMore,
      next_after_id: nextAfterId,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err: any) {
    const authResponse = authorizationErrorResponse(err, corsHeaders);
    if (authResponse) return authResponse;
    console.error('❌ Erro em redistribute-first-stage-leads:', err);
    return jsonResponse({ success: false, error: err.message }, 500);
  }
});

/** Leads redistribuídos voltam para a primeira etapa do próprio funil (ex.: Novo Lead). */
async function resetToFirstStage(supabase: any, leads: any[], firstStageByFunnel: Map<string, string>) {
  const byStage = new Map<string, string[]>();
  for (const lead of leads) {
    const target = firstStageByFunnel.get(lead.funnel_id);
    if (!target || target === lead.funnel_stage_id) continue;
    if (!byStage.has(target)) byStage.set(target, []);
    byStage.get(target)!.push(lead.id);
  }
  for (const [stageId, ids] of byStage) {
    const { error } = await supabase.from('leads').update({ funnel_stage_id: stageId }).in('id', ids);
    if (error) console.error('❌ Erro ao voltar leads para a primeira etapa:', error);
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status,
  });
}

async function insertHistory(supabase: any, _organizationId: string, records: any[]) {
  if (records.length === 0) return;
  const { error } = await supabase.from('lead_distribution_history').insert(records);
  if (error) console.error('❌ Erro ao salvar histórico (primeira etapa):', error);
}

function findBestConfig(configs: any[], lead: any): any | null {
  const leadSource = lead.source?.toLowerCase() || '';
  let sourceType = 'all';
  if (leadSource.includes('whatsapp')) sourceType = 'whatsapp';
  else if (leadSource.includes('facebook')) sourceType = 'facebook';
  else if (leadSource.includes('webhook') || leadSource.includes('formulário')) sourceType = 'webhook';

  const funnelId = lead.funnel_id || null;

  if (funnelId) {
    const c = configs.find(c => c.source_type === sourceType && c.funnel_id === funnelId);
    if (c) return c;
  }
  const c2 = configs.find(c => c.source_type === sourceType && !c.funnel_id);
  if (c2) return c2;
  if (funnelId) {
    const c3 = configs.find(c => c.source_type === 'all' && c.funnel_id === funnelId);
    if (c3) return c3;
  }
  const c4 = configs.find(c => c.source_type === 'all' && !c.funnel_id);
  return c4 || null;
}

async function getAvailableAgentsFast(supabase: any, organization_id: string, eligibleAgentIds?: string[] | null, team_id?: string | null): Promise<any[]> {
  let settingsQuery = supabase
    .from('agent_distribution_settings')
    .select('*')
    .eq('organization_id', organization_id)
    .eq('is_active', true)
    .eq('is_paused', false)
    .order('user_id', { ascending: true });

  let effectiveIds = eligibleAgentIds;

  if (team_id) {
    const { data: teamMembers } = await supabase
      .from('team_members')
      .select('user_id')
      .eq('team_id', team_id);
    if (teamMembers && teamMembers.length > 0) {
      const teamIds = teamMembers.map((tm: any) => tm.user_id);
      effectiveIds = effectiveIds && effectiveIds.length > 0
        ? effectiveIds.filter(id => teamIds.includes(id))
        : teamIds;
    } else {
      return [];
    }
  }

  if (effectiveIds && effectiveIds.length > 0) {
    settingsQuery = settingsQuery.in('user_id', effectiveIds);
  }

  let { data: settings } = await settingsQuery;

  if (!settings || settings.length === 0) {
    let membersQuery = supabase
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', organization_id)
      .eq('is_active', true)
      .order('user_id', { ascending: true });
    if (effectiveIds && effectiveIds.length > 0) {
      membersQuery = membersQuery.in('user_id', effectiveIds);
    }
    const { data: orgMembers } = await membersQuery;
    if (!orgMembers || orgMembers.length === 0) return [];
    settings = orgMembers.map((m: any) => ({
      user_id: m.user_id,
      organization_id,
      is_active: true,
      is_paused: false,
      max_capacity: 999,
      priority_weight: 1,
      capacity_enabled: false,
      pause_until: null,
      working_hours: null,
    }));
  }

  // Quem saiu da organização não recebe leads.
  const { data: activeMembers } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organization_id)
    .eq('is_active', true)
    .in('user_id', settings.map((s: any) => s.user_id));
  const activeMemberIds = new Set((activeMembers || []).map((m: any) => m.user_id));
  settings = settings.filter((s: any) => activeMemberIds.has(s.user_id));

  const userIds = settings.map((s: any) => s.user_id);
  const [profilesResult, membersResult] = await Promise.all([
    supabase.from('profiles').select('user_id, full_name').in('user_id', userIds),
    supabase.from('organization_members').select('user_id, email').in('user_id', userIds).eq('organization_id', organization_id),
  ]);
  const profilesMap = new Map<string, { user_id: string; full_name: string | null }>((profilesResult.data || []).map((p: any) => [p.user_id, p]));
  const membersMap = new Map<string, { user_id: string; email: string | null }>((membersResult.data || []).map((m: any) => [m.user_id, m]));

  const now = new Date();
  const currentDay = now.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/Sao_Paulo' }).toLowerCase();
  const currentTime = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Sao_Paulo' });

  const available = [];
  for (const agent of settings) {
    if (agent.pause_until && new Date(agent.pause_until) > now) continue;
    const workingHours = agent.working_hours as any;
    if (workingHours && workingHours[currentDay]) {
      const { start, end } = workingHours[currentDay];
      if (currentTime < start || currentTime > end) continue;
    }
    available.push({
      user_id: agent.user_id,
      full_name: profilesMap.get(agent.user_id)?.full_name,
      email: membersMap.get(agent.user_id)?.email,
      priority_weight: agent.priority_weight,
      current_load: 0,
      max_capacity: 0,
    });
  }
  return available;
}

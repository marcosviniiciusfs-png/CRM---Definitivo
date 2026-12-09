import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { selectByPercentage } from "../_shared/weighted-distribution.ts";
import {
  authorizationErrorResponse,
  requireInternalServiceRole,
} from "../_shared/organization-auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface DistributeLeadRequest {
  lead_id: string;
  organization_id: string;
  trigger_source: 'new_lead' | 'whatsapp' | 'facebook' | 'webhook' | 'manual' | 'auto_redistribution';
  is_redistribution?: boolean;
  from_user_id?: string;
  /** Token do formulário/webhook de origem (para roletas específicas por formulário) */
  webhook_token?: string;
  /** Texto da primeira mensagem recebida de um novo lead do WhatsApp. */
  first_message?: string;
}

// ── Smart Rules Types & Helpers ────────────────────────────────

interface SystemRules {
  reroute_same_agent: boolean;
  work_hours_enabled: boolean;
  work_hours_start: string;
  work_hours_end: string;
  hot_lead_enabled: boolean;
  hot_lead_score: number;
  auto_redistribute_timeout: number;
}

interface CustomRule {
  id: string;
  name: string;
  condition_field: "source" | "score_min" | "score_max" | "funnel" | "form_response" | "whatsapp_first_message";
  condition_form_id?: string;
  condition_form_source?: "facebook" | "webhook";
  condition_question?: string;
  condition_operator: "equals" | "not_equals" | "contains" | "greater" | "less";
  condition_value: string;
  action: "assign_to" | "route_to_funnel" | "skip";
  agent_id: string;
  funnel_id?: string;
  enabled: boolean;
}

interface SmartRulesData {
  system: SystemRules;
  custom: CustomRule[];
}

function parseSmartRules(raw: any): SmartRulesData {
  const DEFAULT_SYSTEM: SystemRules = {
    reroute_same_agent: false,
    work_hours_enabled: false,
    work_hours_start: "08:00",
    work_hours_end: "18:00",
    hot_lead_enabled: false,
    hot_lead_score: 70,
    auto_redistribute_timeout: 60,
  };

  if (!raw) return { system: DEFAULT_SYSTEM, custom: [] };
  const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (!parsed || typeof parsed !== "object") return { system: DEFAULT_SYSTEM, custom: [] };

  return {
    system: { ...DEFAULT_SYSTEM, ...(parsed.system || {}) },
    custom: Array.isArray(parsed.custom) ? parsed.custom : [],
  };
}

function getCustomRuleFieldValue(field: string, lead: any, rule: CustomRule, webhookToken?: string, firstMessage?: string): any {
  switch (field) {
    case "source": {
      return normalizeLeadSource(lead.source);
    }
    case "score_min": return lead.lead_score || 0;
    case "score_max": return lead.lead_score || 0;
    case "funnel": return lead.funnel_id || "";
    case "whatsapp_first_message": return firstMessage || "";
    case "form_response": {
      const question = rule.condition_question;
      if (!question) return "";
      if (rule.condition_form_source === "facebook") {
        if (String(lead.additional_data?.form_id || "") !== String(rule.condition_form_id || "")) return "";
        const fields = Array.isArray(lead.additional_data?.fields) ? lead.additional_data.fields : [];
        const normalizedQuestion = normalizeComparable(question);
        return fields.find((item: any) => normalizeComparable(item?.name) === normalizedQuestion)?.value ?? "";
      }
      if (rule.condition_form_source === "webhook") {
        if (webhookToken !== rule.condition_form_id) return "";
        return lead.additional_data?.[question] ?? "";
      }
      return lead.additional_data?.[question] ?? "";
    }
    default: return "";
  }
}

function normalizeComparable(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeLeadSource(value: unknown): string {
  const source = normalizeComparable(value);
  if (source.includes("facebook")) return "facebook";
  if (source.includes("whatsapp")) return "whatsapp";
  return source;
}

function evaluateCustomCondition(value: any, operator: string, conditionValue: string): boolean {
  if (Array.isArray(value)) return value.some(item => evaluateCustomCondition(item, operator, conditionValue));
  const strVal = normalizeComparable(value);
  const normalizedCondition = normalizeComparable(conditionValue);
  switch (operator) {
    case "equals": return strVal === normalizedCondition;
    case "not_equals": return strVal !== normalizedCondition;
    case "contains": return normalizedCondition.length > 0 && strVal.includes(normalizedCondition);
    case "greater": return Number(value) > Number(conditionValue);
    case "less": return Number(value) < Number(conditionValue);
    default: return false;
  }
}

const BR_TZ = 'America/Sao_Paulo';
const TIME_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: BR_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const DAY_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: BR_TZ,
  weekday: 'long',
});

function currentTimeBR(now: Date = new Date()): string {
  return TIME_FMT.format(now);
}

function currentDayBR(now: Date = new Date()): string {
  return DAY_FMT.format(now).toLowerCase();
}

function parseTriggers(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter((trigger): trigger is string => typeof trigger === 'string');
  }
  if (typeof raw === 'string') {
    try {
      return parseTriggers(JSON.parse(raw));
    } catch {
      return [raw];
    }
  }
  if (typeof raw === 'object' && Array.isArray(raw.triggers)) {
    return parseTriggers(raw.triggers);
  }
  return [];
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    requireInternalServiceRole(req);
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { lead_id, organization_id, trigger_source, is_redistribution, from_user_id, webhook_token, first_message } = await req.json() as DistributeLeadRequest;

    console.log('Distributing lead:', { lead_id, organization_id, trigger_source });

    // 1. Buscar lead para identificar o source e o funil atual
    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select('source, funnel_id, telefone_lead, email, nome_lead, lead_score, additional_data')
      .eq('id', lead_id)
      .single();

    if (leadError || !lead) {
      console.log('Lead not found');
      return new Response(
        JSON.stringify({ success: false, message: 'Lead not found' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 404 }
      );
    }

    // Calculate lead score if not already set
    if (!lead.lead_score || lead.lead_score === 0) {
      const score = calculateLeadScore({
        telefone_lead: lead.telefone_lead,
        email: lead.email,
        source: lead.source,
        nome_lead: lead.nome_lead,
      });
      await supabase.from('leads').update({ lead_score: score }).eq('id', lead_id);
      console.log(`Calculated lead_score: ${score}`);
    }

    // 2. Buscar configuração da roleta usando hierarquia de especificidade:
    //    (source_type + funnel_id) → (source_type sem funil) → (all + funnel_id) → (all genérico)
    const leadSource = lead.source?.toLowerCase() || '';
    const leadFunnelId: string | null = lead.funnel_id || null;
    let sourceType = 'all';
    
    if (leadSource.includes('whatsapp')) {
      sourceType = 'whatsapp';
    } else if (leadSource.includes('facebook')) {
      sourceType = 'facebook';
    } else if (leadSource.includes('webhook') || leadSource.includes('formulário')) {
      sourceType = 'webhook';
    }

    console.log(`Lead source: "${lead.source}" → sourceType: "${sourceType}", funnel_id: ${leadFunnelId || 'none'}`);

    let config: any = null;

    // ── Hierarquia de busca de roleta (mais específica → mais genérica) ──
    // A roleta mais específica ganha. Prioridades:
    //   P1: webhook_token exato + funil
    //   P2: webhook_token exato (sem funil)
    //   P3: source_type + funil
    //   P4: source_type sem funil
    //   P5: "all" + funil
    //   P6: "all" genérica

    const candidateQueries: Array<{ label: string; promise: Promise<{ data: any }> }> = [];

    // P1 & P2: Roleta específica pelo token do webhook (source_identifiers contém o token)
    if (webhook_token && sourceType === 'webhook') {
      // Buscar todas as configs de webhook ativas da org
      const { data: webhookConfigs } = await supabase
        .from('lead_distribution_configs')
        .select('*')
        .eq('organization_id', organization_id)
        .eq('source_type', 'webhook')
        .eq('is_active', true);

      const matchingByToken = (webhookConfigs || []).filter((c: any) => {
        const ids: string[] = Array.isArray(c.source_identifiers) ? c.source_identifiers : [];
        return ids.includes(webhook_token);
      });

      console.log(`Configs webhook correspondentes ao token informado: ${matchingByToken.length}`);

      // P1: token + funil específico
      if (leadFunnelId) {
        const withFunnel = matchingByToken.find((c: any) => c.funnel_id === leadFunnelId);
        if (withFunnel) {
          config = withFunnel;
          console.log(`Roleta encontrada na prioridade 1 (token + funil): "${config.name}"`);
        }
      }

      // P2: token sem funil
      if (!config) {
        const withoutFunnel = matchingByToken.find((c: any) => !c.funnel_id);
        if (withoutFunnel) {
          config = withoutFunnel;
          console.log(`Roleta encontrada na prioridade 2 (token + sem funil): "${config.name}"`);
        }
      }
    }

    // P3–P6: Busca genérica por source_type / funil (sem token)
    if (!config) {
      const genericCandidates = await Promise.all([
        // P3: source específico + funil específico
        leadFunnelId
          ? supabase
              .from('lead_distribution_configs')
              .select('*')
              .eq('organization_id', organization_id)
              .eq('source_type', sourceType)
              .eq('funnel_id', leadFunnelId)
              .eq('is_active', true)
              .order('created_at', { ascending: true })
              .limit(2)
          : Promise.resolve({ data: null }),

        // Consider destination funnels before generic roulettes. New leads
        // commonly start in the default funnel, so this route must not depend
        // on the lead's current funnel_id.
        supabase
          .from('lead_distribution_configs')
          .select('*')
          .eq('organization_id', organization_id)
          .eq('source_type', sourceType)
          .not('funnel_id', 'is', null)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(2),

        supabase
          .from('lead_distribution_configs')
          .select('*')
          .eq('organization_id', organization_id)
          .eq('source_type', 'all')
          .not('funnel_id', 'is', null)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(2),

        // P4: source específico sem funil
        supabase
          .from('lead_distribution_configs')
          .select('*')
          .eq('organization_id', organization_id)
          .eq('source_type', sourceType)
          .is('funnel_id', null)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(2),

        // P5: source "all" + funil específico
        leadFunnelId
          ? supabase
              .from('lead_distribution_configs')
              .select('*')
              .eq('organization_id', organization_id)
              .eq('source_type', 'all')
              .eq('funnel_id', leadFunnelId)
              .eq('is_active', true)
              .order('created_at', { ascending: true })
              .limit(2)
          : Promise.resolve({ data: null }),

        // P6: source "all" sem funil (roleta genérica)
        supabase
          .from('lead_distribution_configs')
          .select('*')
          .eq('organization_id', organization_id)
          .eq('source_type', 'all')
          .is('funnel_id', null)
          .eq('is_active', true)
          .order('created_at', { ascending: true })
          .limit(2),
      ]);

      const genericLabels = [
        `source="${sourceType}" + funnel_id="${leadFunnelId}"`,
        `source="${sourceType}" + configured destination funnel`,
        `source="all" + configured destination funnel`,
        `source="${sourceType}" + sem funil`,
        `source="all" + funnel_id="${leadFunnelId}"`,
        `source="all" + sem funil (genérica)`,
      ];

      for (let i = 0; i < genericCandidates.length; i++) {
        const result = genericCandidates[i].data;
        // Roletas duplicadas no mesmo escopo não podem zerar a distribuição:
        // usa a mais antiga. Só recusa quando há candidatos de funis diferentes.
        let candidate: any = null;
        if (Array.isArray(result)) {
          if (result.length > 0) {
            const sameFunnel = result.every((c: any) => c.funnel_id === result[0].funnel_id);
            if (sameFunnel) {
              if (result.length > 1) {
                console.warn(`Roletas duplicadas no mesmo escopo (${genericLabels[i]}); usando a mais antiga "${result[0].name}"`);
              }
              candidate = result[0];
            } else {
              console.warn(`Skipping ambiguous destination roulette route (${result.length} candidates em funis diferentes)`);
            }
          }
        } else {
          candidate = result;
        }
        if (candidate) {
          config = candidate;
          console.log(`Roleta encontrada na prioridade ${i + 3}: ${genericLabels[i]} → "${config.name}"`);
          break;
        }
        console.log(`Prioridade ${i + 3} sem resultado: ${genericLabels[i]}`);
      }
    }

    if (config) {
      console.log(`Using config: "${config.name}" (${config.distribution_method}), team_id: ${config.team_id || 'none'}`);
    }

    if (!config) {
      console.log('No active distribution config found for source:', sourceType);
      return new Response(
        JSON.stringify({ success: false, message: 'Distribution not configured or not active' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 2.5. Evaluate filter_rules against lead
    const filterRules = config.filter_rules as any;
    if (filterRules?.conditions?.length > 0) {
      const passesFilter = evaluateFilterRules(filterRules, lead);
      if (!passesFilter) {
        console.log(`Lead does not pass filter rules for config "${config.name}", skipping`);
        return new Response(
          JSON.stringify({ success: false, message: 'Lead filtered out by distribution rules' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      console.log(`Lead passes filter rules for config "${config.name}"`);
    }

    // 2.6. Execute smart rules (custom rules, hot lead, reroute, work hours)
    const smartRules = parseSmartRules(config.smart_rules);
    const leadScore = lead.lead_score || 0;

    // ── Custom Rules ──
    let forcedAgentId: string | null = null;
    let targetFunnelId: string | null = null;
    let targetFunnelStageId: string | null = null;
    let leadSkipped = false;

    for (const rule of smartRules.custom) {
      if (!rule.enabled) continue;
      if (rule.condition_field === "whatsapp_first_message" && (trigger_source !== "whatsapp" || !first_message)) continue;
      const fieldValue = getCustomRuleFieldValue(rule.condition_field, lead, rule, webhook_token, first_message);
      const conditionValue = rule.condition_field === "source" ? normalizeLeadSource(rule.condition_value) : rule.condition_value;
      const matches = evaluateCustomCondition(fieldValue, rule.condition_operator, conditionValue);

      if (matches) {
        console.log(`[SmartRules] Custom rule "${rule.name}" matched: ${rule.condition_field} ${rule.condition_operator} ${rule.condition_value}`);
        if (rule.action === "skip") {
          console.log(`[SmartRules] Lead skipped by custom rule "${rule.name}"`);
          leadSkipped = true;
          break;
        }
        if (rule.action === "assign_to" && rule.agent_id) {
          forcedAgentId = rule.agent_id;
          console.log(`[SmartRules] Custom rule forces assignment to agent ${rule.agent_id}`);
          break;
        }
        if (rule.action === "route_to_funnel" && rule.funnel_id) {
          targetFunnelId = rule.funnel_id;
          console.log(`[SmartRules] Custom rule routes lead to funnel ${rule.funnel_id}`);
          break;
        }
      }
    }

    if (leadSkipped) {
      return new Response(
        JSON.stringify({ success: false, message: 'Lead skipped by custom smart rule' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (targetFunnelId) {
      const { data: targetFunnel, error: funnelError } = await supabase
        .from('sales_funnels')
        .select('id')
        .eq('id', targetFunnelId)
        .eq('organization_id', organization_id)
        .maybeSingle();
      if (funnelError || !targetFunnel) {
        console.error('[SmartRules] Target funnel is invalid for this organization:', funnelError);
        return new Response(
          JSON.stringify({ success: false, message: 'Target funnel is invalid' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      const { data: firstStage, error: stageError } = await supabase
        .from('funnel_stages')
        .select('id')
        .eq('funnel_id', targetFunnelId)
        .not('stage_type', 'in', '("won","lost")')
        .order('position', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (stageError || !firstStage) {
        console.error('[SmartRules] Target funnel has no valid first stage:', stageError);
        return new Response(
          JSON.stringify({ success: false, message: 'Target funnel has no stages' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      targetFunnelStageId = firstStage.id;
      lead.funnel_id = targetFunnelId;
    }

    // ── Hot Lead Check ──
    const isHotLead = smartRules.system.hot_lead_enabled && leadScore >= smartRules.system.hot_lead_score;
    if (isHotLead) {
      console.log(`[SmartRules] Hot lead detected (score: ${leadScore} >= ${smartRules.system.hot_lead_score})`);
    }

    // ── Reroute Same Agent ──
    if (!forcedAgentId && smartRules.system.reroute_same_agent) {
      const { data: prevHistory } = await supabase
        .from('lead_distribution_history')
        .select('to_user_id')
        .eq('lead_id', lead_id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (prevHistory?.to_user_id) {
        forcedAgentId = prevHistory.to_user_id;
        console.log(`[SmartRules] Rerouting to previous agent: ${prevHistory.to_user_id}`);
      }
    }

    // ── Work Hours Check ──
    if (!isHotLead && smartRules.system.work_hours_enabled) {
      const currentTime = currentTimeBR();
      if (currentTime < smartRules.system.work_hours_start || currentTime > smartRules.system.work_hours_end) {
        console.log(`[SmartRules] Outside work hours (${currentTime} not in ${smartRules.system.work_hours_start}-${smartRules.system.work_hours_end}), queuing lead`);
        return new Response(
          JSON.stringify({ success: false, message: 'Outside work hours, lead queued for next business hours' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // 3. Mapear trigger_source para tipo de trigger correto
    const triggerTypeMap: Record<string, string> = {
      'facebook': 'new_lead',
      'whatsapp': 'new_lead', 
      'webhook': 'new_lead',
      'manual': 'manual',
      'auto_redistribution': 'auto_redistribution',
      'new_lead': 'new_lead'
    };
    
    const mappedTrigger = triggerTypeMap[trigger_source] || trigger_source;
    
    // Verificar se o trigger está habilitado
    const triggers = parseTriggers(config.triggers);
    // Redistribuição automática é ligada pelo campo auto_redistribute da roleta: a tela só grava
    // triggers=['new_lead'], então exigir 'auto_redistribution' em triggers nunca é atendido.
    const autoRedistributionAllowed = mappedTrigger === 'auto_redistribution' && config.auto_redistribute === true;
    if (!triggers.includes(mappedTrigger) && !autoRedistributionAllowed) {
      console.log('Trigger not enabled:', mappedTrigger, 'for trigger_source:', trigger_source);
      return new Response(
        JSON.stringify({ success: false, message: `Trigger ${mappedTrigger} not enabled` }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. Se há team_id configurado, buscar membros da equipe
    let eligibleAgentIds = config.eligible_agents as string[] | null;
    const teamId = config.team_id as string | null;

    if (teamId) {
      console.log(`Filtering by team_id: ${teamId}`);
      
      const { data: teamMembers, error: teamMembersError } = await supabase
        .from('team_members')
        .select('user_id')
        .eq('team_id', teamId);

      if (teamMembersError) {
        console.error('Error fetching team members, ignoring team filter:', teamMembersError);
      } else if (teamMembers && teamMembers.length > 0) {
        const teamMemberIds = teamMembers.map(tm => tm.user_id);
        console.log(`Team has ${teamMemberIds.length} members:`, teamMemberIds);
        
        // Se já havia agentes elegíveis, fazer interseção
        if (eligibleAgentIds && eligibleAgentIds.length > 0) {
          const intersection = eligibleAgentIds.filter(id => teamMemberIds.includes(id));
          if (intersection.length > 0) {
            eligibleAgentIds = intersection;
          } else {
            console.warn(`Team ${teamId} has no overlap with eligible_agents; using configured eligible agents`);
          }
        } else {
          eligibleAgentIds = teamMemberIds;
        }
        
        console.log(`Filtered eligible agents: ${eligibleAgentIds.length}`);
      } else {
        if (eligibleAgentIds && eligibleAgentIds.length > 0) {
          console.warn(`Team ${teamId} has no members; using configured eligible agents`);
        } else {
          console.log('Team has no members and no eligible agents configured');
          return new Response(
            JSON.stringify({ success: false, message: 'Team has no members' }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }
    }

    // 5. Buscar agentes disponíveis
    console.log('Eligible agent IDs:', eligibleAgentIds);
    let availableAgents = await getAvailableAgents(supabase, organization_id, eligibleAgentIds);
    
    // Redistribuir para quem já tinha o lead não resolve nada: tira o corretor anterior quando há outro.
    if (is_redistribution && from_user_id && availableAgents.length > 1) {
      availableAgents = availableAgents.filter((a: any) => a.user_id !== from_user_id);
    }

    console.log(`Found ${availableAgents.length} available agents:`, availableAgents.map(a => a.full_name || a.email));
    
    if (availableAgents.length === 0) {
      console.log('No available agents found');
      return new Response(
        JSON.stringify({ success: false, message: 'No available agents' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 6. Selecionar agente baseado no método de distribuição (ou usar agente forçado pelas smart rules)
    let selectedAgent: any = null;

    if (forcedAgentId) {
      // Verify the forced agent is actually available
      selectedAgent = availableAgents.find((a: any) => a.user_id === forcedAgentId) || null;
      if (selectedAgent) {
        console.log(`[SmartRules] Using forced agent: ${selectedAgent.full_name || selectedAgent.email}`);
      } else {
        console.log(`[SmartRules] Forced agent ${forcedAgentId} not available, falling back to normal selection`);
      }
    }

    if (!selectedAgent) {
      selectedAgent = await selectAgent(
        supabase,
        availableAgents,
        config.distribution_method,
        organization_id,
        config.id,
        config.distribution_weights
      );
    }

    if (!selectedAgent) {
      console.log('Could not select an agent');
      return new Response(
        JSON.stringify({ success: false, message: 'Could not select an agent' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 7. Atribuir lead ao agente e mover para o funil/estágio correto da roleta
    const leadUpdate: Record<string, any> = {
      responsavel_user_id: selectedAgent.user_id,
      responsavel: selectedAgent.full_name || selectedAgent.email, // Mantém TEXT para compatibilidade
    };

    // Se a config tem funil definido, mover o lead para o funil/estágio correto
    if (targetFunnelId && targetFunnelStageId) {
      leadUpdate.funnel_id = targetFunnelId;
      leadUpdate.funnel_stage_id = targetFunnelStageId;
      leadUpdate.stage = targetFunnelStageId;
      leadUpdate.position = 0;
      console.log(`Setting funnel_id=${targetFunnelId}, funnel_stage_id=${targetFunnelStageId} (from smart rule)`);
    } else if (config.funnel_id) {
      leadUpdate.funnel_id = config.funnel_id;

      if (config.funnel_stage_id) {
        // Usar estágio específico definido na roleta
        leadUpdate.funnel_stage_id = config.funnel_stage_id;
        console.log(`Setting funnel_id=${config.funnel_id}, funnel_stage_id=${config.funnel_stage_id} (from config)`);
      } else {
        // Buscar o primeiro estágio ativo do funil (menor position, sem won/lost)
        const { data: firstStage } = await supabase
          .from('funnel_stages')
          .select('id, name, position')
          .eq('funnel_id', config.funnel_id)
          .not('stage_type', 'in', '("won","lost")')
          .order('position', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (firstStage) {
          leadUpdate.funnel_stage_id = firstStage.id;
          console.log(`Setting funnel_id=${config.funnel_id}, funnel_stage_id=${firstStage.id} (first stage: "${firstStage.name}")`);
        } else {
          console.log(`Funnel ${config.funnel_id} has no active stages, skipping funnel_stage_id`);
        }
      }
    }

    const { error: updateError } = await supabase
      .from('leads')
      .update(leadUpdate)
      .eq('id', lead_id);

    if (updateError) {
      console.error('Error updating lead:', updateError);
      return new Response(
        JSON.stringify({ success: false, error: updateError.message }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      );
    }

    // 8. Registrar no histórico
    const { error: historyError } = await supabase
      .from('lead_distribution_history')
      .insert({
        lead_id,
        organization_id,
        config_id: config.id,  // isola o round-robin por roleta
        from_user_id: from_user_id || null,
        to_user_id: selectedAgent.user_id,
        distribution_method: config.distribution_method,
        trigger_source,
        is_redistribution: is_redistribution || false,
      });

    if (historyError) {
      // Logar detalhes completos para diagnóstico
      console.error('[HISTORY] Error recording distribution history:', JSON.stringify(historyError));
      console.error('[HISTORY] Attempted insert: lead_id=' + lead_id + ' org=' + organization_id + ' to=' + selectedAgent.user_id + ' config=' + config.id);
    } else {
      console.log('[HISTORY] Distribution recorded: lead=' + lead_id + ' → agent=' + selectedAgent.user_id + ' (config=' + config.id + ')');
    }

    console.log('Lead distributed successfully to:', selectedAgent.full_name || selectedAgent.email, '(UUID:', selectedAgent.user_id, ')');

    return new Response(
      JSON.stringify({ 
        success: true, 
        agent: selectedAgent.full_name || selectedAgent.email,
        agent_user_id: selectedAgent.user_id,
        method: config.distribution_method 
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    const authResponse = authorizationErrorResponse(error, corsHeaders);
    if (authResponse) return authResponse;
    console.error('Error in distribute-lead function:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});

async function getAvailableAgents(supabase: any, organization_id: string, eligibleAgentIds?: string[] | null) {
  // 1. Buscar agent_distribution_settings — ORDER BY user_id garante ordem estável para round-robin
  let settingsQuery = supabase
    .from('agent_distribution_settings')
    .select('*')
    .eq('organization_id', organization_id)
    .eq('is_active', true)
    // is_paused não é filtrado aqui: pausa com pause_until vencido deve voltar sozinha (ver filtro abaixo).
    .order('user_id', { ascending: true });

  // Se há lista de agentes elegíveis, filtrar por ela
  if (eligibleAgentIds && eligibleAgentIds.length > 0) {
    settingsQuery = settingsQuery.in('user_id', eligibleAgentIds);
  }

  let { data: settings, error: settingsError } = await settingsQuery;

  // Fallback: se nenhum agente tem agent_distribution_settings configurado,
  // criar entradas virtuais para os membros elegíveis da organização
  if (settingsError || !settings || settings.length === 0) {
    console.warn('No agent_distribution_settings found, falling back to organization_members');

    let membersQuery = supabase
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', organization_id)
      .eq('is_active', true)
      .order('user_id', { ascending: true });

    if (eligibleAgentIds && eligibleAgentIds.length > 0) {
      membersQuery = membersQuery.in('user_id', eligibleAgentIds);
    }

    const { data: orgMembers, error: membersError } = await membersQuery;
    if (membersError || !orgMembers || orgMembers.length === 0) {
      console.error('No organization members found:', membersError);
      return [];
    }

    // Criar settings virtuais com valores padrão (sem limite de capacidade)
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

  // 2. Buscar profiles para cada user_id
  // Quem saiu da organização (membro inativo ou sem vínculo) não recebe leads, mesmo que ainda
  // tenha configuração de roleta antiga (agent_distribution_settings / eligible_agents).
  const { data: activeMembers } = await supabase
    .from('organization_members')
    .select('user_id')
    .eq('organization_id', organization_id)
    .eq('is_active', true)
    .in('user_id', settings.map((s: any) => s.user_id));
  const activeMemberIds = new Set((activeMembers || []).map((m: any) => m.user_id));
  settings = settings.filter((s: any) => activeMemberIds.has(s.user_id));

  const userIds = settings.map((s: any) => s.user_id);
  const { data: profiles } = await supabase
    .from('profiles')
    .select('user_id, full_name')
    .in('user_id', userIds);

  // 3. Buscar organization_members para cada user_id
  const { data: members } = await supabase
    .from('organization_members')
    .select('user_id, email')
    .in('user_id', userIds)
    .eq('organization_id', organization_id);

  // 4. Criar mapas para fácil acesso
  const profilesMap = new Map();
  if (profiles) {
    profiles.forEach((p: any) => profilesMap.set(p.user_id, p));
  }

  const membersMap = new Map();
  if (members) {
    members.forEach((m: any) => membersMap.set(m.user_id, m));
  }

  const now = new Date();
  const currentDay = currentDayBR(now);
  const currentTime = currentTimeBR(now);

  // 5. Filtrar agentes disponíveis - ATUALIZADO: usar responsavel_user_id
  const available = [];
  for (const agent of settings) {
    const profile = profilesMap.get(agent.user_id);
    const member = membersMap.get(agent.user_id);
    // Verificar pause_until
    if (agent.pause_until && new Date(agent.pause_until) > now) {
      continue;
    }
    // Pausado sem prazo, ou com prazo que ainda não venceu, continua fora do rodízio.
    // Pausa com pause_until já vencido não trava mais o corretor.
    if (agent.is_paused && !(agent.pause_until && new Date(agent.pause_until) <= now)) {
      continue;
    }

    // Verificar horário de trabalho
    const workingHours = agent.working_hours as any;
    if (workingHours && workingHours[currentDay]) {
      const { start, end } = workingHours[currentDay];
      if (currentTime < start || currentTime > end) {
        continue;
      }
    }

    const agentName = profile?.full_name || member?.email;
    console.log(`Agent ${agentName} (${agent.user_id}): available (unlimited capacity)`);

    available.push({
      user_id: agent.user_id,
      full_name: profile?.full_name,
      email: member?.email,
      priority_weight: agent.priority_weight,
      current_load: 0,
      max_capacity: 0,
    });
  }

  return available;
}

async function selectConversionPriority(supabase: any, agents: any[], organization_id: string): Promise<any> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  // Count won leads per agent in last 30 days
  const { data: wonLeads } = await supabase
    .from('leads')
    .select('responsavel_user_id, funnel_stages!inner(stage_type)')
    .eq('organization_id', organization_id)
    .not('responsavel_user_id', 'is', null)
    .gte('updated_at', thirtyDaysAgo);

  // Filter only won leads from the join
  const wonCount = new Map<string, number>();
  for (const lead of wonLeads || []) {
    const stage = (lead as any).funnel_stages;
    if (stage?.stage_type === 'won') {
      wonCount.set(lead.responsavel_user_id, (wonCount.get(lead.responsavel_user_id) || 0) + 1);
    }
  }

  // Count total assigned per agent in last 30 days
  const { data: history } = await supabase
    .from('lead_distribution_history')
    .select('to_user_id')
    .eq('organization_id', organization_id)
    .gte('created_at', thirtyDaysAgo);

  const assignedCount = new Map<string, number>();
  for (const row of history || []) {
    assignedCount.set(row.to_user_id, (assignedCount.get(row.to_user_id) || 0) + 1);
  }

  // Select agent with highest conversion rate (minimum 3 assignments to qualify)
  let bestAgent = agents[0];
  let bestRate = -1;

  for (const agent of agents) {
    const assigned = assignedCount.get(agent.user_id) || 0;
    const won = wonCount.get(agent.user_id) || 0;
    const rate = assigned >= 3 ? won / assigned : 0;
    console.log(`[SmartAI] Agent ${agent.full_name || agent.email}: ${won}/${assigned} conversions (rate: ${(rate * 100).toFixed(1)}%)`);
    if (rate > bestRate) {
      bestRate = rate;
      bestAgent = agent;
    }
  }

  console.log(`[SmartAI] Selected: ${bestAgent.full_name || bestAgent.email} (rate: ${(bestRate * 100).toFixed(1)}%)`);
  return bestAgent;
}

async function selectAgent(
  supabase: any,
  agents: any[],
  method: string,
  organization_id: string,
  config_id?: string,
  distributionWeights?: unknown,
) {
  switch (method) {
    case 'round_robin':
      return selectRoundRobin(supabase, agents, organization_id, config_id);

    case 'weighted':
      return selectWeighted(supabase, agents, organization_id, config_id, distributionWeights);

    case 'load_based':
      return selectLoadBased(agents);

    case 'random':
      return selectRandom(agents);

    case 'conversion_priority':
      return selectConversionPriority(supabase, agents, organization_id);

    default:
      return selectRoundRobin(supabase, agents, organization_id, config_id);
  }
}

async function selectRoundRobin(supabase: any, agents: any[], organization_id: string, config_id?: string) {
  // Buscar os últimos 50 registros de distribuição desta ROLETA ESPECÍFICA
  // Filtrar por config_id garante que rolettas distintas não interferem entre si
  // (agents[] já está ordenado por user_id — ordem estável garantida pelo getAvailableAgents)
  let historyQuery = supabase
    .from('lead_distribution_history')
    .select('to_user_id')
    .eq('organization_id', organization_id)
    .order('created_at', { ascending: false })
    .limit(50);

  // Filtrar por esta roleta se config_id estiver disponível
  if (config_id) {
    historyQuery = historyQuery.eq('config_id', config_id);
  }

  const { data: recentHistory, error: historyFetchError } = await historyQuery;

  if (historyFetchError) {
    console.error('[RoundRobin] Error fetching history:', JSON.stringify(historyFetchError));
  }

  if (!recentHistory || recentHistory.length === 0) {
    // Sem histórico: começar pelo primeiro agente
    console.log(`[RoundRobin] No history found (config_id=${config_id || 'none'}), starting from agents[0]: ${agents[0]?.user_id}`);
    return agents[0];
  }

  console.log(`[RoundRobin] Found ${recentHistory.length} history records. Last to_user_id: ${recentHistory[0]?.to_user_id}`);
  console.log(`[RoundRobin] Available agents (${agents.length}): ${agents.map(a => a.user_id).join(', ')}`);

  // Percorrer o histórico recente e encontrar o ÚLTIMO agente que ainda está disponível
  // Isso corrige o bug onde findIndex retorna -1 (agente cheio/pausado) causando nextIndex=0 sempre
  for (const record of recentHistory) {
    const lastIndex = agents.findIndex(a => a.user_id === record.to_user_id);
    if (lastIndex !== -1) {
      // Encontrou o último agente disponível no histórico
      const nextIndex = (lastIndex + 1) % agents.length;
      const selected = agents[nextIndex];
      console.log(`[RoundRobin] Last available in history: index=${lastIndex} (${record.to_user_id}), next: index=${nextIndex} (${selected.user_id})`);
      return selected;
    }
  }

  // Nenhum agente do histórico recente está disponível — começar do início
  console.log('[RoundRobin] No recent history agent is available, starting from agents[0]:', agents[0]?.user_id);
  return agents[0];
}

async function selectWeighted(
  supabase: any,
  agents: any[],
  organizationId: string,
  configId?: string,
  distributionWeights?: unknown,
) {
  // A fatia de cada colaborador vale para o dia (horário de Brasília): a média do dia fecha no percentual.
  let query = supabase
    .from('lead_distribution_history')
    .select('to_user_id, created_at')
    .eq('organization_id', organizationId)
    .gte('created_at', startOfBrazilDayIso(new Date()))
    .order('created_at', { ascending: false })
    .limit(20000);
  if (configId) query = query.eq('config_id', configId);

  const { data: history, error } = await query;
  if (error) console.error('[Weighted] Error fetching history:', error);
  const counts = new Map<string, number>();
  const lastAssigned = new Map<string, number>();
  for (const record of history || []) {
    counts.set(record.to_user_id, (counts.get(record.to_user_id) || 0) + 1);
    // Lista em ordem decrescente: a primeira ocorrência de cada colaborador é a mais recente.
    if (!lastAssigned.has(record.to_user_id)) {
      lastAssigned.set(record.to_user_id, new Date(record.created_at).getTime());
    }
  }
  // Ordem decrescente: os primeiros são os leads mais recentes (usado para o limite de leads seguidos).
  const recentUserIds: string[] = (history || []).slice(0, 2).map((record: { to_user_id: string }) => record.to_user_id);
  return selectByPercentage(agents, distributionWeights, counts, lastAssigned, recentUserIds);
}

/** Início do dia atual no horário de Brasília (America/Sao_Paulo, UTC-03), em ISO. */
function startOfBrazilDayIso(now: Date): string {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${day}T00:00:00-03:00`).toISOString();
}

function selectLoadBased(agents: any[]) {
  // Selecionar agente com menor carga atual
  return agents.reduce((min, agent) => 
    agent.current_load < min.current_load ? agent : min
  );
}

function selectRandom(agents: any[]) {
  return agents[Math.floor(Math.random() * agents.length)];
}

function calculateLeadScore(input: { telefone_lead?: string; email?: string; source?: string; nome_lead?: string }): number {
  let score = 0;
  if (input.telefone_lead && input.telefone_lead.replace(/\D/g, '').length >= 10) score += 30;
  if (input.email && input.email.includes('@')) score += 20;
  if (input.source === 'facebook') score += 20;
  if (input.source === 'formulario' || input.source === 'site') score += 15;
  if (input.nome_lead && input.nome_lead.trim().split(/\s+/).length >= 2) score += 15;
  return Math.min(score, 100);
}

function evaluateFilterRules(rules: any, lead: any): boolean {
  const { logic, conditions } = rules;
  if (!conditions?.length) return true;

  const supportedFields = new Set([
    'source_type',
    'lead_score',
    'telefone_lead',
    'email_lead',
  ]);

  const applicableConditions = conditions.filter((cond: any) => {
    if (supportedFields.has(cond?.field)) return true;

    // Configurações antigas podem conter regras de roteamento por resposta de
    // formulário (form_response + target_user_id). Esse formato nunca foi um
    // filtro compatível com esta função. Ele deve ser ignorado, pois tratá-lo
    // como valor nulo bloqueia silenciosamente todos os leads da roleta.
    console.warn(`[FilterRules] Ignoring unsupported legacy field: ${cond?.field || 'unknown'}`);
    return false;
  });

  if (applicableConditions.length === 0) return true;

  const results = applicableConditions.map((cond: any) => {
    const { field, operator, value } = cond;
    const leadValue = getLeadFieldValue(field, lead);

    switch (operator) {
      case 'equals': return String(leadValue) === String(value);
      case 'not_equals': return String(leadValue) !== String(value);
      case 'gte': return Number(leadValue) >= Number(value);
      case 'lte': return Number(leadValue) <= Number(value);
      case 'exists': return leadValue !== null && leadValue !== undefined && leadValue !== '';
      default: return true;
    }
  });

  return logic === 'OR' ? results.some(Boolean) : results.every(Boolean);
}

function getLeadFieldValue(field: string, lead: any): any {
  switch (field) {
    case 'source_type': return lead.source || '';
    case 'lead_score': return lead.lead_score || 0;
    case 'telefone_lead': return lead.telefone_lead || '';
    case 'email_lead': return lead.email || '';
    default: return null;
  }
}

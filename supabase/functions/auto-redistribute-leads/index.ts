import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.81.0";
import { rejectUnauthorizedCron } from "../_shared/cron-auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// MA Financeira: organização piloto da redistribuição por tempo.
const AUTO_REDISTRIBUTE_PILOT_ORG_IDS: string[] = ['f5e537c7-bc3c-4ab0-a27f-9281fd8a915a'];
const AUTO_REDISTRIBUTE_MAX_AGE_HOURS = 24;
const AUTO_REDISTRIBUTE_MAX_PER_RUN = 10;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const unauthorized = rejectUnauthorizedCron(req);
  if (unauthorized) return unauthorized;

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const now = new Date();
    console.log(`🔄 [auto-redistribute-leads] Verificando redistribuições às: ${now.toISOString()}`);

    // 1. Buscar todas as configs com auto_redistribute ativo e timeout definido
    const { data: configs, error: configsError } = await supabase
      .from('lead_distribution_configs')
      .select('id, organization_id, redistribution_timeout_minutes, is_active, triggers')
      .eq('auto_redistribute', true)
      .eq('is_active', true)
      .gt('redistribution_timeout_minutes', 0);

    if (configsError) throw configsError;
    if (!configs || configs.length === 0) {
      console.log('✅ Nenhuma roleta com auto-redistribuição ativa');
      return new Response(JSON.stringify({ success: true, redistributed: 0 }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`📋 ${configs.length} roleta(s) com auto-redistribuição ativa`);

    let totalRedistributed = 0;

    for (const config of configs) {
      // Piloto: a redistribuição por tempo só roda nas organizações listadas. Para expandir, inclua o id aqui.
      if (!AUTO_REDISTRIBUTE_PILOT_ORG_IDS.includes(config.organization_id)) {
        console.log(`⏭️ Config ${config.id}: organização fora do piloto de redistribuição por tempo, pulando`);
        continue;
      }

      const timeoutMs = config.redistribution_timeout_minutes * 60 * 1000;
      const cutoffTime = new Date(now.getTime() - timeoutMs).toISOString();

      // 2. Para esta config, buscar distribuições mais recentes por lead
      //    (apenas a última distribuição para cada lead nesta roleta)
      // Só distribuições recentes: leads antigos não são redistribuídos automaticamente.
      const historySince = new Date(now.getTime() - AUTO_REDISTRIBUTE_MAX_AGE_HOURS * 60 * 60 * 1000).toISOString();
      const { data: recentDistributions, error: distError } = await supabase
        .from('lead_distribution_history')
        .select('lead_id, to_user_id, created_at, is_redistribution')
        .eq('organization_id', config.organization_id)
        .eq('config_id', config.id)
        .gte('created_at', historySince)
        .order('created_at', { ascending: false });

      if (distError) {
        console.error(`❌ Erro ao buscar histórico para config ${config.id}:`, distError);
        continue;
      }
      if (!recentDistributions || recentDistributions.length === 0) continue;

      // Pegar a distribuição mais recente por lead
      const latestByLead = new Map<string, typeof recentDistributions[0]>();
      const alreadyRedistributed = new Set<string>();
      for (const row of recentDistributions) {
        if (!latestByLead.has(row.lead_id)) {
          latestByLead.set(row.lead_id, row);
        }
        if (row.is_redistribution) alreadyRedistributed.add(row.lead_id);
      }

      // 3. Filtrar: distribuições mais antigas que o cutoff (sem interação no prazo)
      const eligibleLeadIds: string[] = [];
      const eligibleFromUserIds: Record<string, string> = {};
      for (const [leadId, row] of latestByLead.entries()) {
        if (row.created_at < cutoffTime) {
          eligibleLeadIds.push(leadId);
          eligibleFromUserIds[leadId] = row.to_user_id;
        }
      }

      if (eligibleLeadIds.length === 0) continue;

      // 4. Verificar se houve atividade nos leads elegíveis após a última distribuição
      //    (se houve atividade, o colaborador interagiu — não redistribuir)
      const { data: activities } = await supabase
        .from('lead_activities')
        .select('lead_id, created_at')
        .in('lead_id', eligibleLeadIds)
        .gte('created_at', cutoffTime);

      const leadsWithActivity = new Set((activities || []).map((a: any) => a.lead_id));

      // Filtrar leads sem atividade recente
      const withoutActivity = eligibleLeadIds
        .filter(id => !leadsWithActivity.has(id) && !alreadyRedistributed.has(id))
        .sort((x, y) => (latestByLead.get(x)!.created_at < latestByLead.get(y)!.created_at ? -1 : 1))
        .slice(0, 150);
      if (withoutActivity.length === 0) continue;

      // lead_activities só guarda notas e agendamentos. Antes de tirar o lead do corretor, confere se ele
      // respondeu no WhatsApp, mexeu no lead, ou se o lead já foi fechado ou reatribuído.
      const { data: closedStages } = await supabase
        .from('funnel_stages')
        .select('id, sales_funnels!inner(organization_id)')
        .eq('sales_funnels.organization_id', config.organization_id)
        .in('stage_type', ['won', 'lost']);
      const closedStageIds = new Set((closedStages || []).map((s: { id: string }) => s.id));

      const { data: leadRows } = await supabase
        .from('leads')
        .select('id, responsavel_user_id, updated_at, funnel_stage_id')
        .in('id', withoutActivity);
      const leadById = new Map((leadRows || []).map((l: any) => [l.id, l]));

      const { data: outbound } = await supabase
        .from('mensagens_chat')
        .select('id_lead, data_hora')
        .in('id_lead', withoutActivity)
        .eq('direcao', 'SAIDA')
        .gte('data_hora', historySince);

      // Só a primeira etapa (Novo Lead) de cada funil entra na roleta. Leads que o responsável
      // já avançou (Qualificação, Agendamento etc.) ficam com ele.
      const firstStageIds = await getFirstStageIds(supabase, config.organization_id);

      const leadsToRedistribute = withoutActivity
        .filter((id) => {
          const row = latestByLead.get(id)!;
          const lead: any = leadById.get(id);
          if (!lead) return false;
          if (!lead.funnel_stage_id || !firstStageIds.has(lead.funnel_stage_id)) return false;
          if (lead.responsavel_user_id !== row.to_user_id) return false;
          if (lead.funnel_stage_id && closedStageIds.has(lead.funnel_stage_id)) return false;
          if (new Date(lead.updated_at).getTime() > new Date(row.created_at).getTime() + 5 * 60 * 1000) return false;
          return !(outbound || []).some((m: any) => m.id_lead === id && m.data_hora > row.created_at);
        })
        .sort((x, y) => (latestByLead.get(x)!.created_at < latestByLead.get(y)!.created_at ? -1 : 1))
        .slice(0, AUTO_REDISTRIBUTE_MAX_PER_RUN);

      if (leadsToRedistribute.length === 0) continue;

      console.log(`🔁 Config ${config.id}: ${leadsToRedistribute.length} lead(s) para redistribuir`);

      // 5. Buscar a URL do projeto para chamar distribute-lead
      const projectUrl = supabaseUrl.replace('/rest/v1', '');

      // 6. Redistribuir cada lead elegível
      for (const leadId of leadsToRedistribute) {
        try {
          const fromUserId = eligibleFromUserIds[leadId];

          const resp = await fetch(`${projectUrl}/functions/v1/distribute-lead`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${supabaseKey}`,
            },
            body: JSON.stringify({
              lead_id: leadId,
              organization_id: config.organization_id,
              trigger_source: 'auto_redistribution',
              is_redistribution: true,
              from_user_id: fromUserId || null,
            }),
          });

          if (!resp.ok) {
            const errText = await resp.text();
            console.error(`❌ Falha ao redistribuir lead ${leadId}: ${errText}`);
          } else {
            const result = await resp.json();
            if (result.success) {
              console.log(`✅ Lead ${leadId} redistribuído com sucesso`);
              totalRedistributed++;
            } else {
              console.warn(`⚠️ distribute-lead retornou falha para lead ${leadId}: ${result.message || result.error}`);
            }
          }
        } catch (leadErr) {
          console.error(`❌ Erro ao redistribuir lead ${leadId}:`, leadErr);
        }
      }
    }

    // ═══════════════════════════════════════════════════════════════
    // PHASE 2: Distribuir leads que NUNCA foram atribuídos (sem dono)
    // ═══════════════════════════════════════════════════════════════
    const UNASSIGNED_LIMIT = 20;
    // Só leads recentes: o backlog antigo sem dono não deve ser redistribuído automaticamente.
    const UNASSIGNED_MAX_AGE_HOURS = 48;
    const unassignedSince = new Date(now.getTime() - UNASSIGNED_MAX_AGE_HOURS * 60 * 60 * 1000).toISOString();

    // Buscar orgs que têm pelo menos uma roleta ativa
    const { data: orgsWithConfigs } = await supabase
      .from('lead_distribution_configs')
      .select('organization_id')
      .eq('is_active', true);

    const uniqueOrgIds = [...new Set((orgsWithConfigs || []).map((c: any) => c.organization_id))];
    const projectUrl = supabaseUrl.replace('/rest/v1', '');

    console.log(`📋 [PHASE 2] ${uniqueOrgIds.length} organização(ões) com roletas ativas`);

    for (const orgId of uniqueOrgIds) {
      try {
        // Só leads na primeira etapa (Novo Lead) de cada funil entram na roleta.
        const firstStageIds = await getFirstStageIds(supabase, orgId);
        if (firstStageIds.size === 0) continue;

        // Buscar leads sem dono que estejam na primeira etapa de algum funil.
        const { data: unassignedLeads } = await supabase
          .from('leads')
          .select('id')
          .eq('organization_id', orgId)
          .is('responsavel_user_id', null)
          .in('funnel_stage_id', [...firstStageIds])
          .gte('created_at', unassignedSince)
          .order('created_at', { ascending: true })
          .limit(UNASSIGNED_LIMIT);

        if (!unassignedLeads || unassignedLeads.length === 0) continue;

        console.log(`📋 [PHASE 2] Org ${orgId}: ${unassignedLeads.length} lead(s) sem dono`);

        let phase2Count = 0;

        for (const lead of unassignedLeads) {
          try {
            const resp = await fetch(`${projectUrl}/functions/v1/distribute-lead`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${supabaseKey}`,
              },
              body: JSON.stringify({
                lead_id: lead.id,
                organization_id: orgId,
                // Lead que nunca foi distribuído: usa o gatilho de novo lead (as roletas não têm auto_redistribution).
                trigger_source: 'new_lead',
              }),
            });

            const result = resp.ok ? await resp.json() : null;
            if (result?.success) {
              phase2Count++;
              totalRedistributed++;
            } else {
              // distribute-lead retorna success=false quando não há config, agentes, etc.
              // Não é erro — apenas log detalhado
              console.log(`📋 [PHASE 2] Lead ${lead.id}: ${result?.message || 'sem config/agente'}`);
            }
          } catch (leadErr) {
            console.error(`❌ [PHASE 2] Erro ao distribuir lead ${lead.id}:`, leadErr);
          }
        }

        if (phase2Count > 0) {
          console.log(`✅ [PHASE 2] Org ${orgId}: ${phase2Count} lead(s) distribuído(s)`);
        }
      } catch (orgErr) {
        console.error(`❌ [PHASE 2] Erro na org ${orgId}:`, orgErr);
      }
    }

    console.log(`✅ [auto-redistribute-leads] ${totalRedistributed} lead(s) redistribuído(s) (Phase 1 + Phase 2)`);

    return new Response(
      JSON.stringify({ success: true, redistributed: totalRedistributed }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (err: any) {
    console.error('❌ Erro em auto-redistribute-leads:', err);
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    );
  }
});

/**
 * IDs das etapas que podem receber distribuição automática: a primeira etapa ativa (menor position,
 * fora de ganho/perdido) de cada funil da organização. Na prática, "Novo Lead".
 */
async function getFirstStageIds(supabase: any, organizationId: string): Promise<Set<string>> {
  const { data: stages, error } = await supabase
    .from('funnel_stages')
    .select('id, funnel_id, position, sales_funnels!inner(organization_id)')
    .eq('sales_funnels.organization_id', organizationId)
    .not('stage_type', 'in', '("won","lost")')
    .order('position', { ascending: true });
  if (error) {
    console.error(`❌ Erro ao buscar primeira etapa da org ${organizationId}:`, error);
    return new Set();
  }
  const firstByFunnel = new Map<string, string>();
  for (const stage of stages || []) {
    if (!firstByFunnel.has(stage.funnel_id)) firstByFunnel.set(stage.funnel_id, stage.id);
  }
  return new Set(firstByFunnel.values());
}

// Conecta a página do Facebook com um token de usuário de sistema da BM do cliente,
// no lugar do login pessoal (OAuth). O token não depende da conta de uma pessoa e
// pode ser gerado sem prazo de validade.
//
// Entrada (POST, JWT do usuário logado): { organization_id, token }
// Saída: mesmo formato do facebook-oauth-callback (available_pages, ad_accounts...).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.81.0';
import {
  authorizationErrorResponse,
  requireOrganizationMember,
} from '../_shared/organization-auth.ts';
import { encryptMetaToken } from '../_shared/meta-token-crypto.ts';
import { discoverAdAccounts } from '../_shared/meta-ad-accounts.ts';
import { evaluateSystemUserToken } from '../_shared/meta-system-user-token.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const GRAPH = 'https://graph.facebook.com/v21.0';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders, status: 200 });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Método não permitido' }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const organizationId = String(body.organization_id ?? '').trim();
    const token = String(body.token ?? '').trim();

    if (!organizationId || !token) {
      return json({ error: 'Informe a organização e o token.' }, 400);
    }

    const FACEBOOK_APP_ID = Deno.env.get('FACEBOOK_APP_ID');
    const FACEBOOK_APP_SECRET = Deno.env.get('FACEBOOK_APP_SECRET');
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!FACEBOOK_APP_ID || !FACEBOOK_APP_SECRET || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      console.error('❌ [FB-SYSUSER] Configurações de ambiente ausentes');
      return json({ error: 'O servidor não está configurado para o Facebook.' }, 500);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { user } = await requireOrganizationMember(req, supabase, organizationId, ['owner', 'admin']);

    // 1. Validar o token na Meta (app, validade e permissões)
    const debugResp = await fetch(
      `${GRAPH}/debug_token?input_token=${encodeURIComponent(token)}` +
        `&access_token=${encodeURIComponent(`${FACEBOOK_APP_ID}|${FACEBOOK_APP_SECRET}`)}`,
    );
    const debugJson = await debugResp.json();
    if (debugJson?.error) {
      console.warn('⚠️ [FB-SYSUSER] debug_token recusou:', debugJson.error?.message);
      return json({ error: `A Meta recusou o token: ${debugJson.error?.message ?? 'erro desconhecido'}` }, 400);
    }
    const evaluation = evaluateSystemUserToken(debugJson?.data, FACEBOOK_APP_ID);
    if (!evaluation.ok) {
      return json({ error: evaluation.error }, 400);
    }
    console.log('✅ [FB-SYSUSER] Token válido', {
      organizationId,
      type: debugJson?.data?.type,
      expiresAt: evaluation.expiresAt ?? 'sem validade',
      missingOptional: evaluation.missingOptionalScopes,
    });

    // 2. Páginas atribuídas ao usuário de sistema
    const pagesResp = await fetch(
      `${GRAPH}/me/accounts?fields=id,name,access_token,business&limit=100&access_token=${encodeURIComponent(token)}`,
    );
    const pagesData = await pagesResp.json();
    if (pagesData?.error) {
      return json({ error: `Não foi possível listar as páginas: ${pagesData.error.message}` }, 400);
    }
    const pages: any[] = pagesData?.data ?? [];
    if (pages.length === 0) {
      return json({
        error: 'Nenhuma página está atribuída a este usuário de sistema. Na BM, atribua a página a ele com controle total e gere o token de novo.',
      }, 400);
    }

    // Se já existe integração com uma página que continua disponível, mantém essa página.
    const { data: existing } = await supabase
      .from('facebook_integrations')
      .select('id, page_id')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const selectedPage = pages.find((p) => p.id === existing?.page_id) ?? pages[0];
    if (!selectedPage?.access_token) {
      return json({ error: `A Meta não liberou o token da página ${selectedPage?.name ?? ''}.` }, 400);
    }

    // 3. Contas de anúncio
    const { adAccounts, selectedAdAccountId, businessId, businessName } = await discoverAdAccounts(
      token,
      selectedPage?.business?.id || null,
      selectedPage?.business?.name || null,
      '[FB-SYSUSER]',
    );

    // 4. Gravar integração (uma por organização)
    const integrationFields = {
      user_id: user.id,
      auth_type: 'system_user',
      expires_at: evaluation.expiresAt,
      page_id: selectedPage.id,
      page_name: selectedPage.name,
      business_id: businessId,
      business_name: businessName,
      ad_account_id: selectedAdAccountId,
      ad_accounts: adAccounts.length > 0 ? JSON.stringify(adAccounts) : null,
      webhook_verified: false,
      updated_at: new Date().toISOString(),
    };

    let integrationId: string;
    if (existing?.id) {
      const { error } = await supabase
        .from('facebook_integrations')
        .update(integrationFields)
        .eq('id', existing.id);
      if (error) throw error;
      integrationId = existing.id;
    } else {
      const { data, error } = await supabase
        .from('facebook_integrations')
        .insert({ ...integrationFields, organization_id: organizationId })
        .select('id')
        .single();
      if (error) throw error;
      integrationId = data.id;
    }

    // 5. Tokens criptografados. Sem eles a integração não funciona: falha aborta.
    const { error: tokensError } = await supabase.rpc('update_facebook_tokens_secure', {
      p_integration_id: integrationId,
      p_encrypted_access_token: await encryptMetaToken(token),
      p_encrypted_page_access_token: await encryptMetaToken(selectedPage.access_token),
    });
    if (tokensError) {
      console.error('❌ [FB-SYSUSER] Falha ao salvar tokens:', tokensError.message);
      throw new Error('Não foi possível salvar as credenciais do Facebook com segurança.');
    }

    console.log(`✅ [FB-SYSUSER] Integração ${integrationId} conectada à página ${selectedPage.name} (${selectedPage.id})`);

    return json({
      success: true,
      integration_id: integrationId,
      page_id: selectedPage.id,
      page_name: selectedPage.name,
      available_pages: pages.map((p) => ({ id: p.id, name: p.name })),
      ad_accounts: adAccounts,
      selected_ad_account_id: selectedAdAccountId,
      expires_at: evaluation.expiresAt,
      missing_optional_scopes: evaluation.missingOptionalScopes,
    });
  } catch (err: any) {
    const authResponse = authorizationErrorResponse(err, corsHeaders);
    if (authResponse) return authResponse;
    console.error('❌ [FB-SYSUSER] Erro:', err?.message);
    return json({ error: err?.message || 'Erro ao conectar com token de usuário de sistema.' }, 500);
  }
});

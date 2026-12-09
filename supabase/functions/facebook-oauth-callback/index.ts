import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.81.0';
import { getSupabasePublicUrl } from '../_shared/supabase-urls.ts';
import { getAllowedFrontendOrigin, verifyOAuthState } from '../_shared/oauth-state.ts';
import { encryptMetaToken } from '../_shared/meta-token-crypto.ts';
import { discoverAdAccounts } from '../_shared/meta-ad-accounts.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders, status: 200 });
  }

  const url = new URL(req.url);
  let code = url.searchParams.get('code');
  let state = url.searchParams.get('state');
  const error = url.searchParams.get('error');
  const errorDescription = url.searchParams.get('error_description');

  // Suporte a chamada via POST (API do Frontend)
  let isApiCall = false;
  let customRedirectUri: string | null = null;

  if (req.method === 'POST') {
    try {
      const body = await req.json();
      code = body.code || code;
      state = body.state || state;
      customRedirectUri = body.redirect_uri || null;
      isApiCall = true;
    } catch (e) {
      console.warn('⚠️ [FB-CALLBACK] Erro ao ler body JSON, tentando via query params');
    }
  }

  console.log(`📬 [FB-CALLBACK] Recebida resposta do Facebook (${isApiCall ? 'API' : 'Redirect'})`);

  let origin = getAllowedFrontendOrigin();
  let user_id: string | null = null;
  let organization_id: string | null = null;

  try {
    if (!state) throw new Error('State ausente');
    const stateData = await verifyOAuthState(state);
    user_id = stateData.user_id;
    organization_id = stateData.organization_id;
    customRedirectUri = stateData.redirect_uri || null;
    origin = stateData.origin;
    console.log('✅ [FB-CALLBACK] State validado:', { user_id, organization_id, origin });
  } catch (e) {
    console.error('❌ [FB-CALLBACK] State inválido:', e instanceof Error ? e.message : e);
    const message = 'Fluxo de autenticação inválido ou expirado.';
    if (isApiCall) {
      return new Response(JSON.stringify({ error: message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders, 'Location': `${origin}/integrations?facebook=error&message=${encodeURIComponent(message)}` },
    });
  }

  // Se houver erro do Facebook (ex: usuário cancelou)
  if (error) {
    console.error('❌ [FB-CALLBACK] Erro do Facebook:', error, errorDescription);
    if (isApiCall) {
      return new Response(JSON.stringify({ error: errorDescription || error }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    const errorRedirect = `${origin}/integrations?facebook=error&message=${encodeURIComponent(errorDescription || error)}`;
    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders, 'Location': errorRedirect }
    });
  }

  // Validar se temos o necessário
  if (!code || !user_id || !organization_id) {
    console.error('❌ [FB-CALLBACK] Dados insuficientes:', { code: !!code, user_id, organization_id });
    const msg = 'Fluxo de autenticação corrompido ou expirado.';
    if (isApiCall) {
      return new Response(JSON.stringify({ error: msg }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    const errorRedirect = `${origin}/integrations?facebook=error&message=${encodeURIComponent(msg)}`;
    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders, 'Location': errorRedirect }
    });
  }

  const FACEBOOK_APP_ID = Deno.env.get('FACEBOOK_APP_ID');
  const FACEBOOK_APP_SECRET = Deno.env.get('FACEBOOK_APP_SECRET');
  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const SUPABASE_CALLBACK_URI = `${getSupabasePublicUrl()}/functions/v1/facebook-oauth-callback`;
  const META_ENCRYPTION_KEY = Deno.env.get('META_TOKEN_ENCRYPTION_KEY');

  if (!FACEBOOK_APP_ID || !FACEBOOK_APP_SECRET || !SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !META_ENCRYPTION_KEY) {
    console.error('❌ [FB-CALLBACK] Configurações de ambiente ausentes');
    const errorRedirect = `${origin}/integrations?facebook=error&message=${encodeURIComponent('O servidor não está configurado para o Facebook.')}`;
    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders, 'Location': errorRedirect }
    });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: membership } = await supabase
    .from('organization_members')
    .select('id')
    .eq('user_id', user_id)
    .eq('organization_id', organization_id)
    .eq('is_active', true)
    .maybeSingle();
  if (!membership) {
    const message = 'Usuário não pertence à organização.';
    if (isApiCall) {
      return new Response(JSON.stringify({ error: message }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders, 'Location': `${origin}/integrations?facebook=error&message=${encodeURIComponent(message)}` },
    });
  }

  try {
    // 1. Exchange authorization code for short-lived token
    // Prioridade: redirect_uri do state (salvo pelo initiate) > body.redirect_uri > SUPABASE_CALLBACK_URI
    // Isso garante que o mesmo redirect_uri usado na URL do Facebook seja usado na troca de token
    const exchangeRedirectUri = customRedirectUri === SUPABASE_CALLBACK_URI
      ? customRedirectUri
      : SUPABASE_CALLBACK_URI;

    console.log('🔄 [FB-CALLBACK] Obtendo access_token com redirect_uri:', exchangeRedirectUri);

    const tokenResponse = await fetch(
      `https://graph.facebook.com/v21.0/oauth/access_token?` +
      `client_id=${FACEBOOK_APP_ID}` +
      `&redirect_uri=${encodeURIComponent(exchangeRedirectUri)}` +
      `&client_secret=${FACEBOOK_APP_SECRET}` +
      `&code=${code}`
    );
    const tokenData = await tokenResponse.json();

    if (!tokenData.access_token) {
      console.error('❌ [FB-CALLBACK] Erro na troca de token:', tokenData);
      throw new Error(tokenData.error?.message || 'Erro ao validar acesso com o Facebook.');
    }

    // 2. Trocar pelo token de longa duração (60 dias)
    console.log('🔄 [FB-CALLBACK] Convertendo para token de longa duração...');
    const longLivedResponse = await fetch(
      `https://graph.facebook.com/v21.0/oauth/access_token?` +
      `grant_type=fb_exchange_token` +
      `&client_id=${FACEBOOK_APP_ID}` +
      `&client_secret=${FACEBOOK_APP_SECRET}` +
      `&fb_exchange_token=${tokenData.access_token}`
    );
    const longLivedData = await longLivedResponse.json();
    console.log('🔍 [FB-CALLBACK] Resposta do long-lived token:', {
      hasToken: !!longLivedData.access_token,
      expiresIn: longLivedData.expires_in,
      error: longLivedData.error?.message
    });

    if (!longLivedData.access_token) {
      throw new Error(
        `Falha ao obter token de longa duração do Facebook: ${longLivedData.error?.message || 'Resposta inválida'}`
      );
    }

    const accessToken = longLivedData.access_token;

    // 3. Buscar páginas do usuário
    console.log('🔄 [FB-CALLBACK] Buscando páginas gerenciadas...');
    const pagesResponse = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,business&access_token=${accessToken}`
    );
    const pagesData = await pagesResponse.json();

    if (!pagesData.data || pagesData.data.length === 0) {
      throw new Error('Nenhuma página do Facebook foi encontrada vinculada a esta conta.');
    }

    const selectedPage = pagesData.data[0];

    // 3.5. Buscar contas de anúncios (prioridade: BM da página conectada)
    console.log('🔄 [FB-CALLBACK] Buscando contas de anúncios...');
    const { adAccounts, selectedAdAccountId, businessId, businessName } = await discoverAdAccounts(
      accessToken,
      selectedPage?.business?.id || null,
      selectedPage?.business?.name || null,
      '[FB-CALLBACK]',
    );

    console.log(`💾 [FB-CALLBACK] Salvando integração para página: ${selectedPage.name} (${selectedPage.id})`);

    // Garantir pelo menos 60 dias de validade (5184000s).
    // Se o Facebook retornar expires_in suspeito (< 1h), usamos o fallback para evitar
    // tokens curtos sendo armazenados silenciosamente.
    const SIXTY_DAYS = 5184000;
    const ONE_HOUR = 3600;
    const rawExpiresIn = longLivedData.expires_in;
    const expiresIn = (rawExpiresIn && rawExpiresIn > ONE_HOUR) ? rawExpiresIn : SIXTY_DAYS;
    if (rawExpiresIn && rawExpiresIn <= ONE_HOUR) {
      console.warn(`⚠️ [FB-CALLBACK] Facebook retornou expires_in suspeito (${rawExpiresIn}s). Usando fallback de 60 dias.`);
    }
    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + expiresIn);

    const encryptedMainToken = await encryptMetaToken(accessToken);

    // Upsert da integração buscando por user_id + organization_id (Uma por usuário/org)
    const { data: existing } = await supabase
      .from('facebook_integrations')
      .select('id')
      .eq('user_id', user_id)
      .eq('organization_id', organization_id)
      .maybeSingle();

    let integrationId: string;

    if (existing?.id) {
      const { error: updErr } = await supabase
        .from('facebook_integrations')
        .update({
          expires_at: expiresAt.toISOString(),
          page_id: selectedPage.id,
          page_name: selectedPage.name,
          business_id: businessId,
          business_name: businessName,
          // Salvar contas de anúncios
          ad_account_id: selectedAdAccountId,
          ad_accounts: adAccounts.length > 0 ? JSON.stringify(adAccounts) : null,
          auth_type: 'oauth',
          // Reset webhook_verified so fetchLeadForms re-subscribes on next open
          webhook_verified: false,
          updated_at: new Date().toISOString()
        })
        .eq('id', existing.id);

      if (updErr) throw updErr;
      integrationId = existing.id;
    } else {
      const { data: insData, error: insErr } = await supabase
        .from('facebook_integrations')
        .insert({
          user_id,
          organization_id,
          expires_at: expiresAt.toISOString(),
          page_id: selectedPage.id,
          page_name: selectedPage.name,
          business_id: businessId,
          business_name: businessName,
          // Salvar contas de anúncios
          ad_account_id: selectedAdAccountId,
          ad_accounts: adAccounts.length > 0 ? JSON.stringify(adAccounts) : null,
          webhook_verified: false,
          auth_type: 'oauth'
        })
        .select('id')
        .single();

      if (insErr) throw insErr;
      integrationId = insData.id;
    }

    // 5. Salvar tokens na tabela segura com CRIPTOGRAFIA
    // Sem tokens salvos a integração fica inutilizável ("reconectar"), então
    // qualquer falha aqui (inclusive { error } da RPC, que não lança exceção) aborta o fluxo.
    try {
      const encryptedPageToken = await encryptMetaToken(selectedPage.access_token);

      const { error: tokensError } = await supabase.rpc('update_facebook_tokens_secure', {
        p_integration_id: integrationId,
        p_encrypted_access_token: encryptedMainToken,
        p_encrypted_page_access_token: encryptedPageToken
      });
      if (tokensError) throw tokensError;
    } catch (e: any) {
      console.error(`❌ [FB-CALLBACK] Falha ao salvar tokens de ${selectedPage.name}:`, e.message);
      throw new Error(`Não foi possível salvar as credenciais do Facebook com segurança: ${e.message}`);
    }

    // 6. Renovar tokens de todas as outras integrações do mesmo usuário do Facebook.
    //    Quando o mesmo usuário autentica via OAuth novamente, o Facebook pode invalidar
    //    os tokens antigos. Por isso, atualizamos todos os tokens vinculados ao mesmo user_id.
    try {
      const { data: otherIntegrations } = await supabase
        .from('facebook_integrations')
        .select('id, page_id')
        .eq('user_id', user_id)
        .neq('id', integrationId)
        // Integrações por usuário de sistema têm token próprio; não sobrescrever com o token pessoal.
        .neq('auth_type', 'system_user');

      if (otherIntegrations && otherIntegrations.length > 0) {
        // Mapear page_id → page access token fresco da sessão OAuth atual
        const pageTokenMap: Record<string, string> = {};
        for (const page of pagesData.data) {
          pageTokenMap[page.id] = page.access_token;
        }

        for (const other of otherIntegrations) {
          if (!other.page_id) continue;
          const freshPageToken = pageTokenMap[other.page_id];
          if (!freshPageToken) continue;

          const encryptedFreshPageToken = await encryptMetaToken(freshPageToken);

          // Atualizar token seguro da integração
          const { error: otherTokensError } = await supabase.rpc('update_facebook_tokens_secure', {
            p_integration_id: other.id,
            p_encrypted_access_token: encryptedMainToken,
            p_encrypted_page_access_token: encryptedFreshPageToken
          });
          if (otherTokensError) {
            console.warn(`⚠️ [FB-CALLBACK] Falha ao renovar tokens da integração ${other.id}:`, otherTokensError.message);
            continue;
          }

          // Atualizar expires_at para refletir o novo token
          await supabase
            .from('facebook_integrations')
            .update({
              expires_at: expiresAt.toISOString(),
              updated_at: new Date().toISOString()
            })
            .eq('id', other.id);

          console.log(`🔄 [FB-CALLBACK] Token renovado para integração ${other.id} (página ${other.page_id})`);
        }
      }
    } catch (e: any) {
      console.warn('⚠️ [FB-CALLBACK] Erro ao renovar tokens de outras integrações:', e.message);
    }

    console.log('✅ [FB-CALLBACK] Integração concluída com sucesso!');
    if (isApiCall) {
      // Return available_pages (id and name only, no tokens for security)
      const availablePages = pagesData.data.map((p: any) => ({ id: p.id, name: p.name }));
      return new Response(JSON.stringify({
        success: true,
        integration_id: integrationId,
        page_name: selectedPage.name,
        page_id: selectedPage.id,
        available_pages: availablePages,
        // Incluir informações de contas de anúncios
        ad_accounts: adAccounts,
        selected_ad_account_id: selectedAdAccountId
      }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    const finalRedirect = `${origin}/integrations?facebook=success`;
    console.log('🔗 [FB-CALLBACK] Redirecionando para:', finalRedirect);

    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders, 'Location': finalRedirect }
    });

  } catch (err: any) {
    console.error('❌ [FB-CALLBACK] Erro fatal:', err.message);
    if (isApiCall) {
      return new Response(JSON.stringify({ error: err.message || 'Erro no processamento da conta' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    const errorRedirect = `${origin}/integrations?facebook=error&message=${encodeURIComponent(err.message || 'Erro no processamento da conta')}`;
    return new Response(null, {
      status: 302,
      headers: { ...corsHeaders, 'Location': errorRedirect }
    });
  }
});

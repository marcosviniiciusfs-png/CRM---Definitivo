// Descoberta das contas de anúncio de um token da Meta.
// Usada pelo login OAuth (facebook-oauth-callback) e pela conexão com
// token de usuário de sistema (facebook-connect-system-user).

export interface MetaAdAccount {
  id: string;
  name: string;
  status: number;
}

export interface AdAccountDiscovery {
  adAccounts: MetaAdAccount[];
  selectedAdAccountId: string | null;
  businessId: string | null;
  businessName: string | null;
}

const GRAPH = 'https://graph.facebook.com/v21.0';

function toAccounts(data: any[]): MetaAdAccount[] {
  return data.map((a: any) => ({
    id: a.id,
    name: a.name,
    status: a.account_status ?? 1,
  }));
}

function pickActive(accounts: MetaAdAccount[]): string | null {
  return accounts.find((a) => a.status === 1)?.id || accounts[0]?.id || null;
}

// Ordem de busca:
// 1. Contas da BM dona da página conectada.
// 2. /me/adaccounts (para usuário de sistema, só as contas atribuídas a ele).
// 3. Todas as BMs do usuário (/me/businesses). Não existe para usuário de sistema; a falha é ignorada.
export async function discoverAdAccounts(
  accessToken: string,
  pageBusinessId: string | null,
  pageBusinessName: string | null,
  logPrefix = '[META-ADS]',
): Promise<AdAccountDiscovery> {
  let businessId = pageBusinessId;
  let businessName = pageBusinessName;
  let adAccounts: MetaAdAccount[] = [];

  if (businessId) {
    try {
      const resp = await fetch(
        `${GRAPH}/${businessId}/owned_ad_accounts?fields=id,name,account_status&limit=50&access_token=${accessToken}`,
      );
      const json = await resp.json();
      if (json.data?.length) {
        adAccounts = toAccounts(json.data);
        console.log(`✅ ${logPrefix} ${adAccounts.length} conta(s) via BM da página ${businessId}`);
      }
    } catch (e: any) {
      console.warn(`⚠️ ${logPrefix} Erro ao buscar contas via BM da página:`, e?.message);
    }
  }

  if (adAccounts.length === 0) {
    try {
      const resp = await fetch(
        `${GRAPH}/me/adaccounts?fields=id,name,account_status&limit=50&access_token=${accessToken}`,
      );
      const json = await resp.json();
      if (json.data?.length) {
        adAccounts = toAccounts(json.data);
        console.log(`✅ ${logPrefix} ${adAccounts.length} conta(s) via /me/adaccounts`);
      }
    } catch (e: any) {
      console.warn(`⚠️ ${logPrefix} Erro ao buscar contas via /me/adaccounts:`, e?.message);
    }
  }

  if (adAccounts.length === 0) {
    try {
      const resp = await fetch(
        `${GRAPH}/me/businesses?fields=id,name&limit=50&access_token=${accessToken}`,
      );
      const json = await resp.json();
      for (const biz of json.data ?? []) {
        if (adAccounts.length > 0) break;
        try {
          const accResp = await fetch(
            `${GRAPH}/${biz.id}/owned_ad_accounts?fields=id,name,account_status&limit=50&access_token=${accessToken}`,
          );
          const accJson = await accResp.json();
          if (accJson.data?.length) {
            adAccounts = toAccounts(accJson.data);
            businessId = biz.id;
            businessName = biz.name;
            console.log(`✅ ${logPrefix} ${adAccounts.length} conta(s) na BM ${biz.id}`);
          }
        } catch (e: any) {
          console.warn(`⚠️ ${logPrefix} Erro ao buscar contas na BM ${biz.id}:`, e?.message);
        }
      }
    } catch (e: any) {
      console.warn(`⚠️ ${logPrefix} Erro ao listar BMs:`, e?.message);
    }
  }

  return {
    adAccounts,
    selectedAdAccountId: pickActive(adAccounts),
    businessId,
    businessName,
  };
}

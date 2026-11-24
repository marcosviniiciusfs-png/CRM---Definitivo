// ============================================================
// Nome da campanha Meta a partir do utm_campaign (ID) de um lead do site.
// Usa o token da integração Meta da própria organização.
// Nunca lança erro: se não resolver, devolve null e o lead segue normal.
// ============================================================

import { decryptMetaToken } from "./meta-token-crypto.ts";

const GRAPH_VERSION = "v21.0";
const cache = new Map<string, string | null>();

export async function resolveMetaCampaignName(
  supabase: any,
  organizationId: string,
  campaignId: string,
): Promise<string | null> {
  const id = (campaignId || "").replace(/\D/g, "");
  if (!organizationId || !id) return null;

  const cacheKey = `${organizationId}:${id}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey) ?? null;

  try {
    const { data: integration } = await supabase
      .from("facebook_integrations")
      .select("id")
      .eq("organization_id", organizationId)
      .limit(1)
      .maybeSingle();
    if (!integration?.id) { cache.set(cacheKey, null); return null; }

    const { data: tokenRow } = await supabase
      .from("facebook_integration_tokens")
      .select("encrypted_access_token")
      .eq("integration_id", integration.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const token = tokenRow?.encrypted_access_token
      ? await decryptMetaToken(tokenRow.encrypted_access_token)
      : null;
    if (!token) { cache.set(cacheKey, null); return null; }

    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${id}?fields=name&access_token=${encodeURIComponent(token)}`,
    );
    const json = await res.json().catch(() => null);
    const name = res.ok && json?.name ? String(json.name) : null;
    cache.set(cacheKey, name);
    return name;
  } catch (err) {
    console.warn("⚠️ [campanha] falha ao resolver nome da campanha:", err);
    return null;
  }
}

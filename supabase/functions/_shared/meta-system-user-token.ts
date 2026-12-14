// Validação do token de usuário de sistema colado pelo admin do cliente.
// Recebe o campo `data` da resposta de GET /debug_token e decide se o token serve.
// Sem I/O: testado em meta-system-user-token.node.test.ts.

// Sem estas permissões os leads não chegam (webhook e leitura do formulário).
export const REQUIRED_SYSTEM_USER_SCOPES = [
  'leads_retrieval',
  'pages_show_list',
  'pages_manage_metadata',
  'pages_read_engagement',
] as const;

// Sem estas, a conexão funciona mas as métricas de anúncio ficam vazias.
export const OPTIONAL_SYSTEM_USER_SCOPES = ['ads_read', 'business_management'] as const;

export interface DebugTokenData {
  app_id?: string;
  type?: string;
  is_valid?: boolean;
  expires_at?: number;
  scopes?: string[];
  error?: { message?: string };
}

export type SystemUserTokenEvaluation =
  | {
    ok: true;
    // null = token sem prazo de validade
    expiresAt: string | null;
    missingOptionalScopes: string[];
  }
  | { ok: false; error: string };

export function evaluateSystemUserToken(
  data: DebugTokenData | null | undefined,
  expectedAppId: string,
  nowMs: number = Date.now(),
): SystemUserTokenEvaluation {
  if (!data) {
    return { ok: false, error: 'A Meta não retornou dados sobre este token.' };
  }
  if (!data.is_valid) {
    const detail = data.error?.message ? ` (${data.error.message})` : '';
    return { ok: false, error: `A Meta informou que o token é inválido ou foi revogado${detail}.` };
  }
  if (String(data.app_id ?? '') !== String(expectedAppId)) {
    return {
      ok: false,
      error: 'O token foi gerado para outro app. Gere o token escolhendo o app do ScaleCota no usuário de sistema.',
    };
  }
  if (data.type && data.type !== 'USER' && data.type !== 'SYSTEM_USER') {
    return { ok: false, error: `Tipo de token não aceito: ${data.type}. Use um token de usuário de sistema.` };
  }

  const scopes = new Set(data.scopes ?? []);
  const missingRequired = REQUIRED_SYSTEM_USER_SCOPES.filter((s) => !scopes.has(s));
  if (missingRequired.length > 0) {
    return {
      ok: false,
      error: `Faltam permissões no token: ${missingRequired.join(', ')}. Gere o token de novo marcando essas permissões.`,
    };
  }

  // expires_at = 0 significa "nunca expira"
  const expiresAtSec = Number(data.expires_at ?? 0);
  if (expiresAtSec > 0 && expiresAtSec * 1000 <= nowMs) {
    return { ok: false, error: 'O token já expirou. Gere um novo token.' };
  }

  return {
    ok: true,
    expiresAt: expiresAtSec > 0 ? new Date(expiresAtSec * 1000).toISOString() : null,
    missingOptionalScopes: OPTIONAL_SYSTEM_USER_SCOPES.filter((s) => !scopes.has(s)),
  };
}

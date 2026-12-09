import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateSystemUserToken } from './meta-system-user-token.ts';

const APP_ID = '1234567890';
const NOW = Date.UTC(2026, 11, 9);
const ALL_SCOPES = [
  'leads_retrieval',
  'pages_show_list',
  'pages_manage_metadata',
  'pages_read_engagement',
  'ads_read',
  'business_management',
];

test('aceita token sem prazo de validade com todas as permissões', () => {
  const result = evaluateSystemUserToken(
    { app_id: APP_ID, type: 'SYSTEM_USER', is_valid: true, expires_at: 0, scopes: ALL_SCOPES },
    APP_ID,
    NOW,
  );
  assert.deepEqual(result, { ok: true, expiresAt: null, missingOptionalScopes: [] });
});

test('devolve a data de validade quando o token expira', () => {
  const expires = NOW / 1000 + 86400;
  const result = evaluateSystemUserToken(
    { app_id: APP_ID, is_valid: true, expires_at: expires, scopes: ALL_SCOPES },
    APP_ID,
    NOW,
  );
  assert.equal(result.ok, true);
  assert.equal(result.ok && result.expiresAt, new Date(expires * 1000).toISOString());
});

test('recusa token de outro app', () => {
  const result = evaluateSystemUserToken(
    { app_id: '999', is_valid: true, scopes: ALL_SCOPES },
    APP_ID,
    NOW,
  );
  assert.equal(result.ok, false);
});

test('recusa token inválido', () => {
  const result = evaluateSystemUserToken(
    { app_id: APP_ID, is_valid: false, error: { message: 'Session expired' } },
    APP_ID,
    NOW,
  );
  assert.equal(result.ok, false);
  assert.match(!result.ok ? result.error : '', /Session expired/);
});

test('recusa token sem permissão de leads e lista o que falta', () => {
  const result = evaluateSystemUserToken(
    { app_id: APP_ID, is_valid: true, scopes: ['pages_show_list', 'ads_read'] },
    APP_ID,
    NOW,
  );
  assert.equal(result.ok, false);
  assert.match(!result.ok ? result.error : '', /leads_retrieval/);
});

test('aceita sem ads_read, mas avisa', () => {
  const result = evaluateSystemUserToken(
    {
      app_id: APP_ID,
      is_valid: true,
      scopes: ['leads_retrieval', 'pages_show_list', 'pages_manage_metadata', 'pages_read_engagement'],
    },
    APP_ID,
    NOW,
  );
  assert.equal(result.ok, true);
  assert.deepEqual(result.ok && result.missingOptionalScopes, ['ads_read', 'business_management']);
});

test('recusa token de página', () => {
  const result = evaluateSystemUserToken(
    { app_id: APP_ID, type: 'PAGE', is_valid: true, scopes: ALL_SCOPES },
    APP_ID,
    NOW,
  );
  assert.equal(result.ok, false);
});

test('recusa token já vencido', () => {
  const result = evaluateSystemUserToken(
    { app_id: APP_ID, is_valid: true, expires_at: NOW / 1000 - 10, scopes: ALL_SCOPES },
    APP_ID,
    NOW,
  );
  assert.equal(result.ok, false);
});

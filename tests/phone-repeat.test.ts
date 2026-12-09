import assert from "node:assert/strict";
import test from "node:test";

import { findRepeatedPhoneLeadIds, phoneMatchKey } from "../src/lib/leadDuplicate.ts";

test("mesma chave para formatos diferentes do mesmo número", () => {
  const key = phoneMatchKey("5592993208798");
  assert.equal(key, "9293208798");
  assert.equal(phoneMatchKey("559293208798"), key);
  assert.equal(phoneMatchKey("+55 (92) 99320-8798"), key);
  assert.equal(phoneMatchKey("(92) 9320-8798"), key);
});

test("telefone curto ou vazio não tem chave", () => {
  assert.equal(phoneMatchKey(""), null);
  assert.equal(phoneMatchKey("12345"), null);
  assert.equal(phoneMatchKey(null), null);
});

test("marca os repetidos e preserva o original (o mais antigo)", () => {
  const repeated = findRepeatedPhoneLeadIds([
    { id: "novo", telefone_lead: "(92) 99320-8798", created_at: "2026-11-18T10:00:00Z" },
    { id: "original", telefone_lead: "5592993208798", created_at: "2026-11-10T10:00:00Z" },
    { id: "outro", telefone_lead: "(11) 91234-5678", created_at: "2026-11-11T10:00:00Z" },
    { id: "semtel", telefone_lead: null, created_at: "2026-11-12T10:00:00Z" },
  ]);
  assert.deepEqual([...repeated], ["novo"]);
});

test("três entradas do mesmo número: só o original fica de fora", () => {
  const repeated = findRepeatedPhoneLeadIds([
    { id: "c", telefone_lead: "92993208798", created_at: "2026-11-15T00:00:00Z" },
    { id: "a", telefone_lead: "+55 92 9320-8798", created_at: "2026-11-01T00:00:00Z" },
    { id: "b", telefone_lead: "(92) 99320-8798", created_at: "2026-11-05T00:00:00Z" },
  ]);
  assert.deepEqual([...repeated].sort(), ["b", "c"]);
});

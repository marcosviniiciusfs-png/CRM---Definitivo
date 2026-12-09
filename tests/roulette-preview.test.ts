import assert from "node:assert/strict";
import test from "node:test";

import {
  getAvailability,
  previewConversion,
  previewRoundRobin,
  previewWeighted,
  type PreviewAgent,
} from "../src/lib/roulettePreview.ts";

const ana: PreviewAgent = { user_id: "ana", full_name: "Ana", status: "available" };
const bruno: PreviewAgent = { user_id: "bruno", full_name: "Bruno", status: "available" };
const carla: PreviewAgent = { user_id: "carla", full_name: "Carla", status: "available" };

test("rodízio começa depois do último colaborador do histórico", () => {
  const order = previewRoundRobin([ana, bruno, carla], [
    { to_user_id: "bruno", created_at: "2026-11-26T15:00:00Z" },
    { to_user_id: "ana", created_at: "2026-11-26T14:00:00Z" },
  ]);
  assert.deepEqual(order.map((a) => a.user_id), ["carla", "ana", "bruno"]);
});

test("rodízio sem histórico começa pelo primeiro da lista", () => {
  const order = previewRoundRobin([ana, bruno], []);
  assert.equal(order[0].user_id, "ana");
});

test("porcentagem: quem está abaixo da fatia do dia vem primeiro", () => {
  const rows = previewWeighted([ana, bruno], { ana: 60, bruno: 40 }, [
    { to_user_id: "bruno", created_at: "2026-11-26T15:00:00Z" },
    { to_user_id: "ana", created_at: "2026-11-26T14:00:00Z" },
    { to_user_id: "ana", created_at: "2026-11-26T13:00:00Z" },
  ]);
  // Total 3: Ana tem fatia 2,4 e recebeu 2 (déficit 0,4); Bruno tem fatia 1,6 e recebeu 1 (déficit 0,6).
  assert.equal(rows[0].agent.user_id, "bruno");
  assert.equal(rows[0].todayCount, 1);
  assert.equal(Math.round(rows[0].targetPct), 40);
});

test("porcentagem: quem já recebeu 2 seguidos não é o próximo", () => {
  const rows = previewWeighted([ana, bruno], { ana: 90, bruno: 10 }, [
    { to_user_id: "ana", created_at: "2026-11-26T15:00:00Z" },
    { to_user_id: "ana", created_at: "2026-11-26T14:00:00Z" },
  ]);
  assert.equal(rows[0].agent.user_id, "bruno");
  assert.equal(rows[1].blockedByStreak, true);
});

test("porcentagem sem histórico do dia usa os pesos", () => {
  const rows = previewWeighted([ana, bruno], { ana: 30, bruno: 70 }, []);
  assert.equal(rows[0].agent.user_id, "bruno");
  assert.equal(rows[0].sharePct, 0);
});

test("smart AI ignora quem tem menos de 3 atribuições", () => {
  const rows = previewConversion(
    [ana, bruno],
    new Map([["ana", 2], ["bruno", 2]]),
    new Map([["ana", 2], ["bruno", 4]]),
  );
  assert.equal(rows[0].agent.user_id, "bruno");
  assert.equal(rows[1].rate, null);
});

test("disponibilidade: pausa, horário e inativo", () => {
  const now = new Date("2026-11-26T15:00:00Z"); // 12:00 em Brasília
  const base = { user_id: "x", is_active: true, is_paused: false, pause_until: null, working_hours: null };
  assert.equal(getAvailability(base, now), "available");
  assert.equal(getAvailability({ ...base, is_active: false }, now), "inactive");
  assert.equal(getAvailability({ ...base, is_paused: true }, now), "paused");
  assert.equal(getAvailability({ ...base, pause_until: "2026-11-26T18:00:00Z" }, now), "paused");
  assert.equal(getAvailability({ ...base, pause_until: "2026-11-26T10:00:00Z", is_paused: true }, now), "available");
  assert.equal(
    getAvailability({ ...base, working_hours: { thursday: { start: "13:00", end: "18:00" } } }, now),
    "out_of_hours",
  );
});

import assert from "node:assert/strict";
import test from "node:test";

import { selectByPercentage } from "../supabase/functions/_shared/weighted-distribution.ts";

type Agent = { user_id: string };

/** Simula N leads distribuídos no mesmo período, atualizando contagens e último envio. */
function simulate(agents: Agent[], weights: Record<string, number>, quantity: number): string[] {
  const counts = new Map<string, number>();
  const lastAssigned = new Map<string, number>();
  const sequence: string[] = [];
  for (let i = 0; i < quantity; i++) {
    const selected = selectByPercentage(agents, weights, counts, lastAssigned, [...sequence].reverse().slice(0, 2));
    assert.ok(selected);
    sequence.push(selected.user_id);
    counts.set(selected.user_id, (counts.get(selected.user_id) || 0) + 1);
    lastAssigned.set(selected.user_id, i);
  }
  return sequence;
}

function longestRun(sequence: string[]): number {
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sequence.length; i++) {
    run = sequence[i] === sequence[i - 1] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return longest;
}

const agents: Agent[] = [{ user_id: "ana" }, { user_id: "bruno" }];

test("colaborador com 10 pontos a mais fica com 10% a mais no dia", () => {
  // 55% x 45%: em 100 leads, Ana deve receber 55 e Bruno 45.
  const sequence = simulate(agents, { ana: 55, bruno: 45 }, 100);
  const ana = sequence.filter((id) => id === "ana").length;
  assert.equal(ana, 55);
  assert.equal(sequence.length - ana, 45);
});

test("a diferença de peso aparece em rodízio, sem blocos longos", () => {
  const sequence = simulate(agents, { ana: 55, bruno: 45 }, 100);
  assert.ok(longestRun(sequence) <= 2, `maior sequência seguida: ${longestRun(sequence)}`);
});

test("ninguém recebe mais de 2 leads seguidos, mesmo com peso muito maior", () => {
  const sequence = simulate(agents, { ana: 80, bruno: 20 }, 100);
  assert.ok(longestRun(sequence) <= 2, `maior sequência seguida: ${longestRun(sequence)}`);
  const ana = sequence.filter((id) => id === "ana").length;
  assert.ok(ana >= 60 && ana <= 70, `ana recebeu ${ana} de 100`);
});

test("limite de seguidos vale com três colaboradores", () => {
  const trio = [{ user_id: "a" }, { user_id: "b" }, { user_id: "c" }];
  const sequence = simulate(trio, { a: 70, b: 20, c: 10 }, 60);
  assert.ok(longestRun(sequence) <= 2, `maior sequência seguida: ${longestRun(sequence)}`);
});

test("pesos iguais fazem rodízio simples", () => {
  const four = [{ user_id: "a" }, { user_id: "b" }, { user_id: "c" }, { user_id: "d" }];
  const sequence = simulate(four, {}, 8);
  assert.deepEqual(sequence, ["a", "b", "c", "d", "a", "b", "c", "d"]);
});

test("empate de fatia vai para quem recebeu há mais tempo", () => {
  const counts = new Map([["x", 2], ["y", 2]]);
  const lastAssigned = new Map([["x", 10], ["y", 5]]);
  const selected = selectByPercentage(
    [{ user_id: "x" }, { user_id: "y" }],
    { x: 50, y: 50 },
    counts,
    lastAssigned,
  );
  assert.equal(selected?.user_id, "y");
});

test("sem agentes não escolhe ninguém", () => {
  assert.equal(selectByPercentage([], {}), null);
});

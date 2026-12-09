export type DistributionWeights = Record<string, number>;

export function normalizeWeights(agentIds: string[], rawWeights: unknown): DistributionWeights {
  if (agentIds.length === 0) return {};
  const source = rawWeights && typeof rawWeights === "object" ? rawWeights as Record<string, unknown> : {};
  const valid = agentIds.map((id) => {
    const value = Number(source[id]);
    return Number.isFinite(value) && value > 0 ? value : 0;
  });
  const total = valid.reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    const equal = 100 / agentIds.length;
    return Object.fromEntries(agentIds.map((id) => [id, equal]));
  }
  return Object.fromEntries(agentIds.map((id, index) => [id, (valid[index] / total) * 100]));
}

/**
 * Escolhe o próximo colaborador de um rodízio ponderado.
 * - historicalCounts: leads já recebidos por cada colaborador no período (ex.: o dia atual).
 * - lastAssigned: último momento (ms) em que cada colaborador recebeu lead, usado para desempate.
 * Cada colaborador tem uma fatia do total do período: (total + 1) × percentual. Quem está mais abaixo
 * da própria fatia recebe o próximo lead. Empates vão para quem recebeu há mais tempo (ou nunca),
 * o que mantém a ordem de rodízio entre colaboradores com o mesmo peso.
 */
/** Máximo de leads seguidos para o mesmo colaborador. */
export const MAX_CONSECUTIVE_LEADS = 2;

/**
 * recentUserIds: quem recebeu os últimos leads, do mais recente para o mais antigo.
 * Quem já recebeu MAX_CONSECUTIVE_LEADS seguidos não entra na escolha, se houver outro colaborador.
 */
export function selectByPercentage<T extends { user_id: string }>(
  agents: T[],
  rawWeights: unknown,
  historicalCounts: Map<string, number> = new Map(),
  lastAssigned: Map<string, number> = new Map(),
  recentUserIds: string[] = [],
): T | null {
  if (agents.length === 0) return null;
  const weights = normalizeWeights(agents.map((agent) => agent.user_id), rawWeights);
  const assignedTotal = agents.reduce((sum, agent) => sum + (historicalCounts.get(agent.user_id) || 0), 0);
  const EPSILON = 1e-9;
  const blocked = new Set<string>();
  if (recentUserIds.length >= MAX_CONSECUTIVE_LEADS) {
    const streak = recentUserIds.slice(0, MAX_CONSECUTIVE_LEADS);
    if (streak.every((id) => id === streak[0])) blocked.add(streak[0]);
  }
  const candidates = agents.filter((agent) => !blocked.has(agent.user_id));
  const pool = candidates.length > 0 ? candidates : agents;
  let best: T | null = null;
  let bestDeficit = -Infinity;
  let bestLast = Infinity;
  for (const agent of pool) {
    const deficit = ((assignedTotal + 1) * weights[agent.user_id] / 100) - (historicalCounts.get(agent.user_id) || 0);
    const last = lastAssigned.get(agent.user_id) ?? -Infinity;
    const wins = best === null
      || deficit > bestDeficit + EPSILON
      || (Math.abs(deficit - bestDeficit) <= EPSILON && last < bestLast);
    if (wins) {
      best = agent;
      bestDeficit = deficit;
      bestLast = last;
    }
  }
  return best;
}

export function buildPercentageSequence<T extends { user_id: string }>(agents: T[], rawWeights: unknown, quantity: number, initialCounts: Map<string, number> = new Map()): T[] {
  const counts = new Map(initialCounts);
  const lastAssigned = new Map<string, number>();
  const recent: string[] = [];
  const sequence: T[] = [];
  for (let index = 0; index < quantity; index++) {
    const selected = selectByPercentage(agents, rawWeights, counts, lastAssigned, recent);
    if (!selected) break;
    sequence.push(selected);
    counts.set(selected.user_id, (counts.get(selected.user_id) || 0) + 1);
    lastAssigned.set(selected.user_id, index);
    recent.unshift(selected.user_id);
  }
  return sequence;
}

// Prévia da distribuição de uma roleta, espelhando as regras de supabase/functions/distribute-lead.
// Não grava nada: só calcula quem seria o próximo colaborador e por quê.

export const BR_TZ = "America/Sao_Paulo";
export const MAX_CONSECUTIVE_LEADS = 2;
const MIN_ASSIGNMENTS_FOR_CONVERSION = 3;

const TIME_FMT = new Intl.DateTimeFormat("en-GB", { timeZone: BR_TZ, hour: "2-digit", minute: "2-digit", hour12: false });
const DAY_FMT = new Intl.DateTimeFormat("en-US", { timeZone: BR_TZ, weekday: "long" });
const DATE_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: BR_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export type WorkingHours = Record<string, { start: string; end: string }>;

export interface SettingsRow {
  user_id: string;
  is_active: boolean;
  is_paused: boolean;
  pause_until: string | null;
  working_hours: WorkingHours | null;
}

export type AvailabilityStatus = "available" | "paused" | "out_of_hours" | "inactive";

export interface PreviewAgent {
  user_id: string;
  full_name: string;
  status: AvailabilityStatus;
}

export interface HistoryRow {
  to_user_id: string;
  created_at: string;
}

/** Dia do calendário em Brasília, no formato AAAA-MM-DD. */
export function brazilDateKey(now: Date): string {
  return DATE_FMT.format(now);
}

/** Início de um dia de Brasília (UTC-03, sem horário de verão desde 2019), em ISO. */
export function brazilDayStartIso(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00-03:00`).toISOString();
}

/** Soma dias a uma data AAAA-MM-DD e devolve a nova data no mesmo formato. */
export function shiftDateKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T12:00:00-03:00`);
  d.setUTCDate(d.getUTCDate() + days);
  return brazilDateKey(d);
}

/** Mesmas regras de disponibilidade usadas por getAvailableAgents no distribute-lead. */
export function getAvailability(row: SettingsRow, now: Date = new Date()): AvailabilityStatus {
  if (!row.is_active) return "inactive";
  if (row.pause_until && new Date(row.pause_until) > now) return "paused";
  if (row.is_paused && !(row.pause_until && new Date(row.pause_until) <= now)) return "paused";
  if (row.working_hours) {
    const slot = row.working_hours[DAY_FMT.format(now).toLowerCase()];
    if (slot) {
      const time = TIME_FMT.format(now);
      if (time < slot.start || time > slot.end) return "out_of_hours";
    }
  }
  return "available";
}

/** Normaliza os pesos para somar 100, como normalizeWeights no distribute-lead. */
export function normalizeWeights(agentIds: string[], rawWeights: unknown): Record<string, number> {
  if (agentIds.length === 0) return {};
  const source = rawWeights && typeof rawWeights === "object" ? (rawWeights as Record<string, unknown>) : {};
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
 * Rodízio: o próximo é quem vem depois do último colaborador disponível no histórico.
 * `history` vem do mais recente para o mais antigo. Sem histórico, começa pelo primeiro.
 */
export function previewRoundRobin(available: PreviewAgent[], history: HistoryRow[]): PreviewAgent[] {
  if (available.length === 0) return [];
  let startIndex = 0;
  for (const record of history) {
    const index = available.findIndex((a) => a.user_id === record.to_user_id);
    if (index !== -1) {
      startIndex = (index + 1) % available.length;
      break;
    }
  }
  return [...available.slice(startIndex), ...available.slice(0, startIndex)];
}

export interface WeightedRow {
  agent: PreviewAgent;
  targetPct: number;
  todayCount: number;
  sharePct: number;
  blockedByStreak: boolean;
}

/**
 * Porcentagem: quem está mais abaixo da própria fatia do dia recebe o próximo lead.
 * Quem já recebeu MAX_CONSECUTIVE_LEADS seguidos fica por último, se houver outro.
 * `todayHistory` vem do mais recente para o mais antigo e só contém o dia atual.
 */
export function previewWeighted(
  available: PreviewAgent[],
  rawWeights: unknown,
  todayHistory: HistoryRow[],
): WeightedRow[] {
  if (available.length === 0) return [];
  const weights = normalizeWeights(available.map((a) => a.user_id), rawWeights);
  const counts = new Map<string, number>();
  const lastAssigned = new Map<string, number>();
  for (const record of todayHistory) {
    counts.set(record.to_user_id, (counts.get(record.to_user_id) || 0) + 1);
    if (!lastAssigned.has(record.to_user_id)) {
      lastAssigned.set(record.to_user_id, new Date(record.created_at).getTime());
    }
  }
  const total = available.reduce((sum, a) => sum + (counts.get(a.user_id) || 0), 0);
  const recent = todayHistory.slice(0, MAX_CONSECUTIVE_LEADS).map((r) => r.to_user_id);
  const streakId =
    recent.length >= MAX_CONSECUTIVE_LEADS && recent.every((id) => id === recent[0]) ? recent[0] : null;

  const rows = available.map((agent) => {
    const count = counts.get(agent.user_id) || 0;
    const deficit = ((total + 1) * (weights[agent.user_id] || 0)) / 100 - count;
    return {
      agent,
      targetPct: weights[agent.user_id] || 0,
      todayCount: count,
      sharePct: total > 0 ? (count / total) * 100 : 0,
      blockedByStreak: streakId === agent.user_id,
      deficit,
      last: lastAssigned.get(agent.user_id) ?? -Infinity,
    };
  });
  const hasOther = rows.some((r) => !r.blockedByStreak);
  rows.sort((a, b) => {
    const aBlocked = hasOther && a.blockedByStreak ? 1 : 0;
    const bBlocked = hasOther && b.blockedByStreak ? 1 : 0;
    if (aBlocked !== bBlocked) return aBlocked - bBlocked;
    if (Math.abs(a.deficit - b.deficit) > 1e-9) return b.deficit - a.deficit;
    return a.last - b.last;
  });
  return rows.map(({ deficit: _d, last: _l, ...row }) => row);
}

/** Smart AI: taxa de conversão dos últimos 30 dias (mínimo de atribuições para contar). */
export function previewConversion(
  available: PreviewAgent[],
  wonCount: Map<string, number>,
  assignedCount: Map<string, number>,
): { agent: PreviewAgent; won: number; assigned: number; rate: number | null }[] {
  const rows = available.map((agent) => {
    const assigned = assignedCount.get(agent.user_id) || 0;
    const won = wonCount.get(agent.user_id) || 0;
    const rate = assigned >= MIN_ASSIGNMENTS_FOR_CONVERSION ? won / assigned : null;
    return { agent, won, assigned, rate };
  });
  // Sem taxa conta como 0 para a ordenação, igual ao distribute-lead.
  return rows.sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0));
}

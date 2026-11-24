export type LeadDuplicateMatchType = "phone" | "email";

export interface LeadDuplicateMetadata {
  isDuplicateRecord: boolean;
  duplicateOfLeadId: string | null;
  matchType: LeadDuplicateMatchType | null;
}

const EMPTY_DUPLICATE_METADATA: LeadDuplicateMetadata = {
  isDuplicateRecord: false,
  duplicateOfLeadId: null,
  matchType: null,
};

const parseAdditionalData = (value: unknown): Record<string, unknown> | null => {
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : null;
    } catch {
      return null;
    }
  }

  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
};

const isTruthyDuplicateMarker = (value: unknown): boolean => {
  if (value === true || value === 1) return true;
  if (typeof value !== "string") return false;

  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1";
};

const readNonEmptyString = (...values: unknown[]): string | null => {
  const value = values.find((candidate) => typeof candidate === "string" && candidate.trim().length > 0);
  return typeof value === "string" ? value.trim() : null;
};

export const getLeadDuplicateMetadata = (additionalData: unknown): LeadDuplicateMetadata => {
  const data = parseAdditionalData(additionalData);
  if (!data) return EMPTY_DUPLICATE_METADATA;

  const duplicateOfLeadId = readNonEmptyString(
    data.duplicate_of_lead_id,
    data.duplicateOfLeadId,
    data.original_lead_id,
  );
  const rawMatchType = readNonEmptyString(data.duplicate_match_type, data.duplicateMatchType);
  const matchType = rawMatchType === "phone" || rawMatchType === "email" ? rawMatchType : null;

  return {
    isDuplicateRecord:
      isTruthyDuplicateMarker(data.is_duplicate) ||
      isTruthyDuplicateMarker(data.isDuplicate) ||
      duplicateOfLeadId !== null,
    duplicateOfLeadId,
    matchType,
  };
};

export const isLeadDuplicateRecord = (additionalData: unknown): boolean =>
  getLeadDuplicateMetadata(additionalData).isDuplicateRecord;

/**
 * Chave de telefone usada para detectar repetição: DDD + últimos 8 dígitos.
 * Ignora o código do país (55) e o nono dígito, então "(92) 99320-8798", "+55 92 9320-8798" e
 * "5592993208798" têm a mesma chave. Espelha a regra de reserva de telefone do servidor.
 */
export const phoneMatchKey = (raw: unknown): string | null => {
  if (typeof raw !== "string") return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) digits = digits.slice(2);
  if (digits.length < 10) return null;
  return digits.slice(0, 2) + digits.slice(-8);
};

/**
 * IDs dos leads repetidos entre os carregados: quando há mais de um lead com a mesma chave de
 * telefone, todos exceto o mais antigo (o original) são marcados. O original nunca é marcado.
 */
export const findRepeatedPhoneLeadIds = (
  leads: ReadonlyArray<{ id: string; telefone_lead: string | null; created_at: string | null }>,
): Set<string> => {
  const groups = new Map<string, Array<{ id: string; created: number }>>();
  for (const lead of leads) {
    const key = phoneMatchKey(lead.telefone_lead);
    if (!key) continue;
    const created = lead.created_at ? new Date(lead.created_at).getTime() : Number.POSITIVE_INFINITY;
    const group = groups.get(key) ?? [];
    group.push({ id: lead.id, created });
    groups.set(key, group);
  }
  const repeated = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.created - b.created || a.id.localeCompare(b.id));
    for (const item of group.slice(1)) repeated.add(item.id);
  }
  return repeated;
};

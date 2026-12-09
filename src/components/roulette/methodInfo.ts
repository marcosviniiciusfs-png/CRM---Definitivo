export interface MethodInfo {
  label: string;
  short: string;
  explain: string;
}

export const METHOD_INFO: Record<string, MethodInfo> = {
  round_robin: {
    label: "Rodízio",
    short: "Um lead para cada colaborador, na ordem.",
    explain: "Cada lead novo vai para o próximo colaborador da fila. Quando chega ao fim, a fila recomeça.",
  },
  weighted: {
    label: "Por porcentagem",
    short: "Quem tem percentual maior recebe mais leads no dia.",
    explain:
      "Cada colaborador tem uma parte do total do dia, conforme o percentual configurado. Quem está mais abaixo da própria parte recebe o próximo lead. Assim, no fim do dia, a média de cada um fecha no percentual.",
  },
  load_based: {
    label: "Por carga",
    short: "Vai para quem tem menos leads em aberto.",
    explain: "O próximo lead iria para quem tem menos leads em aberto no momento.",
  },
  random: {
    label: "Aleatório",
    short: "Sorteia um colaborador disponível a cada lead.",
    explain: "Cada lead novo é sorteado entre os colaboradores disponíveis. Não há ordem previsível.",
  },
  conversion_priority: {
    label: "Smart AI",
    short: "Prioriza quem mais converte nos últimos 30 dias.",
    explain:
      "Dá o próximo lead a quem tem a maior taxa de conversão nos últimos 30 dias. Só entra no cálculo quem recebeu pelo menos 3 leads nesse período.",
  },
};

export function getMethodInfo(method: string): MethodInfo {
  return METHOD_INFO[method] ?? { label: method, short: "", explain: "" };
}

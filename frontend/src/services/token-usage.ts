// Textos de la tarjeta de consumo de IA (GET /subscriptions/usage). Funciones puras: se prueban sin DOM.
export interface TokenUsage {
  planVigente: boolean;
  tokensUsados: number;
  limiteTokens: number | null;
  porcentajeUsado: number | null;
  periodoInicio: string | null;
  periodoFin: string | null;
}

export interface UsageView {
  used: string;
  // Texto junto a la cifra usada: "/ 50.000 tokens" o "tokens · sin límite".
  limit: string;
  // Ancho de la barra (0-100); null si no hay límite que comparar.
  bar: number | null;
  tone: 'ok' | 'warning' | 'danger' | 'muted';
  detail: string;
  period: string;
}

const number = (value: number) => new Intl.NumberFormat('es-CO').format(value);
const date = (iso: string) => new Date(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'America/Bogota' });

export function describeUsage(usage: TokenUsage): UsageView {
  if (!usage.planVigente) {
    return { used: '0', limit: 'tokens', bar: null, tone: 'muted', detail: 'Activa un plan para que el agente atienda; el consumo se cuenta mientras el plan está vigente.', period: 'Sin plan vigente' };
  }
  const period = usage.periodoInicio && usage.periodoFin ? `Periodo del ${date(usage.periodoInicio)} al ${date(usage.periodoFin)}` : 'Periodo actual';
  if (usage.limiteTokens == null) {
    return { used: number(usage.tokensUsados), limit: 'tokens · sin límite', bar: null, tone: 'ok', detail: 'Tu plan no tiene límite de tokens.', period };
  }
  const percent = usage.porcentajeUsado ?? (usage.limiteTokens > 0 ? (usage.tokensUsados / usage.limiteTokens) * 100 : 0);
  const remaining = Math.max(usage.limiteTokens - usage.tokensUsados, 0);
  const tone = percent >= 100 ? 'danger' : percent >= 80 ? 'warning' : 'ok';
  const detail = percent >= 100
    ? 'Llegaste al límite de tu plan: el agente deja de responder hasta el próximo periodo o hasta que cambies de plan.'
    : `Te quedan ${number(remaining)} tokens (${number(Math.round(percent * 10) / 10)} % usado).`;
  return { used: number(usage.tokensUsados), limit: `/ ${number(usage.limiteTokens)} tokens`, bar: Math.min(percent, 100), tone, detail, period };
}

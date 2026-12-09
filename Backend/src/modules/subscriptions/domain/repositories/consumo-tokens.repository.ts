// Lectura del consumo de tokens de IA del periodo actual (contador que escribe el módulo agent
// con registrar_consumo_ia). El periodo lo calcula la base de datos, igual que al escribir.
export interface ConsumoTokensPeriodo {
  tokensUsados: number;
  // null = plan sin límite de tokens.
  limiteTokens: number | null;
  periodoInicio: Date;
  periodoFin: Date;
}

export interface ConsumoTokensRepository {
  consultarPeriodoActual(negocioId: string, fechaFinSuscripcion: Date, ahora: Date): Promise<ConsumoTokensPeriodo>;
}

export const CONSUMO_TOKENS_REPOSITORY = Symbol('CONSUMO_TOKENS_REPOSITORY');

import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../../shared/supabase/supabase.service';
import type { ConsumoTokensPeriodo, ConsumoTokensRepository } from '../../domain/repositories/consumo-tokens.repository';

interface CuotaTokensRow {
  hay_suscripcion: boolean;
  limite_tokens: number | string | null;
  tokens_usados: number | string | null;
}

interface PeriodoRow {
  periodo_inicio: string;
  periodo_fin: string;
}

// Usa las mismas funciones SQL que el agente (consultar_cuota_tokens y periodo_uso_actual), así el
// número que ve el cliente es exactamente el que se compara contra el límite del plan.
@Injectable()
export class SupabaseConsumoTokensRepository implements ConsumoTokensRepository {
  constructor(private readonly supabaseService: SupabaseService) {}

  async consultarPeriodoActual(negocioId: string, fechaFinSuscripcion: Date, ahora: Date): Promise<ConsumoTokensPeriodo> {
    const client = this.supabaseService.getClient();
    const [cuota, periodo] = await Promise.all([
      client.rpc('consultar_cuota_tokens', { p_negocio_id: negocioId }).returns<CuotaTokensRow[]>(),
      client
        .rpc('periodo_uso_actual', { p_fecha_fin: fechaFinSuscripcion.toISOString(), p_ahora: ahora.toISOString() })
        .returns<PeriodoRow[]>(),
    ]);

    if (cuota.error) throw new Error(cuota.error.message);
    if (periodo.error) throw new Error(periodo.error.message);

    const fila = (cuota.data as CuotaTokensRow[] | null)?.[0];
    const ventana = (periodo.data as PeriodoRow[] | null)?.[0];
    if (!ventana) throw new Error('No se pudo calcular el periodo de consumo.');

    return {
      tokensUsados: Number(fila?.tokens_usados ?? 0),
      limiteTokens: fila?.limite_tokens == null ? null : Number(fila.limite_tokens),
      periodoInicio: new Date(ventana.periodo_inicio),
      periodoFin: new Date(ventana.periodo_fin),
    };
  }
}

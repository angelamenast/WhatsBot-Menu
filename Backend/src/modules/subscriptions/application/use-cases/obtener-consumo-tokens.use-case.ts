import { Inject, Injectable } from '@nestjs/common';
import type { ConsumoTokensRepository } from '../../domain/repositories/consumo-tokens.repository';
import { CONSUMO_TOKENS_REPOSITORY } from '../../domain/repositories/consumo-tokens.repository';
import { puedeUsarAgente } from '../../domain/estado-acceso';
import { ObtenerEstadoSuscripcionUseCase } from './obtener-estado-suscripcion.use-case';
import { ObtenerEstadoSuscripcionCommand } from '../dto/obtener-estado-suscripcion.command';

export interface ConsumoTokensResult {
  // false: sin negocio o sin plan vigente; el contador del periodo no corre.
  planVigente: boolean;
  tokensUsados: number;
  limiteTokens: number | null;
  // Porcentaje usado del límite (0-100, puede pasar de 100: un mensaje puede sobrepasar el tope).
  porcentajeUsado: number | null;
  periodoInicio: Date | null;
  periodoFin: Date | null;
}

const SIN_PLAN: ConsumoTokensResult = {
  planVigente: false,
  tokensUsados: 0,
  limiteTokens: null,
  porcentajeUsado: null,
  periodoInicio: null,
  periodoFin: null,
};

@Injectable()
export class ObtenerConsumoTokensUseCase {
  constructor(
    private readonly obtenerEstadoSuscripcionUseCase: ObtenerEstadoSuscripcionUseCase,
    @Inject(CONSUMO_TOKENS_REPOSITORY)
    private readonly consumoTokensRepository: ConsumoTokensRepository,
  ) {}

  async execute(usuarioId: string, ahora: Date = new Date()): Promise<ConsumoTokensResult> {
    const estado = await this.obtenerEstadoSuscripcionUseCase.execute(
      ObtenerEstadoSuscripcionCommand.porUsuario(usuarioId),
      ahora,
    );

    if (!estado.negocioId || !estado.fechaFin || !puedeUsarAgente(estado.estado)) {
      return SIN_PLAN;
    }

    const consumo = await this.consumoTokensRepository.consultarPeriodoActual(estado.negocioId, estado.fechaFin, ahora);
    const porcentajeUsado =
      consumo.limiteTokens && consumo.limiteTokens > 0
        ? Math.round((consumo.tokensUsados / consumo.limiteTokens) * 1000) / 10
        : null;

    return { planVigente: true, ...consumo, porcentajeUsado };
  }
}

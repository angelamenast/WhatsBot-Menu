import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PAGO_PROCESADO_EVENT } from '../../../../shared/events/pago-procesado.event';
import type { PagoProcesadoEvent } from '../../../../shared/events/pago-procesado.event';
import { NotificarPagoUseCase } from '../../application/use-cases/notificar-pago.use-case';

/**
 * Avisa por correo el resultado de un pago cuando `payments` procesa el webhook de Wompi.
 *
 * Es un efecto secundario: cualquier error se registra (solo con ids) y NO se propaga, para que
 * el webhook responda igual y Wompi no reintente por culpa del correo.
 */
@Injectable()
export class PagoProcesadoListener {
  private readonly logger = new Logger(PagoProcesadoListener.name);

  constructor(private readonly notificarPago: NotificarPagoUseCase) {}

  @OnEvent(PAGO_PROCESADO_EVENT)
  async handle(evento: PagoProcesadoEvent): Promise<void> {
    try {
      await this.notificarPago.execute(evento);
    } catch (error) {
      this.logger.error(
        `No se pudo notificar el pago ${evento.transaccionId} (${evento.estado}, suscripción ${evento.suscripcionId}): ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
    }
  }
}

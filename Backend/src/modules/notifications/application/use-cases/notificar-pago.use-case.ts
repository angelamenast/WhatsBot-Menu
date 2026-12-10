import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PagoProcesadoEvent } from '../../../../shared/events/pago-procesado.event';
import { ENVIADOR_CORREO } from '../ports/out/enviador-correo.port';
import type { EnviadorCorreoPort } from '../ports/out/enviador-correo.port';
import { DATOS_NOTIFICACION } from '../ports/out/datos-notificacion.port';
import type { DatosNotificacionPort } from '../ports/out/datos-notificacion.port';
import { plantillaPagoAprobado, plantillaPagoRechazado } from '../plantillas/pago.plantilla';
import { urlFrontend } from '../frontend-url';

export type ResultadoNotificacionPago = 'enviado' | 'omitido';

// Avisa al dueño del negocio el resultado de un pago de suscripción (H-03).
@Injectable()
export class NotificarPagoUseCase {
  constructor(
    @Inject(ENVIADOR_CORREO) private readonly enviador: EnviadorCorreoPort,
    @Inject(DATOS_NOTIFICACION) private readonly datos: DatosNotificacionPort,
    private readonly configService: ConfigService,
  ) {}

  async execute(evento: PagoProcesadoEvent): Promise<ResultadoNotificacionPago> {
    const detalle = await this.datos.detallePago(evento.suscripcionId);
    if (!detalle || !detalle.correoDueno) {
      return 'omitido';
    }

    const datosPlantilla = {
      nombreNegocio: detalle.nombreNegocio,
      plan: detalle.plan,
      fechaFin: detalle.fechaFin,
      urlFacturacion: urlFrontend(this.configService, '/billing'),
    };
    const correo =
      evento.estado === 'aprobado'
        ? plantillaPagoAprobado(datosPlantilla, evento.esRenovacion)
        : plantillaPagoRechazado(datosPlantilla);

    // Wompi puede repetir el webhook: la misma transacción y estado no generan un segundo correo.
    await this.enviador.enviar({
      para: detalle.correoDueno,
      ...correo,
      claveIdempotencia: `pago-${evento.transaccionId}-${evento.estado}`,
    });
    return 'enviado';
  }
}

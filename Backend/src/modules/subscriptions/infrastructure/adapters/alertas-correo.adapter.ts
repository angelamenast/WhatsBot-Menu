import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AlertaPorVencerCorreo,
  AlertaVencimientoCorreo,
  CorreoPort,
} from '../../application/ports/out/correo.port';
import { ENVIADOR_CORREO } from '../../../notifications/application/ports/out/enviador-correo.port';
import type { EnviadorCorreoPort } from '../../../notifications/application/ports/out/enviador-correo.port';
import { urlFrontend } from '../../../notifications/application/frontend-url';
import { plantillaPorVencer, plantillaVencida } from './correo/plantillas-correo';

// Adaptador de CorreoPort (HU-8.4): arma la alerta con su plantilla y la entrega al enviador
// compartido de notifications, que según EMAIL_PROVIDER la registra en el log o la envía con Resend.
@Injectable()
export class AlertasCorreoAdapter implements CorreoPort {
  private readonly urlRenovar: string;

  constructor(
    @Inject(ENVIADOR_CORREO) private readonly enviador: EnviadorCorreoPort,
    configService: ConfigService,
  ) {
    this.urlRenovar = urlFrontend(configService, '/billing');
  }

  // Un error aquí lo captura ProcesarVencimientosUseCase por destinatario: se reporta como
  // notificación fallida y el resto del lote sigue.
  async enviarAlertaPorVencer(alerta: AlertaPorVencerCorreo): Promise<void> {
    await this.enviador.enviar({ para: alerta.destinatario, ...plantillaPorVencer(alerta, this.urlRenovar) });
  }

  async enviarAlertaVencida(alerta: AlertaVencimientoCorreo): Promise<void> {
    await this.enviador.enviar({ para: alerta.destinatario, ...plantillaVencida(alerta, this.urlRenovar) });
  }
}

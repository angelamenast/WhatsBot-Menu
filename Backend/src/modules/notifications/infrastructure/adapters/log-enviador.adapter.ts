import { Injectable, Logger } from '@nestjs/common';
import type { EnviadorCorreoPort, ResultadoEnvio } from '../../application/ports/out/enviador-correo.port';
import { enmascararCorreo } from '../../domain/correo';
import type { Correo } from '../../domain/correo';

// Adaptador por defecto (EMAIL_PROVIDER=log): no envía correos, los registra en el log con el
// texto plano. Útil en desarrollo y en los entornos del equipo sin credenciales de Resend.
@Injectable()
export class LogEnviadorAdapter implements EnviadorCorreoPort {
  private readonly logger = new Logger('Correo');

  async enviar(correo: Correo): Promise<ResultadoEnvio> {
    // El texto plano se resume en una línea; el correo del destinatario va enmascarado.
    const resumen = correo.texto.replace(/\s*\n+\s*/g, ' | ');
    this.logger.log(`[simulado] Para: ${enmascararCorreo(correo.para)} | Asunto: ${correo.asunto} | ${resumen}`);
    return { id: null };
  }
}

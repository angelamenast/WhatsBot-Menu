import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EnviadorCorreoPort, ResultadoEnvio } from '../../application/ports/out/enviador-correo.port';
import { enmascararCorreo } from '../../domain/correo';
import type { Correo } from '../../domain/correo';

export const RESEND_API_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;
const ESPERA_REINTENTO_POR_DEFECTO_MS = 1_000;
const ESPERA_REINTENTO_MAXIMA_MS = 10_000;

const esperarMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// Envío real (EMAIL_PROVIDER=resend). Usa la API HTTPS de Resend con el fetch nativo: no requiere
// dependencias y funciona en Render gratuito, que bloquea SMTP. Sin dominio verificado, Resend
// solo entrega al correo dueño de la cuenta; al verificar el dominio solo cambia EMAIL_FROM.
@Injectable()
export class ResendEnviadorAdapter implements EnviadorCorreoPort {
  private readonly logger = new Logger('Correo');
  private readonly apiKey?: string;
  private readonly remitente?: string;
  // Se reemplaza en las pruebas para no esperar de verdad antes del reintento.
  esperar: (ms: number) => Promise<void> = esperarMs;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('RESEND_API_KEY');
    this.remitente = configService.get<string>('EMAIL_FROM');
  }

  // Lo llama el factory de ENVIADOR_CORREO al arrancar: si se eligió Resend sin configurarlo,
  // la app no inicia (mejor que descubrirlo cuando haya que enviar).
  validarConfiguracion(): void {
    const faltantes = [
      ['RESEND_API_KEY', this.apiKey],
      ['EMAIL_FROM', this.remitente],
    ]
      .filter(([, valor]) => !valor)
      .map(([nombre]) => nombre);

    if (faltantes.length > 0) {
      throw new Error(`EMAIL_PROVIDER=resend requiere ${faltantes.join(' y ')} en el entorno.`);
    }
  }

  // Un error aquí lo captura quien envía (job de vencimientos o listener) y no detiene su flujo.
  async enviar(correo: Correo): Promise<ResultadoEnvio> {
    this.validarConfiguracion();

    let respuesta = await this.llamarApi(correo);

    // Resend limita las peticiones por segundo: ante un 429 se reintenta una sola vez.
    if (respuesta.status === 429) {
      await this.esperar(this.calcularEspera(respuesta.headers.get('retry-after')));
      respuesta = await this.llamarApi(correo);
    }

    if (!respuesta.ok) {
      throw new Error(`Resend respondió ${respuesta.status}: ${await this.leerMensajeError(respuesta)}`);
    }

    const { id } = (await respuesta.json().catch(() => ({}))) as { id?: string };
    this.logger.log(`Correo enviado a ${enmascararCorreo(correo.para)} | Asunto: ${correo.asunto} | id: ${id ?? '-'}`);
    return { id: id ?? null };
  }

  private llamarApi(correo: Correo): Promise<Response> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    };
    // Resend descarta un segundo envío con la misma clave durante 24 h (p. ej. webhooks repetidos).
    if (correo.claveIdempotencia) {
      headers['Idempotency-Key'] = correo.claveIdempotencia;
    }

    return fetch(RESEND_API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from: this.remitente,
        to: [correo.para],
        subject: correo.asunto,
        html: correo.html,
        text: correo.texto,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }

  private calcularEspera(retryAfter: string | null): number {
    const segundos = Number(retryAfter);
    if (!retryAfter || !Number.isFinite(segundos) || segundos < 0) {
      return ESPERA_REINTENTO_POR_DEFECTO_MS;
    }
    return Math.min(segundos * 1000, ESPERA_REINTENTO_MAXIMA_MS);
  }

  private async leerMensajeError(respuesta: Response): Promise<string> {
    const cuerpo = (await respuesta.json().catch(() => null)) as { message?: string } | null;
    return cuerpo?.message ?? respuesta.statusText ?? 'error desconocido';
  }
}

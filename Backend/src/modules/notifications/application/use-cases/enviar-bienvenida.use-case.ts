import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UsuarioRegistradoEvent } from '../../../../shared/events/usuario-registrado.event';
import type { PlanResumen } from '../../domain/plan-resumen';
import { ENVIADOR_CORREO } from '../ports/out/enviador-correo.port';
import type { EnviadorCorreoPort } from '../ports/out/enviador-correo.port';
import { DATOS_NOTIFICACION } from '../ports/out/datos-notificacion.port';
import type { DatosNotificacionPort } from '../ports/out/datos-notificacion.port';
import { plantillaBienvenida } from '../plantillas/bienvenida.plantilla';
import { urlFrontend } from '../frontend-url';

// Con Google el bootstrap del perfil se repite en cada ingreso: solo se da la bienvenida si la
// cuenta de Auth se creó hace poco.
export const VENTANA_CUENTA_NUEVA_MS = 10 * 60 * 1000;

export type ResultadoBienvenida = 'enviado' | 'omitido';

@Injectable()
export class EnviarBienvenidaUseCase {
  private readonly logger = new Logger(EnviarBienvenidaUseCase.name);

  constructor(
    @Inject(ENVIADOR_CORREO) private readonly enviador: EnviadorCorreoPort,
    @Inject(DATOS_NOTIFICACION) private readonly datos: DatosNotificacionPort,
    private readonly configService: ConfigService,
  ) {}

  async execute(evento: UsuarioRegistradoEvent, ahora: Date = new Date()): Promise<ResultadoBienvenida> {
    if (!evento.email) {
      return 'omitido';
    }

    if (evento.metodo === 'google') {
      const creadoEn = await this.datos.usuarioCreadoEn(evento.usuarioId);
      if (!creadoEn || ahora.getTime() - creadoEn.getTime() > VENTANA_CUENTA_NUEVA_MS) {
        return 'omitido';
      }
    }

    const correo = plantillaBienvenida({
      nombre: evento.nombre,
      planes: await this.planesDisponibles(evento.usuarioId),
      urlInicio: urlFrontend(this.configService, '/'),
    });

    // La clave evita una segunda bienvenida si el evento se repite (p. ej. dos bootstraps seguidos).
    await this.enviador.enviar({ para: evento.email, ...correo, claveIdempotencia: `bienvenida-${evento.usuarioId}` });
    return 'enviado';
  }

  // La lista de planes es un complemento: si no se puede leer, la bienvenida se envía sin ella.
  private async planesDisponibles(usuarioId: string): Promise<PlanResumen[]> {
    try {
      return await this.datos.planesActivos();
    } catch (error) {
      this.logger.warn(
        `Bienvenida del usuario ${usuarioId} sin lista de planes: ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }
}

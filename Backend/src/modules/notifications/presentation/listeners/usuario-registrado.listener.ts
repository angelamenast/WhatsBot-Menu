import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { USUARIO_REGISTRADO_EVENT } from '../../../../shared/events/usuario-registrado.event';
import type { UsuarioRegistradoEvent } from '../../../../shared/events/usuario-registrado.event';
import { EnviarBienvenidaUseCase } from '../../application/use-cases/enviar-bienvenida.use-case';

/**
 * Envía la bienvenida cuando `auth` registra un usuario. `notifications` solo conoce el contrato
 * del evento (shared), no al módulo auth.
 *
 * Es un efecto secundario del registro: cualquier error se registra (solo con el id) y NO se
 * propaga, para que un fallo del correo nunca afecte el registro.
 */
@Injectable()
export class UsuarioRegistradoListener {
  private readonly logger = new Logger(UsuarioRegistradoListener.name);

  constructor(private readonly enviarBienvenida: EnviarBienvenidaUseCase) {}

  @OnEvent(USUARIO_REGISTRADO_EVENT)
  async handle(evento: UsuarioRegistradoEvent): Promise<void> {
    try {
      await this.enviarBienvenida.execute(evento);
    } catch (error) {
      this.logger.error(
        `No se pudo enviar la bienvenida al usuario ${evento.usuarioId}: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
    }
  }
}

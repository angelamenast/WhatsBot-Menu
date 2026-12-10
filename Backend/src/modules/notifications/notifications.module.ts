import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ENVIADOR_CORREO } from './application/ports/out/enviador-correo.port';
import { DATOS_NOTIFICACION } from './application/ports/out/datos-notificacion.port';
import { EnviarBienvenidaUseCase } from './application/use-cases/enviar-bienvenida.use-case';
import { NotificarPagoUseCase } from './application/use-cases/notificar-pago.use-case';
import { LogEnviadorAdapter } from './infrastructure/adapters/log-enviador.adapter';
import { ResendEnviadorAdapter } from './infrastructure/adapters/resend-enviador.adapter';
import { SupabaseDatosNotificacionRepository } from './infrastructure/persistence/supabase-datos-notificacion.repository';
import { UsuarioRegistradoListener } from './presentation/listeners/usuario-registrado.listener';
import { PagoProcesadoListener } from './presentation/listeners/pago-procesado.listener';

// Correos transaccionales de la aplicación. Reacciona a eventos de shared/events (no importa a
// auth ni a payments) y expone ENVIADOR_CORREO para los módulos que envían correos propios
// (subscriptions: alertas de vencimiento).
@Module({
  providers: [
    // Proveedor elegido por EMAIL_PROVIDER: "log" (por defecto, solo escribe en el log) o
    // "resend" (envío real; exige RESEND_API_KEY y EMAIL_FROM al arrancar).
    LogEnviadorAdapter,
    ResendEnviadorAdapter,
    {
      provide: ENVIADOR_CORREO,
      inject: [ConfigService, LogEnviadorAdapter, ResendEnviadorAdapter],
      useFactory: (configService: ConfigService, log: LogEnviadorAdapter, resend: ResendEnviadorAdapter) => {
        const proveedor = configService.get<string>('EMAIL_PROVIDER') ?? 'log';
        switch (proveedor) {
          case 'log':
            return log;
          case 'resend':
            resend.validarConfiguracion();
            return resend;
          default:
            throw new Error(`EMAIL_PROVIDER inválido: "${proveedor}". Valores permitidos: "log", "resend".`);
        }
      },
    },
    SupabaseDatosNotificacionRepository,
    { provide: DATOS_NOTIFICACION, useExisting: SupabaseDatosNotificacionRepository },
    EnviarBienvenidaUseCase,
    NotificarPagoUseCase,
    UsuarioRegistradoListener,
    PagoProcesadoListener,
  ],
  exports: [ENVIADOR_CORREO],
})
export class NotificationsModule {}

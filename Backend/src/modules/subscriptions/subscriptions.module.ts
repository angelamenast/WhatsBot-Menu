import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from '../auth/auth.module';
import { BusinessModule } from '../business/business.module';
import { SubscriptionsController } from './infrastructure/presentation/controllers/subscriptions.controller';
import { ObtenerEstadoSuscripcionUseCase } from './application/use-cases/obtener-estado-suscripcion.use-case';
import { IniciarRenovacionUseCase } from './application/use-cases/iniciar-renovacion.use-case';
import { ConsultarRenovacionUseCase } from './application/use-cases/consultar-renovacion.use-case';
import { ObtenerConsumoTokensUseCase } from './application/use-cases/obtener-consumo-tokens.use-case';
import { CONSUMO_TOKENS_REPOSITORY } from './domain/repositories/consumo-tokens.repository';
import { SupabaseConsumoTokensRepository } from './infrastructure/persistence/supabase-consumo-tokens.repository';
import { ProcesarVencimientosUseCase } from './application/use-cases/procesar-vencimientos.use-case';
import { CORREO_PORT } from './application/ports/out/correo.port';
import { SUSCRIPCION_CONSULTA_REPOSITORY } from './domain/repositories/suscripcion-consulta.repository';
import { VENCIMIENTOS_REPOSITORY } from './domain/repositories/vencimientos.repository';
import { SupabaseSuscripcionConsultaRepository } from './infrastructure/persistence/supabase-suscripcion-consulta.repository';
import { SupabaseVencimientosRepository } from './infrastructure/persistence/supabase-vencimientos.repository';
import { PlanActivoGuard } from './infrastructure/presentation/guards/plan-activo.guard';
import { SubscriptionPlanStatusAdapter } from './infrastructure/adapters/subscription-plan-status.adapter';
import { LogCorreoAdapter } from './infrastructure/adapters/log-correo.adapter';
import { ResendCorreoAdapter } from './infrastructure/adapters/resend-correo.adapter';
import { VencimientosJob } from './infrastructure/jobs/vencimientos.job';
import { SubscriptionsJobsController } from './infrastructure/presentation/controllers/subscriptions-jobs.controller';
import { JobsSecretGuard } from './infrastructure/presentation/guards/jobs-secret.guard';
import { TRANSACCION_PAGO_REPOSITORY } from '../payments/domain/repositories/transaccion-pago.repository';
import { SupabaseTransaccionPagoRepository } from '../payments/infrastructure/persistence/supabase-transaccion-pago.repository';
import { SUSCRIPCION_REPOSITORY } from '../payments/domain/repositories/suscripcion.repository';
import { SupabaseSuscripcionRepository } from '../payments/infrastructure/persistence/supabase-suscripcion.repository';
import { PAYMENT_GATEWAY } from '../payments/domain/repositories/application/ports/out/payment-gateway.port';
import { WompiPaymentGatewayAdapter } from '../payments/infrastructure/adapters/wompi-payment-gateway.adapter';

@Module({
  imports: [
    AuthModule,
    // BusinessModule exporta NEGOCIO_REPOSITORY, que resuelve el negocio del usuario autenticado.
    BusinessModule,
    // Activa los @Cron de la aplicación. Se registra aquí para no tocar app.module.ts; si otro
    // módulo necesita tareas programadas, moverlo a AppModule y quitarlo de aquí (registrarlo
    // dos veces duplicaría las ejecuciones).
    ScheduleModule.forRoot(),
  ],
  controllers: [SubscriptionsController, SubscriptionsJobsController],
  providers: [
    ObtenerEstadoSuscripcionUseCase,
    IniciarRenovacionUseCase,
    ConsultarRenovacionUseCase,
    ObtenerConsumoTokensUseCase,
    ProcesarVencimientosUseCase,
    SupabaseSuscripcionConsultaRepository,
    { provide: SUSCRIPCION_CONSULTA_REPOSITORY, useExisting: SupabaseSuscripcionConsultaRepository },
    SupabaseConsumoTokensRepository,
    { provide: CONSUMO_TOKENS_REPOSITORY, useExisting: SupabaseConsumoTokensRepository },
    SupabaseVencimientosRepository,
    { provide: VENCIMIENTOS_REPOSITORY, useExisting: SupabaseVencimientosRepository },
    // Clases de payments (HU-8.1) reutilizadas tal cual: no se duplica su código, solo se
    // registran aquí porque PaymentsModule aún no exporta sus tokens. Cuando los exporte, se
    // reemplazan estas líneas por `PaymentsModule` en imports.
    SupabaseTransaccionPagoRepository,
    { provide: TRANSACCION_PAGO_REPOSITORY, useExisting: SupabaseTransaccionPagoRepository },
    SupabaseSuscripcionRepository,
    { provide: SUSCRIPCION_REPOSITORY, useExisting: SupabaseSuscripcionRepository },
    WompiPaymentGatewayAdapter,
    { provide: PAYMENT_GATEWAY, useExisting: WompiPaymentGatewayAdapter },
    // Proveedor de correo elegido por EMAIL_PROVIDER: "log" (por defecto, solo escribe en el
    // log) o "resend" (envío real; exige RESEND_API_KEY y EMAIL_FROM al arrancar).
    LogCorreoAdapter,
    ResendCorreoAdapter,
    {
      provide: CORREO_PORT,
      inject: [ConfigService, LogCorreoAdapter, ResendCorreoAdapter],
      useFactory: (
        configService: ConfigService,
        logCorreoAdapter: LogCorreoAdapter,
        resendCorreoAdapter: ResendCorreoAdapter,
      ) => {
        const proveedor = configService.get<string>('EMAIL_PROVIDER') ?? 'log';
        switch (proveedor) {
          case 'log':
            return logCorreoAdapter;
          case 'resend':
            resendCorreoAdapter.validarConfiguracion();
            return resendCorreoAdapter;
          default:
            throw new Error(`EMAIL_PROVIDER inválido: "${proveedor}". Valores permitidos: "log", "resend".`);
        }
      },
    },
    VencimientosJob,
    JobsSecretGuard,
    PlanActivoGuard,
    SubscriptionPlanStatusAdapter,
  ],
  // Los módulos que usen PlanActivoGuard o el adaptador de PlanStatusPort importan este módulo.
  exports: [ObtenerEstadoSuscripcionUseCase, PlanActivoGuard, SubscriptionPlanStatusAdapter],
})
export class SubscriptionsModule {}

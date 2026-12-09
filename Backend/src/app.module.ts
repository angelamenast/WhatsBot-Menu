import { CatalogModule } from './modules/catalog/catalog.module';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './modules/auth/auth.module';
import { BusinessModule } from './modules/business/business.module';
import { WhatsappModule } from './modules/whatsapp/whatsapp.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { SupabaseModule } from './shared/supabase/supabase.module';
import { HealthController } from './health/health.controller';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { APP_GUARD } from '@nestjs/core';
import { AgentModule } from './modules/agent/agent.module';
import { OrdersModule } from './modules/orders/orders.module';
import { NegocioSetupModule } from './modules/negocio-setup/negocio-setup.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { EventosModule } from './shared/events/eventos.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    EventEmitterModule.forRoot(),
    EventosModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,  // ventana de 60 segundos
        limit: 120,   // 120 peticiones por ventana, por defecto global
      },
    ]),
    AuthModule,
    BusinessModule,
    WhatsappModule,
    SubscriptionsModule,
    PaymentsModule,
    SupabaseModule,
    AgentModule,
    OrdersModule,
    CatalogModule,
    NegocioSetupModule,
    NotificationsModule,
  ],
  controllers: [AppController, HealthController],     
  providers: [AppService, 
     { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],

})
export class AppModule {}
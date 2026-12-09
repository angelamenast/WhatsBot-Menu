import { Global, Injectable, Module } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PUBLICADOR_EVENTOS } from './publicador-eventos.port';
import type { PublicadorEventosPort } from './publicador-eventos.port';

// Adaptador del puerto sobre @nestjs/event-emitter (EventEmitterModule.forRoot en AppModule).
@Injectable()
export class EventEmitterPublicadorAdapter implements PublicadorEventosPort {
  constructor(private readonly eventEmitter: EventEmitter2) {}

  publicar(evento: string, payload: object): void {
    // emit y no emitAsync: no se espera a los listeners.
    this.eventEmitter.emit(evento, payload);
  }
}

// Global: cualquier módulo puede inyectar PUBLICADOR_EVENTOS sin importar este módulo, así
// quien publica no cambia su propio módulo para empezar a publicar.
@Global()
@Module({
  providers: [EventEmitterPublicadorAdapter, { provide: PUBLICADOR_EVENTOS, useExisting: EventEmitterPublicadorAdapter }],
  exports: [PUBLICADOR_EVENTOS],
})
export class EventosModule {}

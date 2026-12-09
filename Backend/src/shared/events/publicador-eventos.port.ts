/**
 * Puerto para publicar eventos de dominio entre módulos (p. ej. "usuario.registrado",
 * "pago.procesado"). Quien publica solo conoce este contrato, no la librería de eventos.
 *
 * El adaptador (EventEmitterPublicadorAdapter) lo registra EventosModule de forma global.
 * Publicar no espera a los listeners: un fallo del consumidor no afecta a quien publica.
 */
export interface PublicadorEventosPort {
  publicar(evento: string, payload: object): void;
}

export const PUBLICADOR_EVENTOS = Symbol('PUBLICADOR_EVENTOS');

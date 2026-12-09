/**
 * Contrato del evento "un pago de suscripción llegó a un estado final". Lo publica `payments`
 * al procesar el webhook de Wompi y lo consume `notifications` para avisar al dueño del negocio.
 *
 * Solo lleva ids: el consumidor resuelve plan, negocio y correo, así el evento no arrastra datos
 * personales por logs o listeners.
 */
export const PAGO_PROCESADO_EVENT = 'pago.procesado';

export interface PagoProcesadoEvent {
  transaccionId: string;
  suscripcionId: string;
  estado: 'aprobado' | 'rechazado';
  // true si el pago extendió una suscripción que ya estaba activa o vencida (HU-8.3).
  esRenovacion: boolean;
  occurredAt: Date;
}

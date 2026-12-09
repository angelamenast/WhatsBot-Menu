import type { PlanResumen } from '../../../domain/plan-resumen';

export interface DetallePago {
  correoDueno: string | null;
  nombreNegocio: string;
  plan: PlanResumen;
  fechaFin: Date | null;
}

// Consultas de solo lectura que necesitan los correos. No escribe nada en la base de datos.
export interface DatosNotificacionPort {
  planesActivos(): Promise<PlanResumen[]>;
  usuarioCreadoEn(usuarioId: string): Promise<Date | null>;
  // null si la suscripción no existe o su negocio fue eliminado.
  detallePago(suscripcionId: string): Promise<DetallePago | null>;
}

export const DATOS_NOTIFICACION = Symbol('DATOS_NOTIFICACION');

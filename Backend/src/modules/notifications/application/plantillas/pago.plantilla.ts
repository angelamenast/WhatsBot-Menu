import type { CorreoRenderizado } from '../../domain/correo';
import { formatearLimiteMensajes, formatearPeriodo, formatearPrecio } from '../../domain/plan-resumen';
import type { PlanResumen } from '../../domain/plan-resumen';
import { ACENTO, NOMBRE_MARCA, formatearFechaLarga, renderizarCorreo } from './layout';
import type { Fila } from './layout';

export const ASUNTO_PLAN_ACTIVO = 'Tu plan está activo';
export const ASUNTO_RENOVACION = 'Renovaste tu plan';
export const ASUNTO_PAGO_RECHAZADO = 'No pudimos procesar tu pago';

const MOTIVO = `Recibes este correo porque tu negocio tiene una suscripción en ${NOMBRE_MARCA}.`;

export interface DatosPago {
  nombreNegocio: string;
  plan: PlanResumen;
  fechaFin: Date | null;
  urlFacturacion: string;
}

function filasPlan(plan: PlanResumen): Fila[] {
  return [
    ['Plan', plan.nombre],
    ['Valor', `${formatearPrecio(plan.precio)} / ${formatearPeriodo(plan.duracionMeses)}`],
    ['Mensajes', formatearLimiteMensajes(plan.limiteMensajes)],
  ];
}

// Pago aprobado (H-03): compra nueva o renovación (HU-8.3), con la vigencia que quedó.
export function plantillaPagoAprobado(datos: DatosPago, esRenovacion: boolean): CorreoRenderizado {
  const vigencia: Fila[] = datos.fechaFin ? [['Vigente hasta', formatearFechaLarga(datos.fechaFin)]] : [];

  return renderizarCorreo({
    asunto: esRenovacion ? ASUNTO_RENOVACION : ASUNTO_PLAN_ACTIVO,
    vistaPrevia: esRenovacion
      ? 'Recibimos tu pago y extendimos la vigencia de tu plan.'
      : 'Recibimos tu pago. Tu agente ya puede atender a tus clientes.',
    seccion: 'Tu suscripción',
    etiqueta: 'Pago aprobado',
    titulo: esRenovacion ? `Renovaste tu plan ${datos.plan.nombre}` : `Tu plan ${datos.plan.nombre} está activo`,
    acento: ACENTO.exito,
    destinatario: datos.nombreNegocio,
    parrafos: [
      esRenovacion
        ? 'Recibimos tu pago y sumamos el nuevo periodo a tu suscripción. Tu agente sigue atendiendo sin interrupciones.'
        : 'Recibimos tu pago y tu suscripción quedó activa. Tu agente ya puede atender a tus clientes por WhatsApp.',
    ],
    bloques: [{ tipo: 'detalle', titulo: 'Detalle de tu plan', filas: [...filasPlan(datos.plan), ...vigencia] }],
    boton: { texto: 'Ver mi suscripción', url: datos.urlFacturacion },
    motivo: MOTIVO,
  });
}

// Wompi rechazó, anuló o no pudo procesar el pago: la suscripción no cambia y se puede reintentar.
export function plantillaPagoRechazado(datos: DatosPago): CorreoRenderizado {
  return renderizarCorreo({
    asunto: ASUNTO_PAGO_RECHAZADO,
    vistaPrevia: 'Tu pago no fue aprobado. Puedes intentarlo de nuevo con otro medio de pago.',
    seccion: 'Tu suscripción',
    etiqueta: 'Pago rechazado',
    titulo: 'No pudimos procesar tu pago',
    acento: ACENTO.error,
    destinatario: datos.nombreNegocio,
    parrafos: [
      `El pago de tu plan ${datos.plan.nombre} no fue aprobado. Puedes intentarlo de nuevo con otro medio de pago.`,
    ],
    bloques: [{ tipo: 'detalle', titulo: 'Plan que intentaste pagar', filas: filasPlan(datos.plan) }],
    boton: { texto: 'Intentar de nuevo', url: datos.urlFacturacion },
    motivo: MOTIVO,
  });
}

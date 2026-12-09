import type { CorreoRenderizado } from '../../domain/correo';
import { formatearLimiteMensajes, formatearPeriodo, formatearPrecio } from '../../domain/plan-resumen';
import type { PlanResumen } from '../../domain/plan-resumen';
import { ACENTO, NOMBRE_MARCA, renderizarCorreo } from './layout';
import type { Bloque } from './layout';

export const ASUNTO_BIENVENIDA = `Bienvenido a ${NOMBRE_MARCA}`;

export interface DatosBienvenida {
  nombre: string;
  planes: PlanResumen[];
  urlInicio: string;
}

// Al registrarse el usuario aún no tiene negocio ni suscripción: se le muestran los pasos para
// empezar y los planes disponibles. El detalle de su plan llega en el correo de pago aprobado.
export function plantillaBienvenida(datos: DatosBienvenida): CorreoRenderizado {
  const bloques: Bloque[] = [
    {
      tipo: 'pasos',
      titulo: 'Tus primeros pasos',
      pasos: [
        'Crea el perfil de tu negocio.',
        'Elige el plan que mejor se ajuste a tu negocio.',
        'Carga tu catálogo de productos.',
        'Vincula tu número de WhatsApp y activa tu agente.',
      ],
    },
  ];

  if (datos.planes.length > 0) {
    bloques.push({
      tipo: 'detalle',
      titulo: 'Planes disponibles',
      filas: datos.planes.map((plan) => [
        plan.nombre,
        `${formatearPrecio(plan.precio)} / ${formatearPeriodo(plan.duracionMeses)} · Mensajes: ${formatearLimiteMensajes(plan.limiteMensajes)}`,
      ]),
    });
  }

  return renderizarCorreo({
    asunto: ASUNTO_BIENVENIDA,
    vistaPrevia: 'Tu cuenta está lista. Configura tu negocio y deja que tu agente atienda por WhatsApp.',
    seccion: 'Bienvenida',
    etiqueta: 'Cuenta creada',
    titulo: `¡Te damos la bienvenida a ${NOMBRE_MARCA}!`,
    acento: ACENTO.marca,
    destinatario: datos.nombre,
    parrafos: [
      `Tu cuenta quedó lista. Con ${NOMBRE_MARCA} tu negocio atiende pedidos por WhatsApp con un agente que responde por ti, a cualquier hora.`,
    ],
    bloques,
    boton: { texto: 'Configurar mi negocio', url: datos.urlInicio },
    motivo: `Recibes este correo porque creaste una cuenta en ${NOMBRE_MARCA}.`,
  });
}

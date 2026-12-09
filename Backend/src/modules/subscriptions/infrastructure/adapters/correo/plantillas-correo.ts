import type { AlertaPorVencerCorreo, AlertaVencimientoCorreo } from '../../../application/ports/out/correo.port';
import type { CorreoRenderizado } from '../../../../notifications/domain/correo';
import {
  ACENTO,
  NOMBRE_MARCA,
  formatearFechaLarga,
  renderizarCorreo,
} from '../../../../notifications/application/plantillas/layout';
import type { Acento, Fila } from '../../../../notifications/application/plantillas/layout';

// El diseño (marca, colores, estructura) es el layout compartido de notifications.
export type { CorreoRenderizado };
export { NOMBRE_MARCA, escaparHtml, formatearFechaLarga } from '../../../../notifications/application/plantillas/layout';

export const ASUNTO_POR_VENCER = 'Tu plan está por vencer';
export const ASUNTO_VENCIDO = 'Tu plan venció';

interface Variante {
  asunto: string;
  etiqueta: string;
  titulo: string;
  acento: Acento;
  textoBoton: string;
  // Filas adicionales del bloque de detalle según el tipo de alerta.
  filasExtra: Fila[];
  vistaPrevia: string;
}

export function plantillaPorVencer(alerta: AlertaPorVencerCorreo, urlRenovar: string): CorreoRenderizado {
  const dias = alerta.diasRestantes === 1 ? '1 día' : `${alerta.diasRestantes} días`;
  return renderizar(alerta, urlRenovar, {
    asunto: ASUNTO_POR_VENCER,
    etiqueta: 'Por vencer',
    titulo: `Tu plan vence en ${dias}`,
    acento: ACENTO.aviso,
    textoBoton: 'Renovar mi plan',
    filasExtra: [['Tiempo restante', dias]],
    vistaPrevia: `Renueva antes del ${formatearFechaLarga(alerta.fechaFin)} para que tu agente siga atendiendo.`,
  });
}

export function plantillaVencida(alerta: AlertaVencimientoCorreo, urlRenovar: string): CorreoRenderizado {
  return renderizar(alerta, urlRenovar, {
    asunto: ASUNTO_VENCIDO,
    etiqueta: 'Plan vencido',
    titulo: 'Tu plan venció',
    acento: ACENTO.error,
    textoBoton: 'Reactivar mi plan',
    filasExtra: [['Estado', 'Servicio restringido']],
    vistaPrevia: 'Tu servicio está restringido. Renueva para reactivar tu agente.',
  });
}

// El mensaje es el mismo texto que muestra el dashboard (domain/alertas-vencimiento.ts).
function renderizar(alerta: AlertaVencimientoCorreo, urlRenovar: string, v: Variante): CorreoRenderizado {
  return renderizarCorreo({
    asunto: v.asunto,
    vistaPrevia: v.vistaPrevia,
    seccion: 'Tu suscripción',
    etiqueta: v.etiqueta,
    titulo: v.titulo,
    acento: v.acento,
    destinatario: alerta.nombreNegocio,
    parrafos: [alerta.mensaje],
    bloques: [
      {
        tipo: 'detalle',
        filas: [
          ['Negocio', alerta.nombreNegocio],
          ['Plan', alerta.nombrePlan],
          ['Fecha de vencimiento', formatearFechaLarga(alerta.fechaFin)],
          ...v.filasExtra,
        ],
      },
    ],
    boton: { texto: v.textoBoton, url: urlRenovar },
    motivo: `Recibes este correo porque tu negocio tiene una suscripción en ${NOMBRE_MARCA}.`,
  });
}

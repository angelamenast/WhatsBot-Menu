import type { CorreoRenderizado } from '../../domain/correo';

export const NOMBRE_MARCA = 'Tremia';

// Paleta del frontend (frontend/src/styles/global.css y clases Tailwind de los componentes
// de facturación), para que el correo se vea como la plataforma.
export const COLOR = {
  marca: '#f97316', // primary / orange-500 (logo)
  accion: '#ea580c', // secondary / orange-600: botón y enlaces (mejor contraste con texto blanco)
  fondo: '#fff8f5', // background
  superficie: '#ffffff',
  superficieSuave: '#faf5f0', // surface-container-low
  borde: '#e4e4e7', // zinc-200
  divisor: '#f3eae4', // border-technical
  titulo: '#18181b', // zinc-900
  cuerpo: '#52525b', // zinc-600
  etiqueta: '#71717a', // zinc-500
  pie: '#a1a1aa', // zinc-400
} as const;

// Colores de estado: fondo y texto de la etiqueta, franja superior y borde del detalle.
export interface Acento {
  fondo: string;
  texto: string;
  borde: string;
}

export const ACENTO = {
  marca: { fondo: '#ffedd5', texto: '#9a3412', borde: COLOR.marca },
  exito: { fondo: '#dcfce7', texto: '#166534', borde: '#22c55e' },
  aviso: { fondo: '#fef3c7', texto: '#92400e', borde: '#f59e0b' },
  error: { fondo: '#fee2e2', texto: '#991b1b', borde: '#ef4444' },
} as const satisfies Record<string, Acento>;

const FUENTE = `font-family:'Plus Jakarta Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif;`;

const formatoFechaLarga = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'long',
  timeZone: 'America/Bogota',
});

// "4 de octubre de 2026", en hora de Colombia.
export function formatearFechaLarga(fecha: Date): string {
  return formatoFechaLarga.format(fecha);
}

// Nombres de negocio, plan y usuario los escribe el usuario: se escapan antes de ir al HTML.
export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type Fila = [etiqueta: string, valor: string];

// Bloques del cuerpo, en orden: tabla de detalle (etiqueta → valor) o lista numerada de pasos.
export type Bloque =
  | { tipo: 'detalle'; titulo?: string; filas: Fila[] }
  | { tipo: 'pasos'; titulo: string; pasos: string[] };

export interface ContenidoCorreo {
  asunto: string;
  // Texto oculto que los clientes de correo muestran como vista previa en la bandeja.
  vistaPrevia: string;
  // Rótulo pequeño sobre la etiqueta de estado ("Tu suscripción", "Bienvenida").
  seccion: string;
  etiqueta: string;
  titulo: string;
  acento: Acento;
  // A quién se saluda ("Hola, <destinatario>:").
  destinatario: string;
  parrafos: string[];
  bloques?: Bloque[];
  boton?: { texto: string; url: string };
  // Por qué recibe el correo (pie).
  motivo: string;
}

// HTML con tablas y estilos en línea: es lo único que respetan Gmail, Outlook y los clientes
// móviles por igual. Todo texto variable pasa por escaparHtml.
export function renderizarCorreo(c: ContenidoCorreo): CorreoRenderizado {
  return { asunto: c.asunto, html: renderizarHtml(c), texto: renderizarTexto(c) };
}

function renderizarTexto(c: ContenidoCorreo): string {
  const lineas = [c.titulo, '', `Hola, ${c.destinatario}:`, ''];
  for (const parrafo of c.parrafos) {
    lineas.push(parrafo, '');
  }
  for (const bloque of c.bloques ?? []) {
    if (bloque.tipo === 'detalle') {
      if (bloque.titulo) lineas.push(bloque.titulo);
      lineas.push(...bloque.filas.map(([etiqueta, valor]) => `${etiqueta}: ${valor}`), '');
    } else {
      lineas.push(bloque.titulo, ...bloque.pasos.map((paso, i) => `${i + 1}. ${paso}`), '');
    }
  }
  if (c.boton) {
    lineas.push(`${c.boton.texto}: ${c.boton.url}`, '');
  }
  lineas.push(`— El equipo de ${NOMBRE_MARCA}`);
  return lineas.join('\n');
}

function filasHtml(filas: Fila[]): string {
  return filas
    .map(([etiqueta, valor], i) => {
      const separador = i > 0 ? `border-top:1px solid ${COLOR.divisor};` : '';
      return `
                    <tr>
                      <td style="padding:12px 0;${separador}font-size:14px;color:${COLOR.etiqueta};">${escaparHtml(etiqueta)}</td>
                      <td align="right" style="padding:12px 0;${separador}font-size:14px;color:${COLOR.titulo};font-weight:700;">${escaparHtml(valor)}</td>
                    </tr>`;
    })
    .join('');
}

function tituloBloqueHtml(titulo?: string): string {
  return titulo
    ? `<p style="margin:0 0 10px;font-size:13px;font-weight:800;letter-spacing:0.4px;text-transform:uppercase;color:${COLOR.etiqueta};">${escaparHtml(titulo)}</p>`
    : '';
}

function bloqueHtml(bloque: Bloque, acento: Acento): string {
  if (bloque.tipo === 'detalle') {
    return `
                  <tr>
                    <td style="padding:24px 32px 0;">
                      ${tituloBloqueHtml(bloque.titulo)}
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COLOR.superficieSuave};border-radius:12px;border-left:4px solid ${acento.borde};">
                        <tr>
                          <td style="padding:8px 20px;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${filasHtml(bloque.filas)}
                            </table>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>`;
  }

  const pasos = bloque.pasos
    .map(
      (paso, i) => `
                        <tr>
                          <td width="36" valign="top" style="padding:6px 0;">
                            <span style="display:inline-block;width:26px;height:26px;line-height:26px;border-radius:999px;background-color:${ACENTO.marca.fondo};color:${COLOR.accion};font-size:13px;font-weight:800;text-align:center;">${i + 1}</span>
                          </td>
                          <td style="padding:8px 0;font-size:15px;line-height:22px;color:${COLOR.cuerpo};">${escaparHtml(paso)}</td>
                        </tr>`,
    )
    .join('');

  return `
                  <tr>
                    <td style="padding:24px 32px 0;">
                      ${tituloBloqueHtml(bloque.titulo)}
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${pasos}
                      </table>
                    </td>
                  </tr>`;
}

function botonHtml(boton: { texto: string; url: string }): string {
  const url = escaparHtml(boton.url);
  return `
                  <tr>
                    <td align="center" style="padding:32px 32px 8px;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                        <tr>
                          <td align="center" style="border-radius:12px;background-color:${COLOR.accion};">
                            <a href="${url}" target="_blank" style="display:inline-block;padding:14px 32px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px;">${escaparHtml(boton.texto)}</a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:16px 32px 0;font-size:13px;line-height:20px;color:${COLOR.etiqueta};text-align:center;">
                      Si el botón no funciona, copia y pega este enlace en tu navegador:<br>
                      <a href="${url}" target="_blank" style="color:${COLOR.accion};font-weight:600;word-break:break-all;">${url}</a>
                    </td>
                  </tr>`;
}

function renderizarHtml(c: ContenidoCorreo): string {
  const anio = new Date().getFullYear();
  const parrafos = c.parrafos.map((p) => `<p style="margin:12px 0 0;">${escaparHtml(p)}</p>`).join('');
  const bloques = (c.bloques ?? []).map((b) => bloqueHtml(b, c.acento)).join('');

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${escaparHtml(c.asunto)}</title>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">
  </head>
  <body style="margin:0;padding:0;background-color:${COLOR.fondo};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escaparHtml(c.vistaPrevia)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COLOR.fondo};">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;${FUENTE}">
            <!-- Marca (mismo logo del frontend: cuadro naranja + nombre en naranja) -->
            <tr>
              <td style="padding:0 4px 20px;">
                <span style="display:inline-block;width:36px;height:36px;line-height:36px;border-radius:12px;background-color:${COLOR.marca};color:#ffffff;font-size:18px;font-weight:800;text-align:center;vertical-align:middle;">T</span>
                <span style="font-size:24px;font-weight:800;color:${COLOR.marca};vertical-align:middle;padding-left:10px;letter-spacing:-0.4px;">${NOMBRE_MARCA}</span>
              </td>
            </tr>
            <!-- Tarjeta -->
            <tr>
              <td style="background-color:${COLOR.superficie};border-radius:16px;border:1px solid ${COLOR.borde};overflow:hidden;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr><td style="height:4px;background-color:${c.acento.borde};font-size:0;line-height:0;">&nbsp;</td></tr>
                  <tr>
                    <td style="padding:32px 32px 8px;">
                      <span style="display:block;margin:0 0 12px;font-size:12px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:${COLOR.accion};">${escaparHtml(c.seccion)}</span>
                      <span style="display:inline-block;padding:4px 12px;border-radius:999px;background-color:${c.acento.fondo};color:${c.acento.texto};font-size:11px;font-weight:800;letter-spacing:0.5px;text-transform:uppercase;"><span style="display:inline-block;width:6px;height:6px;border-radius:999px;background-color:${c.acento.borde};vertical-align:middle;margin-right:6px;"></span>${escaparHtml(c.etiqueta)}</span>
                      <h1 style="margin:14px 0 0;font-size:26px;line-height:34px;color:${COLOR.titulo};font-weight:800;letter-spacing:-0.4px;">${escaparHtml(c.titulo)}</h1>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:16px 32px 0;font-size:15px;line-height:24px;color:${COLOR.cuerpo};">
                      <p style="margin:0;">Hola, <strong style="color:${COLOR.titulo};">${escaparHtml(c.destinatario)}</strong>:</p>${parrafos}
                    </td>
                  </tr>${bloques}${c.boton ? botonHtml(c.boton) : ''}
                  <tr><td style="height:32px;font-size:0;line-height:0;">&nbsp;</td></tr>
                </table>
              </td>
            </tr>
            <!-- Pie -->
            <tr>
              <td style="padding:24px 16px 0;font-size:12px;line-height:18px;color:${COLOR.pie};text-align:center;">
                ${escaparHtml(c.motivo)}<br>
                Es un mensaje automático; por favor no respondas a este correo.<br>
                © ${anio} <span style="color:${COLOR.marca};font-weight:700;">${NOMBRE_MARCA}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

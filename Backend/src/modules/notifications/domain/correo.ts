// Contenido ya renderizado de un correo: lo producen las plantillas (funciones puras).
export interface CorreoRenderizado {
  asunto: string;
  html: string;
  texto: string;
}

// Correo listo para enviar.
export interface Correo extends CorreoRenderizado {
  para: string;
  // Si se repite la misma clave, el proveedor no vuelve a enviar (Resend la respeta 24 h).
  claveIdempotencia?: string;
}

// Oculta la parte local del correo para no dejar datos personales completos en los logs.
export function enmascararCorreo(correo: string): string {
  const [local, dominio] = correo.split('@');
  if (!dominio) {
    return '***';
  }
  return `${local.slice(0, 2)}***@${dominio}`;
}

import type { Correo } from '../../../domain/correo';

export interface ResultadoEnvio {
  // Id del proveedor (null en el adaptador de log).
  id: string | null;
}

// Puerto único de envío de correos de la aplicación. El proveedor se elige con EMAIL_PROVIDER:
// "log" (por defecto, solo registra) o "resend" (envío real).
export interface EnviadorCorreoPort {
  enviar(correo: Correo): Promise<ResultadoEnvio>;
}

export const ENVIADOR_CORREO = Symbol('ENVIADOR_CORREO');

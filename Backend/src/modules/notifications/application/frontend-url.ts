import type { ConfigService } from '@nestjs/config';

export const FRONTEND_URL_POR_DEFECTO = 'http://localhost:4321';

// Enlace absoluto al frontend para los botones de los correos ("/billing", "/").
// FRONTEND_URL con "/" final no deja doble barra.
export function urlFrontend(configService: ConfigService, ruta: string): string {
  const base = configService.get<string>('FRONTEND_URL') ?? FRONTEND_URL_POR_DEFECTO;
  return `${base.replace(/\/+$/, '')}${ruta}`;
}

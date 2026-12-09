// Datos de un plan que se muestran en los correos (no es la entidad Plan de payments).
export interface PlanResumen {
  nombre: string;
  precio: number;
  duracionMeses: number;
  // null = mensajes ilimitados.
  limiteMensajes: number | null;
}

const formatoPesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

// "$ 50.000" (el espacio que agrega Intl es de no separación; se normaliza).
export function formatearPrecio(precio: number): string {
  return formatoPesos.format(precio).replace(/\s/g, ' ');
}

// "mes", "año" o "3 meses": se usa como "$ 50.000 / mes".
export function formatearPeriodo(duracionMeses: number): string {
  if (duracionMeses === 1) return 'mes';
  if (duracionMeses === 12) return 'año';
  return `${duracionMeses} meses`;
}

export function formatearLimiteMensajes(limite: number | null): string {
  return limite === null ? 'Ilimitados' : `${new Intl.NumberFormat('es-CO').format(limite)} al mes`;
}

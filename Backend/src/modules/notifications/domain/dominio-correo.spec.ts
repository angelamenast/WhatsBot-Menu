import { enmascararCorreo } from './correo';
import { formatearLimiteMensajes, formatearPeriodo, formatearPrecio } from './plan-resumen';

describe('enmascararCorreo', () => {
  it('oculta la parte local y conserva el dominio', () => {
    expect(enmascararCorreo('ricardo@unicauca.edu.co')).toBe('ri***@unicauca.edu.co');
  });

  it('devuelve *** si el valor no es un correo', () => {
    expect(enmascararCorreo('sin-arroba')).toBe('***');
  });
});

describe('formatos de plan', () => {
  it('precio en pesos colombianos sin decimales', () => {
    expect(formatearPrecio(50000)).toBe('$ 50.000');
    expect(formatearPrecio(1200000)).toBe('$ 1.200.000');
  });

  it('periodo según la duración del plan', () => {
    expect(formatearPeriodo(1)).toBe('mes');
    expect(formatearPeriodo(12)).toBe('año');
    expect(formatearPeriodo(3)).toBe('3 meses');
  });

  it('límite de mensajes con separador de miles o ilimitado', () => {
    expect(formatearLimiteMensajes(1500)).toBe('1.500 al mes');
    expect(formatearLimiteMensajes(null)).toBe('Ilimitados');
  });
});

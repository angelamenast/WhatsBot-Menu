import { ASUNTO_BIENVENIDA, plantillaBienvenida } from './bienvenida.plantilla';
import {
  ASUNTO_PAGO_RECHAZADO,
  ASUNTO_PLAN_ACTIVO,
  ASUNTO_RENOVACION,
  plantillaPagoAprobado,
  plantillaPagoRechazado,
} from './pago.plantilla';
import { renderizarCorreo, ACENTO } from './layout';
import type { PlanResumen } from '../../domain/plan-resumen';

const basico: PlanResumen = { nombre: 'Básico', precio: 50000, duracionMeses: 1, limiteMensajes: 1500 };
const anual: PlanResumen = { nombre: 'Pro anual', precio: 480000, duracionMeses: 12, limiteMensajes: null };

const datosPago = {
  nombreNegocio: 'Tienda QA',
  plan: basico,
  // 4 de octubre a las 8:00 a. m. en Colombia.
  fechaFin: new Date('2026-10-04T13:00:00.000Z'),
  urlFacturacion: 'https://tremia.co/billing',
};

describe('layout de correos', () => {
  it('escapa todo texto variable en el HTML y lo deja tal cual en el texto plano', () => {
    const correo = renderizarCorreo({
      asunto: 'Asunto',
      vistaPrevia: 'v',
      seccion: 's',
      etiqueta: 'e',
      titulo: 't',
      acento: ACENTO.marca,
      destinatario: '<script>x</script>',
      parrafos: ['a & b'],
      bloques: [{ tipo: 'detalle', filas: [['<b>', '"v"']] }, { tipo: 'pasos', titulo: 'Pasos', pasos: ['<i>uno</i>'] }],
      motivo: 'm',
    });

    expect(correo.html).not.toContain('<script>');
    expect(correo.html).not.toContain('<i>uno</i>');
    expect(correo.html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(correo.html).toContain('a &amp; b');
    expect(correo.texto).toContain('Hola, <script>x</script>:');
    expect(correo.texto).toContain('1. <i>uno</i>');
  });

  it('sin botón no incluye enlace de acción', () => {
    const correo = renderizarCorreo({
      asunto: 'a', vistaPrevia: 'v', seccion: 's', etiqueta: 'e', titulo: 't',
      acento: ACENTO.marca, destinatario: 'd', parrafos: [], motivo: 'm',
    });

    expect(correo.html).not.toContain('Si el botón no funciona');
    expect(correo.texto).toContain('— El equipo de Tremia');
  });
});

describe('plantillaBienvenida', () => {
  it('saluda por el nombre, muestra los pasos, los planes y el enlace de inicio', () => {
    const correo = plantillaBienvenida({ nombre: 'Ricardo', planes: [basico, anual], urlInicio: 'https://tremia.co/' });

    expect(correo.asunto).toBe(ASUNTO_BIENVENIDA);
    for (const cuerpo of [correo.html, correo.texto]) {
      expect(cuerpo).toContain('Ricardo');
      expect(cuerpo).toContain('Crea el perfil de tu negocio.');
      expect(cuerpo).toContain('Vincula tu número de WhatsApp y activa tu agente.');
      expect(cuerpo).toContain('$ 50.000 / mes · Mensajes: 1.500 al mes');
      expect(cuerpo).toContain('$ 480.000 / año · Mensajes: Ilimitados');
      expect(cuerpo).toContain('https://tremia.co/');
    }
    expect(correo.html).toContain('Planes disponibles');
  });

  it('sin planes no muestra la sección de planes', () => {
    const correo = plantillaBienvenida({ nombre: 'Ricardo', planes: [], urlInicio: 'https://tremia.co/' });

    expect(correo.html).not.toContain('Planes disponibles');
    expect(correo.texto).toContain('Tus primeros pasos');
  });
});

describe('plantillas de pago', () => {
  it('compra aprobada: plan activo con valor, mensajes y vigencia en hora de Colombia', () => {
    const correo = plantillaPagoAprobado(datosPago, false);

    expect(correo.asunto).toBe(ASUNTO_PLAN_ACTIVO);
    for (const cuerpo of [correo.html, correo.texto]) {
      expect(cuerpo).toContain('Tu plan Básico está activo');
      expect(cuerpo).toContain('Tienda QA');
      expect(cuerpo).toContain('$ 50.000 / mes');
      expect(cuerpo).toContain('1.500 al mes');
      expect(cuerpo).toContain('4 de octubre de 2026');
      expect(cuerpo).toContain('https://tremia.co/billing');
    }
  });

  it('renovación aprobada usa su propio asunto y título', () => {
    const correo = plantillaPagoAprobado({ ...datosPago, plan: anual }, true);

    expect(correo.asunto).toBe(ASUNTO_RENOVACION);
    expect(correo.texto).toContain('Renovaste tu plan Pro anual');
    expect(correo.texto).toContain('$ 480.000 / año');
  });

  it('sin fecha de fin no muestra la fila de vigencia', () => {
    const correo = plantillaPagoAprobado({ ...datosPago, fechaFin: null }, false);

    expect(correo.texto).not.toContain('Vigente hasta');
  });

  it('pago rechazado invita a reintentar desde facturación', () => {
    const correo = plantillaPagoRechazado(datosPago);

    expect(correo.asunto).toBe(ASUNTO_PAGO_RECHAZADO);
    expect(correo.texto).toContain('no fue aprobado');
    expect(correo.texto).toContain('Intentar de nuevo: https://tremia.co/billing');
    expect(correo.texto).not.toContain('Vigente hasta');
  });
});

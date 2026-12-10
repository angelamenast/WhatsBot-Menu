import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnviarBienvenidaUseCase, VENTANA_CUENTA_NUEVA_MS } from './enviar-bienvenida.use-case';
import { NotificarPagoUseCase } from './notificar-pago.use-case';
import type { EnviadorCorreoPort } from '../ports/out/enviador-correo.port';
import type { DatosNotificacionPort, DetallePago } from '../ports/out/datos-notificacion.port';
import type { UsuarioRegistradoEvent } from '../../../../shared/events/usuario-registrado.event';
import type { PagoProcesadoEvent } from '../../../../shared/events/pago-procesado.event';
import type { Correo } from '../../domain/correo';

const AHORA = new Date('2026-12-08T15:00:00.000Z');
const config = { get: () => 'https://tremia.co/' } as unknown as ConfigService;

function dobles() {
  const enviador: jest.Mocked<EnviadorCorreoPort> = {
    enviar: jest.fn<EnviadorCorreoPort['enviar']>().mockResolvedValue({ id: 'email-1' }),
  };
  const datos: jest.Mocked<DatosNotificacionPort> = {
    planesActivos: jest.fn<DatosNotificacionPort['planesActivos']>().mockResolvedValue([
      { nombre: 'Básico', precio: 50000, duracionMeses: 1, limiteMensajes: 1500 },
    ]),
    usuarioCreadoEn: jest.fn<DatosNotificacionPort['usuarioCreadoEn']>(),
    detallePago: jest.fn<DatosNotificacionPort['detallePago']>(),
  };
  return { enviador, datos };
}

const correoEnviado = (enviador: jest.Mocked<EnviadorCorreoPort>) => enviador.enviar.mock.calls[0][0] as Correo;

describe('EnviarBienvenidaUseCase', () => {
  const registro: UsuarioRegistradoEvent = {
    usuarioId: 'user-1',
    email: 'nuevo@negocio.test',
    nombre: 'Ricardo',
    metodo: 'email',
    occurredAt: AHORA,
  };

  afterEach(() => jest.restoreAllMocks());

  it('registro con correo: envía la bienvenida con los planes, el enlace y la clave por usuario', async () => {
    const { enviador, datos } = dobles();

    const resultado = await new EnviarBienvenidaUseCase(enviador, datos, config).execute(registro, AHORA);

    expect(resultado).toBe('enviado');
    const correo = correoEnviado(enviador);
    expect(correo.para).toBe('nuevo@negocio.test');
    expect(correo.claveIdempotencia).toBe('bienvenida-user-1');
    expect(correo.texto).toContain('Ricardo');
    expect(correo.texto).toContain('Básico');
    expect(correo.texto).toContain('Configurar mi negocio: https://tremia.co/');
    // Con correo no hace falta consultar la fecha de creación.
    expect(datos.usuarioCreadoEn).not.toHaveBeenCalled();
  });

  it('Google con cuenta recién creada: envía la bienvenida', async () => {
    const { enviador, datos } = dobles();
    datos.usuarioCreadoEn.mockResolvedValue(new Date(AHORA.getTime() - 60_000));

    const resultado = await new EnviarBienvenidaUseCase(enviador, datos, config).execute(
      { ...registro, metodo: 'google' },
      AHORA,
    );

    expect(resultado).toBe('enviado');
    expect(datos.usuarioCreadoEn).toHaveBeenCalledWith('user-1');
  });

  it.each([
    ['cuenta antigua', new Date(AHORA.getTime() - VENTANA_CUENTA_NUEVA_MS - 1)],
    ['usuario no encontrado', null],
  ])('Google sin cuenta nueva (%s): no envía', async (_caso, creadoEn) => {
    const { enviador, datos } = dobles();
    datos.usuarioCreadoEn.mockResolvedValue(creadoEn);

    const resultado = await new EnviarBienvenidaUseCase(enviador, datos, config).execute(
      { ...registro, metodo: 'google' },
      AHORA,
    );

    expect(resultado).toBe('omitido');
    expect(enviador.enviar).not.toHaveBeenCalled();
  });

  it('sin correo del usuario no envía', async () => {
    const { enviador, datos } = dobles();

    expect(await new EnviarBienvenidaUseCase(enviador, datos, config).execute({ ...registro, email: '' }, AHORA)).toBe(
      'omitido',
    );
    expect(enviador.enviar).not.toHaveBeenCalled();
  });

  it('si no se pueden leer los planes, envía la bienvenida sin la lista', async () => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { enviador, datos } = dobles();
    datos.planesActivos.mockRejectedValue(new Error('timeout'));

    await new EnviarBienvenidaUseCase(enviador, datos, config).execute(registro, AHORA);

    expect(correoEnviado(enviador).html).not.toContain('Planes disponibles');
  });

  it('propaga el error del enviador (lo maneja el listener)', async () => {
    const { enviador, datos } = dobles();
    enviador.enviar.mockRejectedValue(new Error('Resend respondió 500'));

    await expect(new EnviarBienvenidaUseCase(enviador, datos, config).execute(registro, AHORA)).rejects.toThrow('500');
  });
});

describe('NotificarPagoUseCase', () => {
  const detalle: DetallePago = {
    correoDueno: 'dueno@negocio.test',
    nombreNegocio: 'Tienda QA',
    plan: { nombre: 'Básico', precio: 50000, duracionMeses: 1, limiteMensajes: 1500 },
    fechaFin: new Date('2027-01-08T15:00:00.000Z'),
  };
  const pago: PagoProcesadoEvent = {
    transaccionId: 'tx-1',
    suscripcionId: 'sus-1',
    estado: 'aprobado',
    esRenovacion: false,
    occurredAt: AHORA,
  };

  it('pago aprobado: envía "plan activo" al dueño con la clave por transacción y estado', async () => {
    const { enviador, datos } = dobles();
    datos.detallePago.mockResolvedValue(detalle);

    const resultado = await new NotificarPagoUseCase(enviador, datos, config).execute(pago);

    expect(resultado).toBe('enviado');
    expect(datos.detallePago).toHaveBeenCalledWith('sus-1');
    const correo = correoEnviado(enviador);
    expect(correo.para).toBe('dueno@negocio.test');
    expect(correo.asunto).toBe('Tu plan está activo');
    expect(correo.claveIdempotencia).toBe('pago-tx-1-aprobado');
    expect(correo.texto).toContain('https://tremia.co/billing');
  });

  it('renovación aprobada: usa el asunto de renovación', async () => {
    const { enviador, datos } = dobles();
    datos.detallePago.mockResolvedValue(detalle);

    await new NotificarPagoUseCase(enviador, datos, config).execute({ ...pago, esRenovacion: true });

    expect(correoEnviado(enviador).asunto).toBe('Renovaste tu plan');
  });

  it('pago rechazado: envía el aviso de rechazo', async () => {
    const { enviador, datos } = dobles();
    datos.detallePago.mockResolvedValue(detalle);

    await new NotificarPagoUseCase(enviador, datos, config).execute({ ...pago, estado: 'rechazado' });

    const correo = correoEnviado(enviador);
    expect(correo.asunto).toBe('No pudimos procesar tu pago');
    expect(correo.claveIdempotencia).toBe('pago-tx-1-rechazado');
  });

  it.each([
    ['suscripción o negocio no encontrado', null],
    ['dueño sin correo', { ...detalle, correoDueno: null }],
  ])('no envía si %s', async (_caso, valor) => {
    const { enviador, datos } = dobles();
    datos.detallePago.mockResolvedValue(valor);

    expect(await new NotificarPagoUseCase(enviador, datos, config).execute(pago)).toBe('omitido');
    expect(enviador.enviar).not.toHaveBeenCalled();
  });
});

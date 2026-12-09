import { jest } from '@jest/globals';
import type { PublicadorEventosPort } from '../../../../../../shared/events/publicador-eventos.port';
import { ProcesarWebhookPagoUseCase } from './procesar-webhook-pago.use-case';
import { ProcesarWebhookPagoCommand } from '../dto/procesar-webhook-pago.command';
import { Plan } from '../../../entities/plan.entity';
import { TransaccionPago } from '../../../entities/transaccion-pago.entity';
import type { EstadoTransaccion } from '../../../entities/transaccion-pago.entity';
import { Suscripcion } from '../../../entities/suscripcion.entity';
import type { EstadoSuscripcion } from '../../../entities/suscripcion.entity';
import type { TransaccionPagoRepository } from '../../transaccion-pago.repository';
import type { SuscripcionRepository } from '../../suscripcion.repository';
import type { PlanRepository } from '../../plan.repository';
import { PAGO_PROCESADO_EVENT } from '../../../../../../shared/events/pago-procesado.event';

// Evento "pago.procesado" que usa notifications para el correo del resultado. El comportamiento
// del webhook en sí está en procesar-webhook-pago.use-case.spec.ts.
const AHORA = new Date('2026-10-02T15:00:00.000Z');
const INICIO = new Date('2026-09-12T15:00:00.000Z');

const transaccion = (estado: EstadoTransaccion) => new TransaccionPago('tx-1', 'sus-1', 'test_AbC123', 50000, estado);
const suscripcion = (estado: EstadoSuscripcion, fechaFin: Date | null) =>
  new Suscripcion('sus-1', 'neg-1', 'plan-1', estado, INICIO, fechaFin);
const command = (estado: ProcesarWebhookPagoCommand['estadoTransaccion']) =>
  new ProcesarWebhookPagoCommand('test_AbC123', estado);

describe('ProcesarWebhookPagoUseCase · evento de pago', () => {
  let transacciones: jest.Mocked<TransaccionPagoRepository>;
  let suscripciones: jest.Mocked<SuscripcionRepository>;
  let planes: jest.Mocked<PlanRepository>;
  let emit: jest.Mock<PublicadorEventosPort['publicar']>;
  let useCase: ProcesarWebhookPagoUseCase;

  beforeEach(() => {
    transacciones = { crear: jest.fn(), buscarPorReferencia: jest.fn(), actualizarEstado: jest.fn() };
    suscripciones = { crear: jest.fn(), buscarPorId: jest.fn(), actualizarEstado: jest.fn() };
    planes = { buscarPorId: jest.fn(), obtenerTodos: jest.fn() };
    planes.buscarPorId.mockResolvedValue(new Plan('plan-1', 'Pro', 50000, null, null, 1));
    emit = jest.fn<PublicadorEventosPort['publicar']>();
    useCase = new ProcesarWebhookPagoUseCase(transacciones, suscripciones, planes, { publicar: emit } as PublicadorEventosPort);
  });

  it('compra aprobada: publica "aprobado" sin renovación después de actualizar la transacción', async () => {
    transacciones.buscarPorReferencia.mockResolvedValue(transaccion('pendiente'));
    suscripciones.buscarPorId.mockResolvedValue(suscripcion('pendiente', null));

    await useCase.execute(command('APPROVED'), AHORA);

    expect(emit).toHaveBeenCalledWith(PAGO_PROCESADO_EVENT, {
      transaccionId: 'tx-1',
      suscripcionId: 'sus-1',
      estado: 'aprobado',
      esRenovacion: false,
      occurredAt: AHORA,
    });
    expect(transacciones.actualizarEstado.mock.invocationCallOrder[0]).toBeLessThan(emit.mock.invocationCallOrder[0]);
  });

  it('renovación aprobada: publica con esRenovacion', async () => {
    transacciones.buscarPorReferencia.mockResolvedValue(transaccion('pendiente'));
    suscripciones.buscarPorId.mockResolvedValue(suscripcion('activa', new Date('2026-10-05T15:00:00.000Z')));

    await useCase.execute(command('APPROVED'), AHORA);

    expect(emit).toHaveBeenCalledWith(PAGO_PROCESADO_EVENT, expect.objectContaining({ estado: 'aprobado', esRenovacion: true }));
  });

  it.each(['DECLINED', 'VOIDED', 'ERROR'] as const)('%s: publica "rechazado"', async (estado) => {
    transacciones.buscarPorReferencia.mockResolvedValue(transaccion('pendiente'));

    await useCase.execute(command(estado), AHORA);

    expect(emit).toHaveBeenCalledWith(
      PAGO_PROCESADO_EVENT,
      expect.objectContaining({ transaccionId: 'tx-1', suscripcionId: 'sus-1', estado: 'rechazado' }),
    );
  });

  it('no publica si el estado no es final ni si la transacción ya estaba aprobada', async () => {
    transacciones.buscarPorReferencia.mockResolvedValue(transaccion('pendiente'));
    await useCase.execute(command('PENDING' as never), AHORA);

    transacciones.buscarPorReferencia.mockResolvedValue(transaccion('aprobado'));
    await useCase.execute(command('APPROVED'), AHORA);

    expect(emit).not.toHaveBeenCalled();
  });

  it('no publica si falla la actualización (Wompi reintentará)', async () => {
    transacciones.buscarPorReferencia.mockResolvedValue(transaccion('pendiente'));
    suscripciones.buscarPorId.mockResolvedValue(suscripcion('pendiente', null));
    suscripciones.actualizarEstado.mockRejectedValue(new Error('db'));

    await expect(useCase.execute(command('APPROVED'), AHORA)).rejects.toThrow('db');
    expect(emit).not.toHaveBeenCalled();
  });

  it('un error al publicar no hace fallar el webhook', async () => {
    transacciones.buscarPorReferencia.mockResolvedValue(transaccion('pendiente'));
    suscripciones.buscarPorId.mockResolvedValue(suscripcion('pendiente', null));
    emit.mockImplementation(() => {
      throw new Error('listener roto');
    });

    await expect(useCase.execute(command('APPROVED'), AHORA)).resolves.toBeUndefined();
  });
});

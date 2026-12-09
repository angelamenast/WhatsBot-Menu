import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { UsuarioRegistradoListener } from './usuario-registrado.listener';
import { PagoProcesadoListener } from './pago-procesado.listener';
import type { EnviarBienvenidaUseCase } from '../../application/use-cases/enviar-bienvenida.use-case';
import type { NotificarPagoUseCase } from '../../application/use-cases/notificar-pago.use-case';

const registro = {
  usuarioId: 'user-1',
  email: 'nuevo@negocio.test',
  nombre: 'Ricardo',
  metodo: 'email' as const,
  occurredAt: new Date(),
};
const pago = {
  transaccionId: 'tx-1',
  suscripcionId: 'sus-1',
  estado: 'aprobado' as const,
  esRenovacion: false,
  occurredAt: new Date(),
};

describe('listeners de notificaciones', () => {
  let error: ReturnType<typeof jest.spyOn>;

  beforeEach(() => {
    error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('UsuarioRegistradoListener delega en el caso de uso', async () => {
    const execute = jest.fn<EnviarBienvenidaUseCase['execute']>().mockResolvedValue('enviado');

    await new UsuarioRegistradoListener({ execute } as unknown as EnviarBienvenidaUseCase).handle(registro);

    expect(execute).toHaveBeenCalledWith(registro);
  });

  it('UsuarioRegistradoListener no propaga errores y registra solo el id', async () => {
    const execute = jest.fn<EnviarBienvenidaUseCase['execute']>().mockRejectedValue(new Error('Resend caído'));

    await expect(
      new UsuarioRegistradoListener({ execute } as unknown as EnviarBienvenidaUseCase).handle(registro),
    ).resolves.toBeUndefined();

    const linea = error.mock.calls[0][0] as string;
    expect(linea).toContain('user-1');
    expect(linea).toContain('Resend caído');
    expect(linea).not.toContain('nuevo@negocio.test');
  });

  it('PagoProcesadoListener delega en el caso de uso', async () => {
    const execute = jest.fn<NotificarPagoUseCase['execute']>().mockResolvedValue('enviado');

    await new PagoProcesadoListener({ execute } as unknown as NotificarPagoUseCase).handle(pago);

    expect(execute).toHaveBeenCalledWith(pago);
  });

  it('PagoProcesadoListener no propaga errores', async () => {
    const execute = jest.fn<NotificarPagoUseCase['execute']>().mockRejectedValue(new Error('timeout'));

    await expect(
      new PagoProcesadoListener({ execute } as unknown as NotificarPagoUseCase).handle(pago),
    ).resolves.toBeUndefined();
    expect(error.mock.calls[0][0]).toContain('tx-1');
  });
});

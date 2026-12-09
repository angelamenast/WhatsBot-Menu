import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import { AlertasCorreoAdapter } from './alertas-correo.adapter';
import type { EnviadorCorreoPort } from '../../../notifications/application/ports/out/enviador-correo.port';
import type { Correo } from '../../../notifications/domain/correo';

const alerta = {
  destinatario: 'ricardo@unicauca.edu.co',
  nombreNegocio: 'Tienda QA',
  nombrePlan: 'Pro',
  fechaFin: new Date('2026-10-04T13:00:00.000Z'),
  diasRestantes: 3,
  mensaje: 'Tu plan vence en 3 días. Renuévalo aquí.',
};

const config = (frontendUrl?: string) => ({ get: () => frontendUrl }) as unknown as ConfigService;

function adaptador(frontendUrl?: string) {
  const enviar = jest.fn<EnviadorCorreoPort['enviar']>().mockResolvedValue({ id: 'email-1' });
  return { enviar, adapter: new AlertasCorreoAdapter({ enviar }, config(frontendUrl)) };
}

const enviado = (enviar: jest.Mock<EnviadorCorreoPort['enviar']>) => enviar.mock.calls[0][0] as Correo;

describe('AlertasCorreoAdapter', () => {
  it('por vencer: entrega al enviador la plantilla con el enlace de renovación', async () => {
    const { enviar, adapter } = adaptador('https://front.test/');

    await adapter.enviarAlertaPorVencer(alerta);

    const correo = enviado(enviar);
    expect(correo.para).toBe('ricardo@unicauca.edu.co');
    expect(correo.asunto).toBe('Tu plan está por vencer');
    // FRONTEND_URL con "/" final no deja doble barra en el enlace.
    expect(correo.texto).toContain('https://front.test/billing');
    expect(correo.html).toContain('https://front.test/billing');
  });

  it('vencida: usa el asunto de restricción', async () => {
    const { enviar, adapter } = adaptador('https://front.test');

    await adapter.enviarAlertaVencida(alerta);

    expect(enviado(enviar).asunto).toBe('Tu plan venció');
  });

  it('sin FRONTEND_URL el enlace apunta al frontend local', async () => {
    const { enviar, adapter } = adaptador(undefined);

    await adapter.enviarAlertaVencida(alerta);

    expect(enviado(enviar).texto).toContain('http://localhost:4321/billing');
  });

  it('propaga el error del enviador para que el job lo cuente como fallido', async () => {
    const { enviar, adapter } = adaptador('https://front.test');
    enviar.mockRejectedValue(new Error('Resend respondió 403'));

    await expect(adapter.enviarAlertaPorVencer(alerta)).rejects.toThrow('403');
  });
});

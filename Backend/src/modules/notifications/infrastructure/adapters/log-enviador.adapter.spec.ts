import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { LogEnviadorAdapter } from './log-enviador.adapter';

describe('LogEnviadorAdapter', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('registra el correo en una línea, sin exponer el destinatario completo ni enviarlo', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const resultado = await new LogEnviadorAdapter().enviar({
      para: 'ricardo@unicauca.edu.co',
      asunto: 'Tu plan venció',
      html: '<p>no se registra</p>',
      texto: 'Tu plan venció\n\nHola, Tienda QA:\n\nVence: 4 de octubre de 2026',
    });

    expect(resultado).toEqual({ id: null });
    const linea = log.mock.calls[0][0] as string;
    expect(linea).toContain('[simulado]');
    expect(linea).toContain('ri***@unicauca.edu.co');
    expect(linea).not.toContain('ricardo@');
    expect(linea).toContain('Asunto: Tu plan venció');
    expect(linea).toContain('Hola, Tienda QA: | Vence: 4 de octubre de 2026');
    expect(linea).not.toContain('<p>');
    expect(linea).not.toContain('\n');
  });
});

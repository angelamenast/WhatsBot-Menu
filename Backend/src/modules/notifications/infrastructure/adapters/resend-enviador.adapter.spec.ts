import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RESEND_API_URL, ResendEnviadorAdapter } from './resend-enviador.adapter';
import type { Correo } from '../../domain/correo';

const API_KEY = 're_clave_de_prueba';

const correo: Correo = {
  para: 'ricardo@unicauca.edu.co',
  asunto: 'Tu plan está activo',
  html: '<p>html</p>',
  texto: 'texto',
};

function config(valores: Record<string, string | undefined>): ConfigService {
  return { get: (clave: string) => valores[clave] } as unknown as ConfigService;
}

const configCompleta = { RESEND_API_KEY: API_KEY, EMAIL_FROM: 'Tremia <notificaciones@mail.tremia.co>' };

function respuesta(status: number, cuerpo: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers });
}

describe('ResendEnviadorAdapter', () => {
  const fetchOriginal = global.fetch;
  let fetchMock: jest.Mock<typeof fetch>;
  let log: ReturnType<typeof jest.spyOn>;

  beforeEach(() => {
    fetchMock = jest.fn<typeof fetch>();
    global.fetch = fetchMock;
    log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    global.fetch = fetchOriginal;
    jest.restoreAllMocks();
  });

  it('envía a la API de Resend con remitente, destinatario, asunto, HTML y texto', async () => {
    fetchMock.mockResolvedValue(respuesta(200, { id: 'email-1' }));

    const resultado = await new ResendEnviadorAdapter(config(configCompleta)).enviar(correo);

    expect(resultado).toEqual({ id: 'email-1' });
    const [url, opciones] = fetchMock.mock.calls[0];
    expect(url).toBe(RESEND_API_URL);
    expect(opciones?.method).toBe('POST');
    expect(opciones?.headers).toMatchObject({ Authorization: `Bearer ${API_KEY}` });
    expect(opciones?.headers).not.toHaveProperty('Idempotency-Key');
    expect(JSON.parse(opciones?.body as string)).toEqual({
      from: 'Tremia <notificaciones@mail.tremia.co>',
      to: ['ricardo@unicauca.edu.co'],
      subject: 'Tu plan está activo',
      html: '<p>html</p>',
      text: 'texto',
    });
  });

  it('manda la clave de idempotencia en el header Idempotency-Key', async () => {
    fetchMock.mockResolvedValue(respuesta(200, { id: 'email-2' }));

    await new ResendEnviadorAdapter(config(configCompleta)).enviar({ ...correo, claveIdempotencia: 'pago-tx-1-aprobado' });

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ 'Idempotency-Key': 'pago-tx-1-aprobado' });
  });

  it('registra el envío sin exponer el correo completo ni la API key', async () => {
    fetchMock.mockResolvedValue(respuesta(200, { id: 'email-1' }));

    await new ResendEnviadorAdapter(config(configCompleta)).enviar(correo);

    const linea = log.mock.calls[0][0] as string;
    expect(linea).toContain('ri***@unicauca.edu.co');
    expect(linea).toContain('email-1');
    expect(linea).not.toContain('ricardo@');
    expect(linea).not.toContain(API_KEY);
  });

  it('lanza un error con el estado y el mensaje de Resend si la respuesta no es 2xx', async () => {
    fetchMock.mockResolvedValue(respuesta(403, { message: 'You can only send testing emails to your own email address' }));

    await expect(new ResendEnviadorAdapter(config(configCompleta)).enviar(correo)).rejects.toThrow(
      'Resend respondió 403: You can only send testing emails to your own email address',
    );
  });

  it('ante un 429 espera lo que indica Retry-After y reintenta una vez', async () => {
    fetchMock
      .mockResolvedValueOnce(respuesta(429, { message: 'Too many requests' }, { 'retry-after': '2' }))
      .mockResolvedValueOnce(respuesta(200, { id: 'email-4' }));
    const adapter = new ResendEnviadorAdapter(config(configCompleta));
    const esperar = jest.fn((_ms: number) => Promise.resolve());
    adapter.esperar = esperar;

    await adapter.enviar(correo);

    expect(esperar).toHaveBeenCalledWith(2000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('si el reintento también recibe 429, falla sin más intentos', async () => {
    fetchMock.mockResolvedValue(respuesta(429, { message: 'Too many requests' }));
    const adapter = new ResendEnviadorAdapter(config(configCompleta));
    const esperar = jest.fn((_ms: number) => Promise.resolve());
    adapter.esperar = esperar;

    await expect(adapter.enviar(correo)).rejects.toThrow('Resend respondió 429');
    expect(esperar).toHaveBeenCalledWith(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('validarConfiguracion exige RESEND_API_KEY y EMAIL_FROM', () => {
    expect(() => new ResendEnviadorAdapter(config({})).validarConfiguracion()).toThrow(
      'EMAIL_PROVIDER=resend requiere RESEND_API_KEY y EMAIL_FROM en el entorno.',
    );
    expect(() => new ResendEnviadorAdapter(config(configCompleta)).validarConfiguracion()).not.toThrow();
  });

  it('no llama a Resend si falta la configuración', async () => {
    await expect(new ResendEnviadorAdapter(config({ EMAIL_FROM: 'x@y.co' })).enviar(correo)).rejects.toThrow(
      'RESEND_API_KEY',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

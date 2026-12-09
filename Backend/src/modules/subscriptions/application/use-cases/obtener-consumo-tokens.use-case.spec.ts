import { jest } from '@jest/globals';
import { ObtenerConsumoTokensUseCase } from './obtener-consumo-tokens.use-case';
import type { ObtenerEstadoSuscripcionUseCase, EstadoSuscripcionResult } from './obtener-estado-suscripcion.use-case';
import type { ConsumoTokensRepository } from '../../domain/repositories/consumo-tokens.repository';

const AHORA = new Date('2026-12-09T12:00:00.000Z');
const FIN = new Date('2026-12-20T12:00:00.000Z');

const estado = (parcial: Partial<EstadoSuscripcionResult>): EstadoSuscripcionResult => ({
  estado: 'ACTIVO',
  negocioId: 'neg-1',
  suscripcionId: 'sus-1',
  plan: { id: 'plan-1', nombre: 'Básico', precio: 15000, duracionMeses: 1 },
  fechaFin: FIN,
  diasRestantes: 11,
  puedeEditar: true,
  puedeUsarAgente: true,
  alerta: null,
  ...parcial,
});

describe('ObtenerConsumoTokensUseCase', () => {
  let obtenerEstado: { execute: jest.Mock<ObtenerEstadoSuscripcionUseCase['execute']> };
  let repository: jest.Mocked<ConsumoTokensRepository>;
  let useCase: ObtenerConsumoTokensUseCase;

  beforeEach(() => {
    obtenerEstado = { execute: jest.fn() };
    repository = { consultarPeriodoActual: jest.fn() };
    useCase = new ObtenerConsumoTokensUseCase(obtenerEstado as unknown as ObtenerEstadoSuscripcionUseCase, repository);
  });

  it('devuelve los tokens del periodo, el límite del plan y el porcentaje usado', async () => {
    obtenerEstado.execute.mockResolvedValue(estado({}));
    repository.consultarPeriodoActual.mockResolvedValue({
      tokensUsados: 12_500,
      limiteTokens: 50_000,
      periodoInicio: new Date('2026-11-20T12:00:00.000Z'),
      periodoFin: FIN,
    });

    const resultado = await useCase.execute('user-1', AHORA);

    expect(repository.consultarPeriodoActual).toHaveBeenCalledWith('neg-1', FIN, AHORA);
    expect(resultado).toEqual({
      planVigente: true,
      tokensUsados: 12_500,
      limiteTokens: 50_000,
      porcentajeUsado: 25,
      periodoInicio: new Date('2026-11-20T12:00:00.000Z'),
      periodoFin: FIN,
    });
  });

  it('con un plan sin límite no calcula porcentaje', async () => {
    obtenerEstado.execute.mockResolvedValue(estado({}));
    repository.consultarPeriodoActual.mockResolvedValue({ tokensUsados: 900, limiteTokens: null, periodoInicio: AHORA, periodoFin: FIN });

    const resultado = await useCase.execute('user-1', AHORA);

    expect(resultado.porcentajeUsado).toBeNull();
    expect(resultado.limiteTokens).toBeNull();
  });

  it.each([
    ['sin negocio', estado({ negocioId: null, estado: 'SIN_PLAN', fechaFin: null })],
    ['sin plan', estado({ estado: 'SIN_PLAN', fechaFin: null })],
    ['con el plan vencido', estado({ estado: 'VENCIDO', puedeUsarAgente: false })],
  ])('%s no consulta el contador y responde sin plan vigente', async (_caso, actual) => {
    obtenerEstado.execute.mockResolvedValue(actual);

    const resultado = await useCase.execute('user-1', AHORA);

    expect(repository.consultarPeriodoActual).not.toHaveBeenCalled();
    expect(resultado).toEqual(expect.objectContaining({ planVigente: false, tokensUsados: 0, periodoInicio: null }));
  });
});

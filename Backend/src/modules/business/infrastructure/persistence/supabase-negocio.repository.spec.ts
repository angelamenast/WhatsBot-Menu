import { jest } from '@jest/globals';
import { SupabaseNegocioRepository } from './supabase-negocio.repository';
import { NegocioYaExisteError } from '../../domain/errors/business.errors';
import type { SupabaseService } from '../../../../shared/supabase/supabase.service';

function repositoryWithInsertError(error: { code?: string; message: string }) {
  const single = jest.fn(async () => ({ data: null, error }));
  const select = jest.fn(() => ({ single }));
  const insert = jest.fn(() => ({ select }));
  const from = jest.fn(() => ({ insert }));
  const supabase = { getClient: () => ({ from }) } as unknown as SupabaseService;
  return new SupabaseNegocioRepository(supabase);
}

const datos = { usuarioId: 'user-1', nombreNegocio: 'Mi Negocio', numeroWhatsapp: null, descripcion: null };

describe('SupabaseNegocioRepository.crear', () => {
  it('traduce la violación de unicidad (23505) a NegocioYaExisteError', async () => {
    const repo = repositoryWithInsertError({ code: '23505', message: 'duplicate key value violates unique constraint "uq_negocios_usuario"' });
    await expect(repo.crear(datos)).rejects.toThrow(NegocioYaExisteError);
  });

  it('cualquier otro error de la BD sigue siendo un Error genérico', async () => {
    const repo = repositoryWithInsertError({ code: '23502', message: 'null value' });
    const promesa = repo.crear(datos);
    await expect(promesa).rejects.toThrow('null value');
    await expect(promesa).rejects.not.toBeInstanceOf(NegocioYaExisteError);
  });
});

import { jest } from '@jest/globals';
import { ConfigService } from '@nestjs/config';
import type { PublicadorEventosPort } from '../../../../../shared/events/publicador-eventos.port';
import type { Request } from 'express';
import type { User } from '@supabase/supabase-js';
import { SupabaseService } from '../../../../../shared/supabase/supabase.service';
import { AuthSessionController } from './auth-session.controller';
import { USUARIO_REGISTRADO_EVENT } from '../../../../../shared/events/usuario-registrado.event';

// Evento "usuario.registrado" del registro con Google. El comportamiento del bootstrap en sí
// está en auth-session.controller.spec.ts.
describe('AuthSessionController · evento de registro con Google', () => {
  const peticion = {
    user: { id: 'google-user', email: 'nuevo@gmail.com', user_metadata: { full_name: 'Ricardo Delgado' } },
  } as unknown as Request & { user: User };

  function controlador(upsertError: unknown = null) {
    const upsert = jest.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue({ error: upsertError });
    const emit = jest.fn<PublicadorEventosPort['publicar']>();
    const subject = new AuthSessionController(
      { getClient: () => ({ from: () => ({ upsert }) }) } as unknown as SupabaseService,
      new ConfigService(),
      { publicar: emit } as PublicadorEventosPort,
    );
    return { subject, emit };
  }

  it('al crear el perfil publica el registro con método google', async () => {
    const { subject, emit } = controlador();

    await expect(subject.bootstrap(peticion, { createProfile: true })).resolves.toEqual({ ready: true });

    expect(emit).toHaveBeenCalledWith(
      USUARIO_REGISTRADO_EVENT,
      expect.objectContaining({ usuarioId: 'google-user', email: 'nuevo@gmail.com', nombre: 'Ricardo Delgado', metodo: 'google' }),
    );
  });

  it('no publica si el upsert del perfil falla', async () => {
    const { subject, emit } = controlador({ message: 'db' });

    await expect(subject.bootstrap(peticion, { createProfile: true })).rejects.toThrow();
    expect(emit).not.toHaveBeenCalled();
  });

  it('un error al publicar no afecta el bootstrap', async () => {
    const { subject, emit } = controlador();
    emit.mockImplementation(() => {
      throw new Error('listener roto');
    });

    await expect(subject.bootstrap(peticion, { createProfile: true })).resolves.toEqual({ ready: true });
  });
});

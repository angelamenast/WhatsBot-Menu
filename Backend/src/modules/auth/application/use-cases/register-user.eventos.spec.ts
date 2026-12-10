import { jest } from '@jest/globals';
import type { PublicadorEventosPort } from '../../../../shared/events/publicador-eventos.port';
import { RegisterUserUseCase } from './register-user.use-case';
import type { AuthRepository } from '../../domain/repositories/auth.repository';
import { RegisterCommand } from '../dto/register.command.dto';
import { RegistroPerfilFallidoError } from '../../domain/errors/auth.errors';
import { USUARIO_REGISTRADO_EVENT } from '../../../../shared/events/usuario-registrado.event';

// Evento "usuario.registrado" que usa notifications para la bienvenida. El comportamiento del
// registro en sí está en register-user.use-case.spec.ts.
describe('RegisterUserUseCase · evento de registro', () => {
  let authRepository: jest.Mocked<AuthRepository>;
  let emit: jest.Mock<PublicadorEventosPort['publicar']>;
  let useCase: RegisterUserUseCase;

  beforeEach(() => {
    authRepository = {
      crearUsuarioAuth: jest.fn(),
      crearPerfil: jest.fn(),
      eliminarUsuarioAuth: jest.fn(),
      login: jest.fn(),
      refresh: jest.fn(),
      logout: jest.fn(),
      solicitarRecuperacion: jest.fn(),
    };
    authRepository.crearUsuarioAuth.mockResolvedValue({ id: 'user-1', email: 'nuevo@negocio.test' });
    emit = jest.fn<PublicadorEventosPort['publicar']>();
    useCase = new RegisterUserUseCase(authRepository, { publicar: emit } as PublicadorEventosPort);
  });

  it('publica el registro con id, correo, nombre y método después de crear el perfil', async () => {
    authRepository.crearPerfil.mockResolvedValue({ id: 'user-1', nombre: 'Ricardo', telefono: null });

    await useCase.execute(new RegisterCommand('nuevo@negocio.test', 'Clave1234', 'Ricardo'));

    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith(
      USUARIO_REGISTRADO_EVENT,
      expect.objectContaining({ usuarioId: 'user-1', email: 'nuevo@negocio.test', nombre: 'Ricardo', metodo: 'email' }),
    );
  });

  it('no publica nada si falla la creación del perfil', async () => {
    authRepository.crearPerfil.mockRejectedValue(new Error('db'));

    await expect(useCase.execute(new RegisterCommand('nuevo@negocio.test', 'Clave1234', 'Ricardo'))).rejects.toThrow(
      RegistroPerfilFallidoError,
    );
    expect(emit).not.toHaveBeenCalled();
  });

  it('un error al publicar no deshace ni hace fallar el registro', async () => {
    authRepository.crearPerfil.mockResolvedValue({ id: 'user-1', nombre: 'Ricardo', telefono: null });
    emit.mockImplementation(() => {
      throw new Error('listener roto');
    });

    await expect(useCase.execute(new RegisterCommand('nuevo@negocio.test', 'Clave1234', 'Ricardo'))).resolves.toEqual({
      id: 'user-1',
      email: 'nuevo@negocio.test',
      nombre: 'Ricardo',
    });
    expect(authRepository.eliminarUsuarioAuth).not.toHaveBeenCalled();
  });

  it('sin emisor (como en las pruebas existentes) registra igual', async () => {
    authRepository.crearPerfil.mockResolvedValue({ id: 'user-1', nombre: 'Ricardo', telefono: null });

    await expect(
      new RegisterUserUseCase(authRepository).execute(new RegisterCommand('nuevo@negocio.test', 'Clave1234', 'Ricardo')),
    ).resolves.toMatchObject({ id: 'user-1' });
  });
});

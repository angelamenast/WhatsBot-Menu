/**
 * Contrato del evento "se registró un usuario nuevo". Lo publica `auth` (registro con correo y
 * primer ingreso con Google) y lo consume `notifications` para enviar la bienvenida.
 * Vive en shared para que ninguno de los dos módulos importe al otro.
 *
 * `metodo: 'google'` se publica en cada bootstrap del perfil (también en ingresos posteriores):
 * el consumidor decide si la cuenta es nueva.
 */
export const USUARIO_REGISTRADO_EVENT = 'usuario.registrado';

export interface UsuarioRegistradoEvent {
  usuarioId: string;
  email: string;
  nombre: string;
  metodo: 'email' | 'google';
  occurredAt: Date;
}

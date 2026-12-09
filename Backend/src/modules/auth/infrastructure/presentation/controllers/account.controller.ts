import { BadRequestException, Body, Controller, Patch, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, type User, type UserIdentity } from '@supabase/supabase-js';
import type { Request } from 'express';
import { SupabaseAuthGuard } from '../guards/supabase-auth.guard';
import { UpdateAccountDto } from '../dto/update-account.dto';

// Una cuenta creada con Google tiene providers = ['google'] aunque después cree una contraseña:
// Supabase no añade 'email'. Por eso, al crearla, se marca app_metadata.password_set (solo lo
// escribe el servidor con la service role; el usuario no puede alterarlo).
// Algunas versiones de GoTrue sí crean una identidad 'email' al poner la primera contraseña: también cuenta.
export function accountHasPassword(user: Pick<User, 'app_metadata'> & { identities?: Pick<UserIdentity, 'provider'>[] }): boolean {
  const providers = user.app_metadata?.providers;
  return !Array.isArray(providers) || providers.includes('email') || user.app_metadata?.password_set === true
    || Boolean(user.identities?.some(identity => identity.provider === 'email'));
}

// Mensajes de GoTrue que el usuario puede resolver por su cuenta; el resto queda en el mensaje genérico.
const GOTRUE_MESSAGES: Record<string, string> = {
  weak_password: 'La contraseña es muy débil. Usa al menos 8 caracteres con mayúsculas, números y símbolos.',
  reauthentication_needed: 'Por seguridad, cierra sesión y vuelve a entrar antes de cambiar la contraseña.',
  current_password_required: 'Tu cuenta ya tiene una contraseña. Si no la recuerdas, usa "¿Olvidaste tu contraseña?" en el inicio de sesión.',
  current_password_mismatch: 'Contraseña actual incorrecta',
  same_password: 'La contraseña nueva debe ser distinta de la actual.',
  email_exists: 'Ese correo ya está registrado en otra cuenta.',
};

@Controller('auth/account')
@UseGuards(SupabaseAuthGuard)
export class AccountController {
  constructor(private readonly config: ConfigService) {}

  @Patch()
  async update(@Req() request: Request & { user: User }, @Body() dto: UpdateAccountDto) {
    const url = this.config.getOrThrow<string>('SUPABASE_URL');
    const key = this.config.getOrThrow<string>('SUPABASE_SERVICE_ROLE_KEY');
    const changes: Record<string, unknown> = {};
    if (dto.nombre !== undefined) {
      if (!dto.nombre.trim()) throw new BadRequestException('Escribe tu nombre');
      changes.data = { nombre: dto.nombre.trim(), full_name: dto.nombre.trim() };
    }
    if (dto.email) changes.email = dto.email;
    const creatingPassword = Boolean(dto.password) && !accountHasPassword(request.user);
    if (dto.password) {
      // Quien solo entra con Google y aún no creó contraseña no tiene una actual que comprobar.
      // Sin la lista de proveedores se exige la contraseña actual.
      if (!creatingPassword) {
        if (!dto.currentPassword || !request.user.email) throw new BadRequestException('Escribe tu contraseña actual');
        // Cliente aislado: la comprobación no altera sesiones de otros usuarios.
        const isolated = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
        const { data, error } = await isolated.auth.signInWithPassword({ email: request.user.email, password: dto.currentPassword });
        if (error || data.user?.id !== request.user.id) throw new BadRequestException('Contraseña actual incorrecta');
      }
      changes.password = dto.password;
    }
    if (!Object.keys(changes).length) throw new BadRequestException('No hay cambios para guardar');
    // GoTrue recibe el JWT del usuario, conserva las confirmaciones de email y sus políticas de seguridad.
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/user`, {
      method: 'PUT',
      headers: { apikey: key, Authorization: request.headers.authorization!, 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    });
    let result = await response.json().catch(() => ({}));
    const errorCode: string | undefined = result?.error_code ?? result?.code;
    // GoTrue ya guardó esta misma contraseña antes (un intento anterior que no llegó a dejar la marca, o una
    // cuenta de Google que la creó antes de existir password_set). Rechazarla dejaría la cuenta atascada en el
    // onboarding para siempre: GoTrue comprobó que coincide con la guardada, así que solo falta la marca.
    const alreadyStored = creatingPassword && !response.ok && errorCode === 'same_password' && !changes.email && !changes.data;
    if (!response.ok && !alreadyStored) {
      throw new BadRequestException(GOTRUE_MESSAGES[errorCode ?? ''] ?? 'No se pudo actualizar la cuenta. Comprueba los datos o vuelve a iniciar sesión.');
    }
    if (alreadyStored) result = { ...request.user };
    if (creatingPassword) {
      // GoTrue combina app_metadata: solo se añade la marca, sin tocar providers. Un reintento cubre fallos de red pasajeros.
      const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      let { error } = await admin.auth.admin.updateUserById(request.user.id, { app_metadata: { password_set: true } });
      if (error) ({ error } = await admin.auth.admin.updateUserById(request.user.id, { app_metadata: { password_set: true } }));
      if (error) throw new BadRequestException('La contraseña se creó, pero no se pudo registrar en tu cuenta. Vuelve a intentarlo con la misma contraseña.');
      result.app_metadata = { ...result.app_metadata, password_set: true };
    }
    return { user: result };
  }
}

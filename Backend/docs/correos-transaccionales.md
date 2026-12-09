# Correos transaccionales (módulo `notifications`)

Correos automáticos de Tremia: bienvenida, resultado de pagos y alertas de vencimiento. Todos salen por un único enviador (`ENVIADOR_CORREO`) con la misma marca y paleta del frontend.

## Correos

| Correo | Cuándo se envía | Destinatario | Asunto |
|---|---|---|---|
| Bienvenida | Registro con correo (`POST /api/auth/register`) o registro con Google (`POST /api/auth/bootstrap` con `createProfile: true` y cuenta creada hace menos de 10 min) | El usuario | Bienvenido a Tremia |
| Plan activo | Webhook de Wompi `APPROVED` de una compra nueva | Dueño del negocio | Tu plan está activo |
| Renovación | Webhook `APPROVED` de una suscripción activa o vencida (HU-8.3) | Dueño del negocio | Renovaste tu plan |
| Pago rechazado | Webhook `DECLINED`, `VOIDED` o `ERROR` | Dueño del negocio | No pudimos procesar tu pago |
| Por vencer / Vencido | Job de vencimientos (HU-8.4); ver [api-suscripciones.md](api-suscripciones.md#alertas-de-vencimiento--hu-84) | Dueño del negocio | Tu plan está por vencer / Tu plan venció |

Contenido:
- **Bienvenida:** como el usuario aún no tiene negocio ni suscripción al registrarse, muestra los pasos para empezar y los **planes activos** (nombre, precio, periodo, mensajes) leídos de la tabla `planes`. Si no se pueden leer los planes, se envía sin esa sección. Botón: `FRONTEND_URL/`.
- **Pago:** plan, valor, mensajes incluidos y vigencia (`fecha_fin`, en hora de Colombia). Botón: `FRONTEND_URL/billing`.

## Cómo funciona

`auth` y `payments` no conocen al módulo de correos: publican un evento y `notifications` reacciona.

```
auth / payments ──publicar(evento)──▶ PUBLICADOR_EVENTOS (shared/events, global)
                                            │ EventEmitter2.emit (no espera)
                                            ▼
                      notifications: listener → caso de uso → plantilla → ENVIADOR_CORREO → log | Resend
```

| Evento (`shared/events`) | Lo publica | Datos |
|---|---|---|
| `usuario.registrado` | `RegisterUserUseCase`, `AuthSessionController.bootstrap` | `usuarioId`, `email`, `nombre`, `metodo` (`email` \| `google`) |
| `pago.procesado` | `ProcesarWebhookPagoUseCase` (después de guardar el estado) | `transaccionId`, `suscripcionId`, `estado` (`aprobado` \| `rechazado`), `esRenovacion` |

Garantías:
- **El correo nunca afecta el flujo principal.** Publicar no espera a los listeners; quien publica atrapa cualquier error y cada listener registra los suyos (solo con ids). Si Resend falla, el registro termina igual y el webhook responde a Wompi.
- **Sin duplicados.** Cada correo lleva una clave de idempotencia (`bienvenida-<usuarioId>`, `pago-<transaccionId>-<estado>`); Resend descarta un segundo envío con la misma clave durante 24 h. Además, un webhook `APPROVED` repetido no vuelve a publicar el evento.
- **Solo lectura.** `notifications` no escribe en la base de datos.
- **Datos personales.** Los logs muestran el destinatario enmascarado (`ri***@dominio.com`).

## Variables de entorno (backend)

| Variable | Por defecto | Descripción |
|---|---|---|
| `EMAIL_PROVIDER` | `log` | `log` (no envía; escribe el correo en el log) o `resend` (envío real). |
| `RESEND_API_KEY` | — | API key de Resend. Obligatoria con `EMAIL_PROVIDER=resend`: sin ella la app no arranca. |
| `EMAIL_FROM` | — | Remitente. Con el dominio verificado: `Tremia <notificaciones@mail.tremia.co>`. |
| `FRONTEND_URL` | `http://localhost:4321` | Base de los enlaces de los botones. En producción: `https://tremia.co`. |

En desarrollo no hace falta configurar nada: con `EMAIL_PROVIDER=log` los correos aparecen en la consola con el prefijo `[simulado]`.

## Dominio de envío (`mail.tremia.co`)

Sin dominio verificado, Resend solo entrega al correo dueño de la cuenta. Para enviar a cualquier usuario:
1. Resend → **Domains** → `mail.tremia.co` (ya creado) → copiar los registros DKIM (TXT), SPF (2 CNAME) y DMARC (TXT).
2. Quien administra `tremia.co` los agrega en el DNS del registrador **sin** cambiar los registros existentes.
3. Resend → **Verify DNS Records** → cuando quede *Verified*, cambiar `EMAIL_FROM` a `Tremia <notificaciones@mail.tremia.co>`.

## Correos de Supabase Auth (recuperar contraseña)

El correo de **recuperación de contraseña** lo envía Supabase, no el backend. Para que salga con la marca y el dominio de Tremia (sin código):
1. Resend → **API Keys** → crear una clave nueva con permiso **Sending access** solo para `mail.tremia.co` (no reutilizar la del backend).
2. Supabase → **Authentication → Emails → SMTP Settings** → *Enable custom SMTP*:
   - Host `smtp.resend.com`, puerto `465`, usuario `resend`, contraseña = la clave del paso 1.
   - Sender email `notificaciones@mail.tremia.co`, sender name `Tremia`.
3. Supabase → **Authentication → Emails → Templates → Reset password**: asunto `Restablece tu contraseña de Tremia` y el HTML con la marca (mismo diseño de estos correos; el enlace debe usar `{{ .ConfirmationURL }}`).
4. Supabase → **Authentication → URL Configuration**: *Site URL* = `FRONTEND_URL` de producción y agregar la ruta de restablecimiento del frontend a *Redirect URLs*.

Además, el SMTP propio quita el límite de pocos correos por hora del SMTP por defecto de Supabase.

## Pruebas

- Unitarias: `src/modules/notifications/**/*.spec.ts`, `alertas-correo.adapter.spec.ts` y las specs `*.eventos.spec.ts` de auth y payments (publicación de eventos).
- Manual local: `EMAIL_PROVIDER=log`, registrar un usuario y simular el webhook de Wompi; el correo aparece en el log con `[simulado]`.

## Pendiente

- **Alerta de cuota de IA (80 % / 100 %)**: requiere una tabla para no repetir avisos en el mismo periodo (`notificaciones_enviadas`). Se implementa cuando el equipo apruebe el cambio de base de datos; la misma tabla evitaría que el job de vencimientos repita la alerta si se ejecuta dos veces el mismo día.
- **Verificación de correo al registrarse**: hoy el registro crea la cuenta ya confirmada (`email_confirm: true`), por eso Supabase no envía verificación. Es una decisión del módulo `auth`.

# R1 — Acceso directo a la base de datos por el Data API de Supabase

| Campo | Valor |
|---|---|
| Severidad | Alta |
| Componente | Supabase (esquema `public`, PostgREST) |
| Corrección | `Backend/supabase/migrations/20261126120000_lock_down_data_api.sql` |
| Prueba | `npm run security:rls-check` (Backend) |
| Verificación SQL | `Backend/scripts/security/verify-rls.sql` |
| Reversión de emergencia | `Backend/supabase/rollback/20261126120000_lock_down_data_api.rollback.sql` |

## Hallazgo

Todas las tablas del esquema `public` tienen RLS activo, pero sus políticas se crearon sin `FOR` ni `TO`. Por eso aplican a todas las operaciones (SELECT, INSERT, UPDATE, DELETE) y a todos los roles, con el `USING` como única condición. Además, los roles `anon` y `authenticated` tienen `GRANT ALL` sobre las tablas.

El frontend no usa Supabase directamente y el backend usa la clave `service_role`, que omite RLS. Las políticas no protegían a la aplicación: solo dejaban abierta una puerta paralela.

## Escenario de ataque

1. Un propietario se registra normalmente en Tremia y obtiene su token de sesión de Supabase.
2. Con la anon key del proyecto, que es pública por diseño, llama directamente a PostgREST (`/rest/v1/...`) sin pasar por el backend.
3. Como las filas son "suyas", las políticas lo dejan:
   - insertar una suscripción `activa` hasta 2099 sin pagar;
   - marcar una transacción como `aprobado`;
   - reiniciar su contador de tokens de IA;
   - modificar su negocio saltándose las validaciones del backend.

Impacto: uso del servicio sin pago, consumo ilimitado del modelo de lenguaje (costo directo) y datos inconsistentes.

## Evidencia ANTES

Fecha: `[dd/mm/aaaa]` · Proyecto: Supabase de **pruebas**

```text
[Pegar aquí la salida completa de: CONFIRM_TEST_PROJECT=yes npm run security:rls-check]
```

## Corrección

Migración `20261126120000_lock_down_data_api.sql`, idempotente y en una sola transacción:

1. `REVOKE ALL` sobre tablas y secuencias de `public` para `anon` y `authenticated`.
2. Privilegios por defecto revocados, para que las tablas, secuencias y funciones futuras no nazcan abiertas.
3. Eliminación de todas las políticas de `public`, salvo las dos de `service_role`. RLS sigue activo, así que sin políticas se niega todo por defecto.
4. `EXECUTE` revocado a `PUBLIC`, `anon` y `authenticated` en las funciones `consultar_cuota_tokens`, `crear_pedido`, `periodo_uso_actual` y `registrar_consumo_ia`. Solo `service_role` puede ejecutarlas.

Medidas complementarias:

- `20261126120100_negocios_usuario_unique.sql`: un solo negocio activo por usuario, garantizado en la base de datos.
- `20261126120200_set_plan_token_limits.sql`: límites de tokens por plan.

## Evidencia DESPUÉS

Fecha: `[dd/mm/aaaa]` · Proyecto: Supabase de **pruebas**

```text
[Pegar aquí la salida de security:rls-check después de aplicar la migración. Esperado: T1–T5 BLOQUEADO, T6/T7 OK, código de salida 0]
```

## Verificación en producción

Fecha: `[dd/mm/aaaa]` · Responsable: `[nombre]`

1. Antes de aplicar, ejecutar `scripts/security/check-uso-actual.sql` y `scripts/security/verify-rls.sql`, y guardar las salidas.
2. Aplicar las tres migraciones.
3. Volver a ejecutar `verify-rls.sql`. Lo esperado:
   - solo las dos políticas de `service_role`;
   - 0 privilegios de `anon` y `authenticated`;
   - RLS activo en las 16 tablas;
   - funciones sin `EXECUTE` para `anon` y `authenticated`.
4. Prueba funcional en tremia.vercel.app:
   - registro e inicio de sesión;
   - crear el negocio;
   - catálogo;
   - pedido por WhatsApp;
   - pago de plan.

```text
[Pegar aquí las salidas de verify-rls.sql en producción]
```

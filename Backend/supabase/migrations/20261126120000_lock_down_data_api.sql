-- =============================================================================
-- Bloqueo del Data API (PostgREST) para los roles anon y authenticated
-- =============================================================================
-- Por qué:
--   Todas las tablas de `public` tenían RLS activo, pero sus políticas se crearon
--   sin FOR ni TO (aplican a TODAS las operaciones y a TODOS los roles) y con su
--   USING como única condición. Junto con el GRANT ALL a anon y authenticated,
--   cualquier usuario autenticado podía, con la anon key y su propio JWT, hacer
--   INSERT/UPDATE/DELETE directo contra PostgREST sobre las filas de su negocio:
--   por ejemplo, crearse una suscripción 'activa' hasta 2099 sin pagar, marcar una
--   transacción como 'aprobado' o reiniciar su contador de tokens.
--
-- Por qué no afecta a la aplicación:
--   El frontend no usa Supabase directamente: todo pasa por el backend NestJS, y el
--   backend usa la clave service_role, que omite RLS. Supabase Auth (GoTrue) opera
--   sobre el esquema `auth`, no sobre estas tablas.
--
-- Qué hace (idempotente, en una sola transacción):
--   a) Quita todos los privilegios de anon y authenticated sobre tablas y secuencias.
--   b) Evita que las tablas, secuencias y funciones futuras se creen abiertas.
--   c) Elimina todas las políticas de `public` salvo las de service_role.
--      RLS queda ACTIVADO: sin políticas, PostgREST niega todo por defecto.
--   d) Quita EXECUTE de PUBLIC, anon y authenticated en las funciones de `public`.
--
-- Reversión de emergencia: supabase/rollback/20261126120000_lock_down_data_api.rollback.sql
-- =============================================================================

begin;

-- a) Tablas y secuencias existentes
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- b) Objetos futuros creados por postgres (rol con el que corren las migraciones)
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;

-- c) Políticas: se conservan solo las de service_role
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and policyname not in ('backend can manage negocios', 'backend can insert usuarios')
  loop
    execute format('drop policy if exists %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end
$$;

-- RLS activado en todas las tablas de public (por si alguna quedó sin él)
do $$
declare
  t record;
begin
  for t in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('alter table public.%I enable row level security', t.relname);
  end loop;
end
$$;

-- d) Funciones: solo las ejecuta el backend (service_role).
--    Se recorren todas las funciones de public en lugar de nombrarlas, porque la
--    firma puede variar entre entornos (p. ej. registrar_consumo_ia ganó el
--    parámetro p_modelo en 20261103140000). Se excluyen las que pertenecen a
--    extensiones.
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and not exists (
        select 1 from pg_depend d
        where d.objid = p.oid and d.deptype = 'e'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.firma);
    execute format('grant execute on function %s to service_role', f.firma);
  end loop;
end
$$;

commit;

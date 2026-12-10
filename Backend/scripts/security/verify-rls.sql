-- SOLO LECTURA. Verificación del bloqueo del Data API (20261126120000_lock_down_data_api.sql).
-- Ejecutar en el SQL Editor de Supabase antes y después de aplicar la migración.

-- 1) Políticas de public. Esperado DESPUÉS: solo 'backend can manage negocios' y 'backend can insert usuarios' (rol service_role).
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 2) Privilegios de anon/authenticated sobre tablas de public. Esperado DESPUÉS: 0 filas.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as privilegios
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated')
group by grantee, table_name
order by table_name, grantee;

-- 3) RLS por tabla. Esperado: rls_activo = true en todas.
select c.relname as tabla, c.relrowsecurity as rls_activo, c.relforcerowsecurity as rls_forzado
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind in ('r', 'p')
order by c.relname;

-- 4) Funciones de public y si anon/authenticated pueden ejecutarlas. Esperado DESPUÉS: false en ambas columnas.
select p.proname as funcion,
       pg_get_function_identity_arguments(p.oid) as argumentos,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by p.proname;

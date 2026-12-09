-- =============================================================================
-- Un solo negocio activo por usuario (garantía en la base de datos)
-- =============================================================================
-- Hoy la regla 1:1 usuario-negocio solo se valida en el código con un
-- "consultar y luego insertar". Dos peticiones simultáneas pueden pasar la
-- consulta y crear dos negocios. Este índice único parcial lo impide en la BD.
-- Usa el mismo predicado que idx_negocios_usuario_id (deleted_at IS NULL), así
-- que un negocio borrado lógicamente no bloquea crear uno nuevo.
--
-- Diagnóstico previo (ejecutar a mano para revisar duplicados):
--   select usuario_id, count(*) as total
--   from public.negocios
--   where deleted_at is null
--   group by usuario_id
--   having count(*) > 1;
-- =============================================================================

begin;

do $$
declare
  v_duplicados integer;
begin
  select count(*) into v_duplicados
  from (
    select usuario_id
    from public.negocios
    where deleted_at is null
    group by usuario_id
    having count(*) > 1
  ) d;

  if v_duplicados > 0 then
    raise exception 'Hay % usuario(s) con más de un negocio activo. Resuélvalos antes de aplicar esta migración (ver consulta de diagnóstico en la cabecera).', v_duplicados;
  end if;
end
$$;

create unique index if not exists uq_negocios_usuario
  on public.negocios (usuario_id)
  where (deleted_at is null);

commit;

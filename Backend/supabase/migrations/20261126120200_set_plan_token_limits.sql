-- =============================================================================
-- Límites de tokens y mensajes por plan
-- =============================================================================
-- Los planes tenían limite_tokens = NULL (sin límite), así que la cuota de IA no
-- protegía contra abuso ni contra costos del modelo de lenguaje.
-- Se identifica cada plan por `nombre` y no por `id`, porque los ids son distintos
-- en cada entorno (pruebas y producción).
--
-- El contador (registrar_consumo_ia) suma tokens_entrada + tokens_salida por
-- periodo, y consultar_cuota_tokens compara ese total con planes.limite_tokens.
--
-- Antes de aplicar en producción, revisar el consumo actual con:
--   scripts/security/check-uso-actual.sql
-- =============================================================================

begin;

update public.planes
set limite_tokens = 3000000
where nombre = 'Básico';

update public.planes
set limite_tokens = 30000000,
    limite_mensajes = 10000
where nombre = 'Pro';

-- Aviso si algún plan esperado no existe en este entorno
do $$
begin
  if not exists (select 1 from public.planes where nombre = 'Básico') then
    raise notice 'No existe el plan ''Básico'' en este entorno; no se actualizó.';
  end if;
  if not exists (select 1 from public.planes where nombre = 'Pro') then
    raise notice 'No existe el plan ''Pro'' en este entorno; no se actualizó.';
  end if;
end
$$;

commit;

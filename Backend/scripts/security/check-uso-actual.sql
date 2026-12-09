-- SOLO LECTURA. Consumo de tokens del periodo actual por negocio frente al límite
-- de su plan. Ejecutar en el SQL Editor de Supabase ANTES de aplicar
-- 20261126120200_set_plan_token_limits.sql para ver a quién afectaría el nuevo límite.
-- La columna limite_propuesto refleja los valores de esa migración.

with suscripcion_vigente as (
  select distinct on (s.negocio_id)
         s.negocio_id, s.id as suscripcion_id, s.plan_id, s.fecha_fin
  from public.suscripciones s
  where s.estado = 'activa'
    and s.fecha_fin > now()
  order by s.negocio_id, s.fecha_fin desc
),
periodo as (
  select sv.*, u.periodo_inicio, u.periodo_fin
  from suscripcion_vigente sv
  cross join lateral public.periodo_uso_actual(sv.fecha_fin, now()) u
)
select
  n.nombre_negocio,
  p.nombre                                         as plan,
  pr.periodo_inicio,
  pr.periodo_fin,
  coalesce(c.tokens_usados, 0)                     as tokens_usados,
  p.limite_tokens                                  as limite_actual,
  case p.nombre when 'Básico' then 3000000
                when 'Pro'    then 30000000 end    as limite_propuesto,
  round(100.0 * coalesce(c.tokens_usados, 0)
        / nullif(case p.nombre when 'Básico' then 3000000
                               when 'Pro'    then 30000000 end, 0), 2) as pct_usado_con_propuesto
from periodo pr
join public.negocios n on n.id = pr.negocio_id
join public.planes   p on p.id = pr.plan_id
left join public.contador_uso_periodo c
       on c.negocio_id = pr.negocio_id
      and c.periodo_inicio = pr.periodo_inicio
order by pct_usado_con_propuesto desc nulls last;

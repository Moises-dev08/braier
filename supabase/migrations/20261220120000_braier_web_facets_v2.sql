-- Datos de búsqueda para la web pública, versión 2.
-- Suma lo que usan los cartelitos y la fila de íconos de cada propiedad:
--   mascotas, antigüedad, "ingreso inmediato" (solo si en el CRM dice "Inmediato")
--   y "bajó de precio" (el último cambio de precio de los últimos 30 días fue una baja, misma moneda).
-- Solo lectura y solo de propiedades publicadas. No expone notas, Drive, requisitos ni datos de personas.
drop function if exists public.braier_web_facets();
create function public.braier_web_facets()
returns table(property_id text, operation text, zona text, dormitorios text, banos text, cochera text, sup_cubierta text,
              mascotas text, antiguedad text, ingreso_inmediato boolean, bajo_precio boolean)
language sql
stable
security definer
set search_path = public
as $$
  with ult as (
    select distinct on (c.property_id, c.operation) c.property_id, c.operation, c.valor_anterior a, c.valor_nuevo n
    from public.crm_changes c
    where c.categoria = 'Precio' and c.fecha_registro > now() - interval '30 days'
    order by c.property_id, c.operation, c.fecha_registro desc
  ), baja as (
    select property_id, operation from ult
    where substring(a from '\d[\d.,]*') is not null and substring(n from '\d[\d.,]*') is not null
      and (a ~* 'usd|u\$s|us\$') = (n ~* 'usd|u\$s|us\$')
      and (a ~* 'noche') = (n ~* 'noche')
      and regexp_replace(substring(n from '\d[\d.,]*'), '[.,]', '', 'g')::numeric
        < regexp_replace(substring(a from '\d[\d.,]*'), '[.,]', '', 'g')::numeric
  )
  select d.property_id, d.operation, d.zona, d.dormitorios, d.banos, d.cochera, d.sup_cubierta,
         d.mascotas, d.antiguedad,
         coalesce(d.disponible_desde, '') ~* '^\s*inmediat',
         exists (select 1 from baja b where b.property_id = d.property_id and b.operation = d.operation)
  from public.crm_offer_details d
  join public.braier_properties p on p.id = d.property_id
  where p.published is true and coalesce(p.catalog_archived, false) = false
$$;
revoke all on function public.braier_web_facets() from public;
grant execute on function public.braier_web_facets() to anon, authenticated;

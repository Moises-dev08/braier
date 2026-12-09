-- Datos de búsqueda para la web pública (zona, dormitorios, baños, cochera, m²).
-- Solo lectura y solo de propiedades publicadas. No expone notas, Drive, requisitos ni datos de personas.
create or replace function public.braier_web_facets()
returns table(property_id text, operation text, zona text, dormitorios text, banos text, cochera text, sup_cubierta text)
language sql
stable
security definer
set search_path = public
as $$
  select d.property_id, d.operation, d.zona, d.dormitorios, d.banos, d.cochera, d.sup_cubierta
  from public.crm_offer_details d
  join public.braier_properties p on p.id = d.property_id
  where p.published is true and coalesce(p.catalog_archived, false) = false
$$;
revoke all on function public.braier_web_facets() from public;
grant execute on function public.braier_web_facets() to anon, authenticated;

-- Consultas de la web → CRM, versión 2: suma el pedido "Avisame si aparece algo así" (tipo 'busqueda').
-- La persona queda con su búsqueda cargada (operación, tipos, barrios, dormitorios, presupuesto),
-- así las coincidencias automáticas del CRM (crm_matches) le encuentran propiedad.
-- Si ya existía, solo se completan los campos de búsqueda vacíos (no se pisa lo cargado a mano).
create or replace function public.braier_web_contacto(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tipo text := lower(btrim(coalesce(p->>'tipo', '')));
  nom   text := left(regexp_replace(btrim(coalesce(p->>'nombre', '')), '\s+', ' ', 'g'), 120);
  tel   text := left(btrim(coalesce(p->>'telefono', '')), 40);
  mail  text := left(lower(btrim(coalesce(p->>'email', ''))), 160);
  prop  text := nullif(btrim(coalesce(p->>'property_id', '')), '');
  op    text := nullif(btrim(coalesce(p->>'operation', '')), '');
  nec   text := left(btrim(coalesce(p->>'necesita', '')), 80);
  tprop text := left(btrim(coalesce(p->>'tipo_propiedad', '')), 60);
  ubic  text := left(btrim(coalesce(p->>'ubicacion', '')), 160);
  msg   text := left(btrim(coalesce(p->>'mensaje', '')), 500);
  tweb  text := btrim(coalesce(p->>'tipo_web', ''));
  resu  text := left(btrim(coalesce(p->>'resumen', '')), 200);
  txt   text := left(btrim(coalesce(p->>'texto', '')), 80);
  b_tipos text[] := '{}'; b_zonas text[] := '{}'; b_dorm int; b_max numeric; b_mon text := 'ARS';
  titulo text := ''; v_int text := ''; v_tp text := 'Interesado'; line text; k text;
  pid uuid; dup uuid; nuevo boolean := false; repetida boolean := false; s text;
begin
  if v_tipo not in ('consulta', 'tasacion', 'propietario', 'busqueda') then
    raise exception 'tipo inválido' using errcode = '22023';
  end if;
  if char_length(nom) < 2 or char_length(regexp_replace(tel, '\D', '', 'g')) < 6 then
    raise exception 'faltan nombre o teléfono' using errcode = '22023';
  end if;
  if (select count(*) from crm_people where created_by = 'web' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'demasiados contactos' using errcode = '54000';
  end if;

  -- Propiedad: solo si está publicada en la web
  if prop is not null then
    select coalesce(nullif(card_title, ''), title) into titulo
      from braier_properties where id = prop and published and coalesce(catalog_archived, false) = false;
    if not found then prop := null; op := null; titulo := ''; end if;
  end if;
  if op is not null and op not in ('Venta', 'Alquiler', 'Temporal') then op := null; end if;

  if v_tipo = 'busqueda' then
    b_tipos := case tweb when 'Departamentos' then array['Departamento','Loft'] when 'Casas' then array['Casa','Dúplex','PH']
      when 'Locales' then array['Local comercial','Oficina'] when 'Galpones' then array['Galpón']
      when 'Predios' then array['Predio comercial','Predio industrial'] when 'Terrenos' then array['Terreno'] else '{}'::text[] end;
    if jsonb_typeof(p->'barrios') = 'array' then
      select coalesce(array_agg(left(btrim(z), 60)), '{}') into b_zonas
        from (select jsonb_array_elements_text(p->'barrios') z limit 25) x where btrim(z) <> '';
    end if;
    if coalesce(p->>'dorm', '') ~ '^\d{1,2}$' then b_dorm := (p->>'dorm')::int; end if;
    if coalesce(p->>'max', '') ~ '^\d{1,12}(\.\d+)?$' then b_max := (p->>'max')::numeric; end if;
    if p->>'moneda' = 'USD' then b_mon := 'USD'; end if;
  end if;

  if v_tipo in ('consulta', 'busqueda') then
    v_int := case op when 'Venta' then 'Compra' when 'Alquiler' then 'Alquiler' when 'Temporal' then 'Temporal' else '' end;
  elsif v_tipo = 'tasacion' then
    v_int := 'Tasación'; v_tp := 'Propietario';
  else
    v_int := case when nec ~* 'vend' then 'Vender' when nec ~* 'alquil' then 'Poner en alquiler' else 'Otro' end; v_tp := 'Propietario';
  end if;

  line := '[' || to_char(now() at time zone 'America/Argentina/Cordoba', 'YYYY-MM-DD HH24:MI') || '] Web · '
    || case v_tipo
         when 'consulta' then 'Consultó por ' || coalesce(nullif(titulo, ''), 'una propiedad') || coalesce(' (' || op || ')', '') || ' y abrió el WhatsApp'
         when 'busqueda' then 'Pidió que le avisen cuando entre: ' || coalesce(nullif(resu, ''), 'algo parecido a lo que buscaba')
         when 'tasacion' then 'Pidió tasación' || coalesce(': ' || nullif(tprop, ''), '') || coalesce(' en ' || nullif(ubic, ''), '')
         else 'Quiere ' || lower(coalesce(nullif(nec, ''), 'publicar su propiedad')) || coalesce(' · ' || nullif(tprop, ''), '')
       end
    || case when msg <> '' then E'\n   Mensaje: ' || msg else '' end;

  -- ¿Ya existe? (mismo teléfono o email) → se suma la línea a sus notas
  k := crm_phone_key(tel);
  select id into pid from crm_people
    where activo and ((k <> '' and crm_phone_key(telefono) = k) or (mail <> '' and lower(email) = mail))
    order by created_at limit 1;
  if pid is not null then
    -- misma consulta repetida en 10 minutos: no se duplica
    repetida := exists (select 1 from crm_people where id = pid and updated_at > now() - interval '10 minutes' and notas like '%' || split_part(line, '] ', 2));
    if not repetida then
      update crm_people set notas = case when notas = '' then line else notas || E'\n' || line end,
        email = case when email = '' then mail else email end,
        interes = case when interes = '' then v_int else interes end,
        busca_tipos = case when coalesce(cardinality(busca_tipos), 0) = 0 then b_tipos else busca_tipos end,
        busca_zonas = case when coalesce(cardinality(busca_zonas), 0) = 0 then b_zonas else busca_zonas end,
        busca_dorm_min = coalesce(busca_dorm_min, b_dorm),
        presupuesto_max = coalesce(presupuesto_max, b_max),
        presupuesto_moneda = case when presupuesto_max is null and b_max is not null then b_mon else presupuesto_moneda end,
        updated_at = now()
      where id = pid;
    end if;
  else
    select id into dup from crm_people where activo and lower(btrim(nombre)) = lower(nom) order by created_at limit 1;
    insert into crm_people (nombre, telefono, email, origen, tipo, interes, notas, estado, created_by, posible_duplicado_de,
                            busca_tipos, busca_zonas, busca_dorm_min, presupuesto_max, presupuesto_moneda)
    values (nom, tel, mail, 'Web', v_tp, v_int, line, 'nuevo', 'web', dup,
            b_tipos, b_zonas, b_dorm, b_max, b_mon)
    returning id into pid;
    nuevo := true;
  end if;

  if prop is not null and op is not null then
    insert into crm_person_offers (person_id, property_id, operation)
    select pid, prop, op
    where not exists (select 1 from crm_person_offers where person_id = pid and property_id = prop and operation = op);
  end if;

  -- La tasación sigue guardándose también en su tabla de siempre
  if v_tipo = 'tasacion' then
    insert into braier_appraisals (full_name, phone, email, property_type, location, comment)
    values (nom, tel, mail, coalesce(nullif(tprop, ''), 'Casa'), ubic, msg);
  end if;

  -- Aviso al celular de Uriel y Bernardo
  select decrypted_secret into s from vault.decrypted_secrets where name = 'crm_push_hook' limit 1;
  if s is not null and not repetida then
    perform net.http_post(
      url := 'https://mgoffihhtcnksdhsqpyp.supabase.co/functions/v1/crm-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-hook-secret', s),
      body := jsonb_build_object('categoria', 'Web',
        'titulo', case v_tipo when 'consulta' then 'Consulta desde la web' when 'busqueda' then 'Pidió aviso de búsqueda (web)' when 'tasacion' then 'Pedido de tasación (web)' else 'Propietario desde la web' end
                  || case when nuevo then '' else ' · ya estaba en el CRM' end,
        'cuerpo', split_part(nom, ' ', 1) || ' · ' || coalesce(nullif(titulo, ''), nullif(resu, ''), nullif(ubic, ''), nullif(tprop, ''), nullif(v_int, ''), 'consulta')));
  end if;

  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.braier_web_contacto(jsonb) from public;
grant execute on function public.braier_web_contacto(jsonb) to anon, authenticated;

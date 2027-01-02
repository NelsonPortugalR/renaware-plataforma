-- Motor de equipo · 02 · Las facturas y las declaraciones del equipo, dentro del motor (/cierre/).
-- Lo pendiente, lo emitido y lo declarado viven en Facturación (fact_*) y se leen de ahí. Aquí solo se guarda cómo se trata a cada
-- persona (quién hace su factura, a quién se le avisa) y de qué factura se le habló en cada mensaje.
-- Solo el administrador, por funciones. Este repositorio es público: quién es quién se cargó en la base, no aquí.

create table if not exists me_facturacion (
  persona_id uuid primary key references eq_personas(id),
  emite text check (emite in ('ella', 'nosotros')),           -- quién hace su factura. Vacío: ella
  apoyo boolean,                                              -- false: no se le ofrece facturarle
  avisar_a uuid references eq_personas(id) check (avisar_a <> persona_id),   -- a quién se le escribe lo suyo. Vacío: a ella
  sabe_ruc boolean,                                           -- quien recibe el aviso ya sabe sacar el RUC: va sin el video
  primera boolean,                                            -- true: todavía no factura, aunque figure alguna factura o un RUC de otro negocio
  ruc_en date,                                                -- el día en que avisó que ya tiene su RUC
  dijo_en timestamptz,                                        -- dijo que ya facturó y no se sabe qué día: se espera el cuadro siguiente
  escribir boolean,                                           -- true: sí, aunque no esté en el motor. false: nunca
  antes boolean,                                              -- ya facturaba el año anterior al de la declaración anual
  baja date,                                                  -- dio de baja su RUC: ya no declara cada mes, la anual sí
  nota text, actualizado_en timestamptz not null default now(), por uuid
);
alter table me_facturacion add column if not exists baja date;
alter table me_facturacion enable row level security;
revoke all on me_facturacion from anon, authenticated;
comment on table me_facturacion is 'Motor de equipo: cómo se trata a cada persona en sus facturas y declaraciones.';
-- De qué habló un mensaje: {"f": {"<factura>": "primera" | "ya"}} en los de comisiones pendientes, {"x": ["<factura>"]} en «ya la facturamos»
alter table me_envios add column if not exists datos jsonb;

-- Las reglas, para cambiarlas sin tocar la página.
-- deposito: qué se dice según el día en que se emite (0 = domingo). El cronograma de Rena Ware (su correo del 28/12/2026): sábado, domingo y lunes se pagan
-- el miércoles; martes y miércoles, el viernes; jueves y viernes, el lunes. Nelson deja un margen: «entre el miércoles y viernes», «entre el lunes y miércoles».
-- pdf_de: el nombre de quien manda el PDF de cada semana, para decirlo en la página. Se pone solo en la base, no aquí.
-- mensual y anual: «avisos» son los días antes del vencimiento. Anual 2026: R. de Superintendencia 000249-2026/SUNAT. «general» es para quien empezó
-- en 2026 (Informe 41-2024-SUNAT/7T0000); «ampliado», para personas y MYPE que ya venían de antes.
insert into ci_reglas (id, valor, nota) values ('facturacion', '{"espera":5,"monto_minimo":20,"monto_chico":100,
  "deposito":{"0":"entre el lunes y miércoles","1":"entre el miércoles y viernes","2":"el viernes","3":"el viernes","4":"entre el lunes y miércoles","5":"entre el lunes y miércoles","6":"entre el lunes y miércoles"},
  "mensual":{"desde":"2026-12","avisos":[7,1],"oficial_hasta":"2026-12"},
  "anual":{"anio":2026,"avisos":[28,7],
    "general":{"0":"2027-03-29","1":"2027-03-30","2":"2027-03-31","3":"2027-04-01","4":"2027-04-02","5":"2027-04-02","6":"2027-04-05","7":"2027-04-05","8":"2027-04-06","9":"2027-04-06"},
    "ampliado":{"0":"2027-05-26","1":"2027-05-27","2":"2027-05-28","3":"2027-05-31","4":"2027-06-01","5":"2027-06-02","6":"2027-06-03","7":"2027-06-04","8":"2027-06-08","9":"2027-06-09"}},
  "videos":{"primero":"efc18573-f453-4e6d-ab5c-bc00bab6eb4d","segundo":"c46617a9-96f9-4f07-b442-ab2a31a0b920","cuida":"2e0068e3-4c39-4165-830f-3f265ac127bf"}}',
  'Mensajes de facturas y declaraciones del motor de equipo. Reglas de Nelson del 27/12/2026 al 1/1/2027.')
on conflict (id) do nothing;

-- Vencimientos mensuales de 2027, calculados con la regla de SUNAT (R.S. 281-2022: del 11.° al 16.° día hábil del mes siguiente, según el último
-- dígito del RUC). El mismo cálculo da los 72 vencimientos de 2026 que ya estaban cargados. Cuando SUNAT publique su tabla, se comparan y
-- se sube «oficial_hasta» en la regla.
insert into fact_vencimientos (anio, mes, grupo, vence) select 2027, m, g, d::date from (values
  (1, array['2027-02-15','2027-02-16','2027-02-17','2027-02-18','2027-02-19','2027-02-22']), (2, array['2027-03-15','2027-03-16','2027-03-17','2027-03-18','2027-03-19','2027-03-22']),
  (3, array['2027-04-15','2027-04-16','2027-04-19','2027-04-20','2027-04-21','2027-04-22']), (4, array['2027-05-17','2027-05-18','2027-05-19','2027-05-20','2027-05-21','2027-05-24']),
  (5, array['2027-06-16','2027-06-17','2027-06-18','2027-06-21','2027-06-22','2027-06-23']), (6, array['2027-07-15','2027-07-16','2027-07-19','2027-07-20','2027-07-21','2027-07-22']),
  (7, array['2027-08-17','2027-08-18','2027-08-19','2027-08-20','2027-08-23','2027-08-24']), (8, array['2027-09-15','2027-09-16','2027-09-17','2027-09-20','2027-09-21','2027-09-22']),
  (9, array['2027-10-18','2027-10-19','2027-10-20','2027-10-21','2027-10-22','2027-10-25']), (10, array['2027-11-16','2027-11-17','2027-11-18','2027-11-19','2027-11-22','2027-11-23']),
  (11, array['2027-12-17','2027-12-20','2027-12-21','2027-12-22','2027-12-23','2027-12-24']), (12, array['2028-01-17','2028-01-18','2028-01-19','2028-01-20','2028-01-21','2028-01-24'])) t(m, ds)
  cross join lateral unnest(ds, array['0','1','2-3','4-5','6-7','8-9']) u(d, g)
on conflict (anio, mes, grupo) do nothing;

-- El RUC de una persona con DNI es 10 + DNI + dígito verificador. Solo para saber qué día le toca declarar si el suyo no está cargado.
create or replace function me__ruc(p_ruc text, p_dni text) returns text language plpgsql immutable set search_path to 'public' as $function$
declare d text := regexp_replace(coalesce(p_dni, ''), '\D', '', 'g'); w int[] := array[5, 4, 3, 2, 7, 6, 5, 4, 3, 2]; b text; t int := 0; v int;
begin
  if coalesce(p_ruc, '') ~ '^\d{11}$' then return p_ruc; end if;
  if d !~ '^\d{8}$' then return null; end if;
  b := '10' || d;
  for i in 1..10 loop t := t + substr(b, i, 1)::int * w[i]; end loop;
  v := 11 - t % 11;
  return b || case v when 10 then 0 when 11 then 1 else v end;
end $function$;

-- Todo lo que necesita el motor: lo pendiente de cada persona y de qué ya se le habló, lo que le facturamos hace poco, y qué declara.
-- La obligación mensual nace del RUC, no de haber facturado. Lo de Nelson y su familia (emisores «propio») va por Facturación.
create or replace function me_facturas() returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare h date := hoy_lima(); cfg jsonb := coalesce((select valor from ci_reglas where id = 'facturacion'), '{}'); m0 date; an int;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede ver las facturas del equipo.'; end if;
  m0 := to_date(coalesce(cfg #>> '{mensual,desde}', '2026-12'), 'YYYY-MM'); an := coalesce((cfg #>> '{anual,anio}')::int, extract(year from h)::int - 1);
  return jsonb_build_object('hoy', h, 'cfg', cfg - 'videos',
    -- el PDF de la semana. Rena Ware lo manda el viernes en la tarde o, si es feriado, el siguiente día útil: «sale», desde cuándo van los mensajes con este; «llega», cuándo se espera el que sigue
    'cuadro', (select jsonb_build_object('n', c.aurora_reporte, 'hasta', c.aurora_hasta, 'en', (select max(s.cargado_en) from fact_fpd_snapshot s where s.reporte = c.aurora_reporte),
        'sale', (select min(d)::date + 1 from generate_series(c.aurora_hasta + 2, c.aurora_hasta + 12, interval '1 day') d where ci__habil(d::date)),
        'llega', (select min(d)::date from generate_series(c.aurora_hasta + 9, c.aurora_hasta + 19, interval '1 day') d where ci__habil(d::date))) from fact_config c where c.id = 'vigente'),
    'venc', coalesce((select jsonb_object_agg(z.k, z.v) from (select to_char(make_date(v.anio, v.mes, 1), 'YYYY-MM') k, jsonb_object_agg(v.grupo, v.vence) v from fact_vencimientos v where make_date(v.anio, v.mes, 1) between m0 and h group by 1) z), '{}'),
    'cliente', (select jsonb_build_object('n', initcap(lower(r.razon_social)), 'ruc', r.ruc, 'correo', r.correo_facturacion) from fact_receptores r where r.activo and r.razon_social ilike 'rena ware%' limit 1),
    'videos', coalesce((select jsonb_object_agg(k.key, jsonb_build_object('nombre', r.titulo, 'ruta', r.ruta, 'tipo', r.tipo, 'content_type', r.content_type)) from jsonb_each_text(coalesce(cfg -> 'videos', '{}')) k join ent_recursos r on r.id = k.value::uuid and not r.borrado), '{}'),
    'familia', coalesce((select jsonb_agg(jsonb_build_array(e.id, f.etiqueta_semana, f.neto) order by e.nombre, f.periodo_ind, f.semana) from fact_facturas f join eq_personas e on e.id = f.persona_id and not e.es_raiz where f.estado = 'borrador' and exists (select 1 from fact_emisores q where q.persona_id = e.id and q.relacion = 'propio')), '[]'),
    -- ya emitidas hace más de una semana y Rena Ware las sigue mostrando pendientes: quizá no les llegó el PDF. En la foto, la semana va corrida (1/2027 es la 53)
    'siguen', coalesce((select jsonb_agg(jsonb_build_array(f.persona_id, f.id, f.etiqueta_semana, f.neto, f.fecha_emision, f.serie || '-' || f.numero) order by f.fecha_emision, f.periodo_ind, f.semana) from fact_facturas f join eq_personas e on e.id = f.persona_id and not e.es_raiz join fact_config c on c.id = 'vigente'
      where f.origen = 'fpd' and f.estado in ('emitida', 'enviada') and not f.fecha_estimada and f.cobrada_en is null and f.fecha_emision <= c.aurora_hasta - 7 and exists (select 1 from fact_fpd_snapshot s where s.reporte = c.aurora_reporte and s.cod = f.codigo_asesor and s.sem = f.periodo_ind * 2 + f.semana)), '[]'),
    'p', coalesce((with
      pend as (select f.persona_id id, jsonb_agg(jsonb_build_array(f.id, f.etiqueta_semana, f.neto, f.total, coalesce(f.detraccion, 0), f.descripcion, v.n, v.en, v.q) order by f.periodo_ind, f.semana) l from fact_facturas f
                 left join lateral (select count(*) n, max(e.en) en, (array_agg(e.datos -> 'f' ->> f.id::text order by e.en desc))[1] q from me_envios e where e.tipo = 'factura' and e.estado = 'enviado' and e.anulado_en is null and e.datos -> 'f' ? f.id::text) v on true
                where f.estado = 'borrador' and f.persona_id is not null group by 1),
      emi as (select f.persona_id id, count(*) n, min(f.fecha_emision) pri, max(f.fecha_emision) ult, sum(f.neto) filter (where extract(year from f.fecha_emision) = an) anual from fact_facturas f where f.estado in ('emitida', 'enviada', 'cobrada') and f.persona_id is not null group by 1),
      meses as (select z.id, jsonb_object_agg(z.k, z.s) m from (select f.persona_id id, to_char(f.fecha_emision, 'YYYY-MM') k, sum(f.neto) s from fact_facturas f where f.estado in ('emitida', 'enviada', 'cobrada') and f.fecha_emision >= m0 group by 1, 2) z group by 1),
      decl as (select d.persona_id id, jsonb_object_agg(to_char(make_date(d.anio, d.mes, 1), 'YYYY-MM'), coalesce(d.presentada_en::text, 'si')) filter (where d.tipo = 'mensual' and make_date(d.anio, d.mes, 1) >= m0) m, max(coalesce(d.presentada_en::text, 'si')) filter (where d.tipo = 'anual' and d.anio = an) a
                 from fact_declaraciones d where (d.presentada_en is not null or d.sin_constancia or d.aviso_recibido_en is not null) and (d.tipo = 'anual' or d.mes is not null) group by 1)
      select jsonb_object_agg(e.id, jsonb_strip_nulls(jsonb_build_object(
          's', jsonb_strip_nulls(to_jsonb(s) - 'persona_id' - 'actualizado_en' - 'por'), 'f', pend.l, 'n', emi.n, 'ult', emi.ult, 'm', meses.m, 'dm', decl.m, 'da', decl.a, 'an', emi.anual, 'k', e.contabilidad,
          'r', case when e.ruc is not null then case when s.emite = 'nosotros' then to_jsonb(e.ruc) else 'true'::jsonb end end, 'd', right(me__ruc(e.ruc, e.dni), 1), 'ap', case when e.ruc is null then true end, 'ing', e.ingreso_fecha, 'cd', case when nullif(btrim(e.cuenta_detraccion), '') is not null then true end,
          'i', case when s.ruc_en is not null then to_char(greatest(s.ruc_en, m0), 'YYYY-MM') when s.primera then null when e.ruc is not null or emi.n > 0 then to_char(greatest(coalesce(least(e.factura_desde, emi.pri), m0), m0), 'YYYY-MM') end,
          'pri', to_char(emi.pri, 'YYYY-MM'),
          'x', case when s.emite = 'nosotros' then (select jsonb_agg(jsonb_build_array(f.id, f.fecha_emision, f.neto, f.etiqueta_semana, f.total, f.serie || '-' || f.numero, exists (select 1 from me_envios v where v.tipo = 'factura' and v.estado = 'enviado' and v.anulado_en is null and v.datos -> 'x' ? f.id::text)) order by f.fecha_emision, f.periodo_ind, f.semana) from fact_facturas f where f.persona_id = e.id and f.estado in ('emitida', 'enviada', 'cobrada') and not f.fecha_estimada and f.fecha_emision between h - 6 and h) end)))
        from eq_personas e left join me_facturacion s on s.persona_id = e.id left join pend on pend.id = e.id left join emi on emi.id = e.id left join meses on meses.id = e.id left join decl on decl.id = e.id
       where not e.es_raiz and not exists (select 1 from fact_emisores q where q.persona_id = e.id and q.relacion = 'propio') and (pend.id is not null or emi.id is not null or e.ruc is not null or s.persona_id is not null)), '{}'));
end $function$;

-- Quién hace su factura, a quién se le avisa, si ya tiene su RUC, si se le escribe
create or replace function me_facturacion_guardar(p_persona uuid, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r me_facturacion;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede cambiar esto.'; end if;
  if not exists (select 1 from eq_personas where id = p_persona and not es_raiz) then raise exception 'No encuentro a esa persona.'; end if;
  insert into me_facturacion (persona_id, por) values (p_persona, auth.uid()) on conflict (persona_id) do nothing;
  update me_facturacion m set
    emite = case when p ? 'emite' then nullif(p ->> 'emite', '') else m.emite end, apoyo = case when p ? 'apoyo' then (p ->> 'apoyo')::boolean else m.apoyo end,
    avisar_a = case when p ? 'avisar_a' then nullif(p ->> 'avisar_a', '')::uuid else m.avisar_a end, sabe_ruc = case when p ? 'sabe_ruc' then (p ->> 'sabe_ruc')::boolean else m.sabe_ruc end,
    ruc_en = case when p ? 'ruc_en' then nullif(p ->> 'ruc_en', '')::date else m.ruc_en end, primera = case when nullif(p ->> 'ruc_en', '') is not null then false when p ? 'primera' then (p ->> 'primera')::boolean else m.primera end,
    dijo_en = case when p ? 'dijo' then case when (p ->> 'dijo')::boolean then now() end else m.dijo_en end, escribir = case when p ? 'escribir' then (p ->> 'escribir')::boolean else m.escribir end,
    antes = case when p ? 'antes' then (p ->> 'antes')::boolean else m.antes end, baja = case when p ? 'baja' then nullif(p ->> 'baja', '')::date else m.baja end, nota = case when p ? 'nota' then left(nullif(btrim(p ->> 'nota'), ''), 300) else m.nota end, actualizado_en = now(), por = auth.uid()
   where m.persona_id = p_persona returning * into r;
  return jsonb_strip_nulls(to_jsonb(r) - 'persona_id' - 'actualizado_en' - 'por');
end $function$;

-- «Ya está emitida»: la misma marca que pone Facturación, con su fecha real y, si se tiene, su número
create or replace function me_factura_emitida(p_ids uuid[], p_fecha date, p_numero text default null) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare m text[]; n int;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede marcar una factura.'; end if;
  if p_fecha is null or p_fecha > hoy_lima() or p_fecha < hoy_lima() - 200 then raise exception 'Revisa la fecha de la factura.'; end if;
  if nullif(btrim(p_numero), '') is not null then
    m := regexp_match(regexp_replace(upper(regexp_replace(p_numero, '\s', '', 'g')), '^(\d{1,8})$', 'E001-\1'), '^([A-Z][A-Z0-9]{3})-?0*(\d{1,8})$');      -- «12» es E001-12
    if m is null then raise exception 'Escribe el número como sale en la factura, por ejemplo E001-12.'; end if;
    if cardinality(p_ids) > 1 then raise exception 'Cada factura tiene su número: márcalas una por una.'; end if;
  end if;
  update fact_facturas f set estado = 'emitida', fecha_emision = p_fecha, fecha_estimada = false, serie = m[1], numero = m[2], actualizado_en = now()
   where f.id = any(p_ids) and f.estado = 'borrador' and not exists (select 1 from fact_emisores q where q.persona_id = f.persona_id and q.relacion = 'propio');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Esa factura ya no está pendiente.'; end if;
  update me_facturacion m set primera = false, ruc_en = coalesce(m.ruc_en, p_fecha), actualizado_en = now() where m.primera and m.persona_id in (select f.persona_id from fact_facturas f where f.id = any(p_ids));      -- si emitió, ya tiene su RUC
  return jsonb_build_object('ok', true, 'n', n);
end $function$;
-- Se marcó por error: vuelve a estar pendiente (solo lo marcado a mano en los últimos 7 días)
create or replace function me_factura_deshacer(p_ids uuid[]) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare n int;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede marcar una factura.'; end if;
  update fact_facturas f set estado = 'borrador', fecha_estimada = true, serie = null, numero = null, actualizado_en = now()
   where f.id = any(p_ids) and f.estado = 'emitida' and f.origen = 'fpd' and not f.fecha_estimada and f.actualizado_en > now() - interval '7 days';
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Esa factura se cambia desde Facturación.'; end if;
  return jsonb_build_object('ok', true, 'n', n);
end $function$;

-- «Ya le pagaron»: para dejar de preguntar por una factura que Rena Ware seguía mostrando pendiente
create or replace function me_factura_pagada(p_ids uuid[]) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare n int;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede marcar una factura.'; end if;
  update fact_facturas f set cobrada_en = now(), actualizado_en = now() where f.id = any(p_ids) and f.estado in ('emitida', 'enviada') and f.cobrada_en is null;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'n', n);
end $function$;

-- «Ya declaró». Si se sabe el día, va el día; si no, queda como avisado y sin constancia: nunca se inventa la fecha.
create or replace function me_declaro(p_persona uuid, p_tipo text, p_anio int, p_mes int default null, p_fecha date default null, p_si boolean default true) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare d fact_declaraciones; r text;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede marcar una declaración.'; end if;
  if p_tipo not in ('mensual', 'anual') or (p_tipo = 'mensual') is distinct from (p_mes is not null) then raise exception 'Falta qué declaración es.'; end if;
  if p_fecha > hoy_lima() then raise exception 'Revisa la fecha de la declaración.'; end if;
  select * into d from fact_declaraciones where persona_id = p_persona and tipo = p_tipo and anio = p_anio and mes is not distinct from p_mes order by creado_en limit 1;
  if p_si then
    if d.id is null then
      insert into fact_declaraciones (persona_id, tipo, anio, mes, vence, aviso_recibido_en, presentada_en, sin_constancia)
      select p_persona, p_tipo, p_anio, p_mes, (select v.vence from fact_vencimientos v where p_tipo = 'mensual' and v.anio = p_anio and v.mes = p_mes and right(me__ruc(e.ruc, e.dni), 1) = any(string_to_array(v.grupo, '-'))), hoy_lima(), p_fecha, p_fecha is null
        from eq_personas e where e.id = p_persona;
    else
      update fact_declaraciones set aviso_recibido_en = coalesce(aviso_recibido_en, hoy_lima()), presentada_en = coalesce(p_fecha, presentada_en), sin_constancia = coalesce(p_fecha, presentada_en) is null where id = d.id;
    end if;
    r := coalesce(p_fecha::text, d.presentada_en::text, 'si');
  elsif d.id is not null then
    if d.constancia_url is not null or d.numero_orden is not null or d.igv_pagado_en is not null or d.renta_pagado_en is not null then raise exception 'Esa declaración ya tiene su constancia o su pago: se cambia desde Facturación.'; end if;
    update fact_declaraciones set aviso_recibido_en = null, presentada_en = null, sin_constancia = false where id = d.id;
  end if;
  return jsonb_build_object('ok', true, 'd', r);
end $function$;

-- Lo mismo que me_enviar, y además de qué facturas habló
create or replace function me_enviar_datos(p_persona uuid, p_clave text, p_tipo text, p_tema text, p_texto text, p_estado text, p_datos jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r jsonb := me_enviar(p_persona, p_clave, p_tipo, p_tema, p_texto, null, p_estado);
begin
  if not coalesce((r ->> 'ya')::boolean, false) then update me_envios set datos = p_datos where id = (r ->> 'id')::bigint; end if;
  return r;
end $function$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure::text firma, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('me__ruc', 'me_facturas', 'me_facturacion_guardar', 'me_factura_emitida', 'me_factura_deshacer', 'me_factura_pagada', 'me_declaro', 'me_enviar_datos') loop
    execute 'revoke all on function ' || f.firma || ' from public, anon, authenticated';
    if f.proname not like 'me\_\_%' then execute 'grant execute on function ' || f.firma || ' to authenticated'; end if;
  end loop;
end $$;

-- «Hoy», en el inicio de la plataforma: las facturas que nos toca emitir a nosotros entran al aviso del motor. Y dos arreglos de los avisos de Facturación:
-- el cuadro semanal se busca también en fact_fpd_snapshot, que es donde se carga desde octubre; y una declaración que la persona dijo que ya presentó deja de contar.
create or replace function me__pendientes() returns jsonb language sql stable security definer set search_path to 'public' as $function$
  with h as (select hoy_lima() d, coalesce((select (valor ->> 'desde')::date from ci_reglas where id = 'motor'), hoy_lima()) desde)
  select jsonb_build_object(
    'nuevos', (select count(*) from jsonb_each(me__nuevos()) n(k, j) where not exists (select 1 from me_personas m where m.persona_id = n.k::uuid) and (n.j ->> 'sec') is distinct from 'false' and (n.j ->> 'ini')::date >= (select d from h) - 45),
    'asistencias', (select count(*) from hor_eventos e, h where e.activo and e.modo <> 'zoom' and e.fecha >= h.desde and (e.fecha < h.d or e.fecha = h.d and e.hora < ((now() at time zone 'America/Lima')::time - interval '2 hours')) and not exists (select 1 from me_eventos t where t.evento_id = e.id)
                      and not exists (select 1 from n0_asistencias a where a.clase_id = e.n0_clase_id and a.presente)),
    'preguntas', (select count(*) from me_bandeja where resuelto_en is null),
    'revisar', (select count(*) from me_personas m, h where m.estado = 'pausa' and m.revisar_el <= h.d),
    'facturar', (select count(*) from fact_facturas f join me_facturacion s on s.persona_id = f.persona_id and s.emite = 'nosotros' where f.estado = 'borrador'))
$function$;
do $do$
declare f text := pg_get_functiondef('hoy_items_v2'::regproc); g text; x record;
begin
  if position('facturas por emitir' in f) > 0 then return; end if;
  for x in select * from (values
    ($a$if v_a + v_n + v_c + v_d > 0 then$a$, $b$if v_a + v_n + v_c + v_d + (q->>'facturar')::int > 0 then$b$),
    ($a$'id','motor-equipo','modulo','Motor de equipo','nivel', case when v_a + v_c > 0 then$a$, $b$'id','motor-equipo','modulo','Motor de equipo','nivel', case when v_a + v_c + (q->>'facturar')::int > 0 then$b$),
    ($a$'titulo', 'En tu equipo: ' || lista_es(array_remove(array[$a$, $b$'titulo', 'En tu equipo: ' || lista_es(array_remove(array[
              case when (q->>'facturar')::int > 0 then (q->>'facturar') || case when (q->>'facturar')::int = 1 then ' factura por emitir' else ' facturas por emitir' end end,$b$),
    ($a$select max(cargado_en)::date into v_f from fact_carga_fpd;$a$, $b$select greatest((select max(c.cargado_en)::date from fact_carga_fpd c), (select max(s.cargado_en)::date from fact_fpd_snapshot s)) into v_f;$b$),
    ($a$and d.mes = v.mes and d.presentada_en is not null)$a$, $b$and d.mes = v.mes and (d.presentada_en is not null or d.sin_constancia or d.aviso_recibido_en is not null))$b$)) v(a, b) loop
    g := replace(f, x.a, x.b);
    if g = f or length(g) - length(f) <> length(x.b) - length(x.a) then raise exception 'no encuentro una sola vez: %', x.a; end if;
    f := g;
  end loop;
  execute f;
end $do$;

-- Cómo empezó: se cargó una sola vez en la base, el 01/01/2027. A quiénes se les factura, a quiénes no se les ofrece, a quién se le avisa por otra persona,
-- y los mensajes de comisiones que Nelson ya había enviado el 28, el 30 y el 31/12/2026, para que el siguiente sea un recordatorio.

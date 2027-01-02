-- Motor de equipo · 03 · El PDF de comisiones por facturar se carga solo cada semana (pedido de Nelson, 01/01/2027).
-- Una tarea programada lo busca en el correo los viernes, sábados y lunes en la noche, lo lee con herramientas/leer_fpd.py y corre la consulta que deja
-- ese programa: select fact__cargar_fpd(<filas>, <huella>). Las reglas son las de siempre (README de Facturación, «Cargar el reporte FPD de cada semana»);
-- aquí están en una sola función para que no dependan de quién las siga. Las dos funciones son internas: nadie las puede llamar desde el navegador.

-- La semana como la escribe Rena Ware. La numeración de la base es corrida: la 1 de 2027 es la 53.
create or replace function fact__semana(n int) returns text language sql immutable set search_path to 'public' as $function$
  select lpad(((n - 1) % 52 + 1)::text, 2, '0') || '/' || (2026 + (n - 1) / 52)
$function$;

-- ¿Ya le toca llegar al que sigue? Lo mandan el viernes en la tarde o, si es feriado, el siguiente día útil (alguna vez, la víspera).
create or replace function fact__fpd_toca() returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('toca', hoy_lima() >= c.aurora_hasta + 9, 'hoy', hoy_lima(), 'semana', fact__semana(c.aurora_reporte + 1), 'asunto', 'FPD SEMANA ' || fact__semana(c.aurora_reporte + 1), 'ultimo_cargado', fact__semana(c.aurora_reporte),
    'le_toca_llegar', (select min(d)::date from generate_series(c.aurora_hasta + 9, c.aurora_hasta + 19, interval '1 day') d where ci__habil(d::date)))
  from fact_config c where c.id = 'vigente'
$function$;

-- Carga un PDF: compara con el anterior, da por facturadas las que ya no están, agrega las nuevas como pendientes y dice qué cambió.
-- p_filas: «FPD|semana|año» y después una línea por comisión: código|semana|año|neto|igv|total|ruc|nombre. p_md5: la huella de ese texto.
-- No guarda nada y devuelve «alto» si cambió un monto o si desaparecen demasiadas: al empezar el año Rena Ware puede retirar las del anterior, y esas no se facturaron.
create or replace function fact__cargar_fpd(p_filas text, p_md5 text, p_ensayo boolean default false) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  c fact_config; cab text[]; f jsonb; rep int; ant int; n int; n_ant int; f_ant date; jue date; rw uuid; h date := hoy_lima(); mal text; cam text; fue int; vie int; facturaron jsonb; nuevas jsonb; txt text;
begin
  p_filas := btrim(replace(coalesce(p_filas, ''), E'\r', ''), E' \n');
  if md5(p_filas) is distinct from lower(btrim(p_md5)) then raise exception 'La lista no llegó completa o algo cambió al copiarla. Copia cargar.sql otra vez, tal cual.'; end if;
  cab := string_to_array(split_part(p_filas, E'\n', 1), '|');
  if cab[1] is distinct from 'FPD' or coalesce(cab[2], '') !~ '^\d{1,2}$' or coalesce(cab[3], '') !~ '^20\d\d$' then raise exception 'La primera línea tiene que decir de qué semana es.'; end if;
  rep := cab[2]::int + 52 * (cab[3]::int - 2026);
  select * into c from fact_config where id = 'vigente';
  if rep <= c.aurora_reporte then return jsonb_build_object('ya', true, 'semana', fact__semana(rep), 'dice', 'Ese PDF ya estaba cargado. El último es el de la semana ' || fact__semana(c.aurora_reporte) || '.'); end if;

  select jsonb_agg(jsonb_build_object('cod', x[1], 'n', x[2]::int + 52 * (x[3]::int - 26), 'et', x[2] || '/' || x[3], 'neto', x[4]::numeric, 'igv', x[5]::numeric, 'total', x[6]::numeric, 'ruc', nullif(x[7], ''), 'nom', nullif(x[8], '')))
    into f from (select string_to_array(t.l, '|') x from regexp_split_to_table(p_filas, E'\n') with ordinality t(l, i) where t.i > 1 and btrim(t.l) <> '') q;
  n := jsonb_array_length(coalesce(f, '[]'));
  select string_agg(b.cod || ' semana ' || b.et, ', ') into mal from jsonb_to_recordset(f) b(cod text, n int, et text, neto numeric, igv numeric, total numeric) where b.neto <= 0 or abs(round(b.neto + b.igv, 2) - b.total) > 0.011 or b.n > rep or b.n < 1;
  if n = 0 or mal is not null then raise exception 'Hay filas que no cuadran: %', coalesce(mal, 'no llegó ninguna'); end if;

  select max(reporte) into ant from fact_fpd_snapshot where reporte < rep;
  select count(*), (min(cargado_en) at time zone 'America/Lima')::date into n_ant, f_ant from fact_fpd_snapshot where reporte = ant;
  select count(*), count(*) filter (where a.sem < rep - 12) into fue, vie from fact_fpd_snapshot a where a.reporte = ant and not exists (select 1 from jsonb_to_recordset(f) b(cod text, n int) where b.cod = a.cod and b.n = a.sem);
  select string_agg(coalesce(e.nombre, a.cod) || ', semana ' || fact__semana(a.sem) || ': de ' || a.neto || ' a ' || b.neto, '; ') into cam
    from fact_fpd_snapshot a join jsonb_to_recordset(f) b(cod text, n int, neto numeric) on b.cod = a.cod and b.n = a.sem left join eq_personas e on e.codigo_asesor = a.cod where a.reporte = ant and abs(a.neto - b.neto) > 0.011;
  mal := case when cam is not null then 'cambió el monto de ' || cam
              when fue > 20 or vie > 8 then 'desaparecieron ' || fue || ' de una vez, ' || vie || ' de ellas de hace más de tres meses. Puede que Rena Ware las haya retirado y no que se hayan facturado'
              when n < n_ant * 0.6 then 'trae ' || n || ' comisiones y el anterior tenía ' || n_ant end;
  if mal is not null then
    return jsonb_build_object('alto', mal, 'semana', fact__semana(rep), 'guardado', false, 'desaparecieron', (select jsonb_agg(jsonb_build_object('nombre', coalesce(e.nombre, a.nombre, a.cod), 'semana', fact__semana(a.sem), 'neto', a.neto) order by a.sem, e.nombre)
      from fact_fpd_snapshot a left join eq_personas e on e.codigo_asesor = a.cod where a.reporte = ant and not exists (select 1 from jsonb_to_recordset(f) b(cod text, n int) where b.cod = a.cod and b.n = a.sem)));
  end if;

  -- Las que estaban en el anterior y ya no: se facturaron. Fecha estimada, el jueves que abre la semana del PDF en que dejan de salir.
  jue := date '2025-12-25' + (rep - 1) * 7;
  txt := 'Dada por facturada: ya no aparece en el FPD ' || fact__semana(rep) || ' (seguía en el ' || fact__semana(ant) || ', del ' || to_char(f_ant, 'DD/MM') || '). Fecha estimada: se facturó entre el ' || to_char(f_ant, 'DD/MM') || ' y el ' || to_char(h, 'DD/MM') || '; va el jueves de la semana del reporte (' || to_char(jue, 'DD/MM') || ').';
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nombre', coalesce(e.nombre, x.asesor), 'semana', x.etiqueta_semana, 'neto', x.neto) order by x.periodo_ind, x.semana, e.nombre), '[]') into facturaron
    from fact_facturas x left join eq_personas e on e.id = x.persona_id
   where x.origen = 'fpd' and x.estado = 'borrador' and exists (select 1 from fact_fpd_snapshot a where a.reporte = ant and a.cod = x.codigo_asesor and a.sem = x.periodo_ind * 2 + x.semana)
     and not exists (select 1 from jsonb_to_recordset(f) b(cod text, n int) where b.cod = x.codigo_asesor and b.n = x.periodo_ind * 2 + x.semana);
  -- Las nuevas: las que no están en Facturación en ningún estado
  select coalesce(jsonb_agg(jsonb_build_object('nombre', e.nombre, 'semana', b.et, 'neto', b.neto, 'cod', b.cod, 'n', b.n, 'persona', e.id, 'nosotros', case when s.emite = 'nosotros' then true end) order by b.n, e.nombre), '[]') into nuevas
    from jsonb_to_recordset(f) b(cod text, n int, et text, neto numeric) join eq_personas e on e.codigo_asesor = b.cod left join me_facturacion s on s.persona_id = e.id
   where b.n >= coalesce(e.fpd_desde_semana, 0) and not exists (select 1 from fact_facturas z where z.persona_id = e.id and z.origen = 'fpd' and z.periodo_ind * 2 + z.semana = b.n);

  if not p_ensayo then
    select id into rw from fact_receptores where activo and razon_social ilike 'rena ware%' order by razon_social limit 1;
    insert into fact_fpd_snapshot (reporte, cod, sem, neto, ruc, nombre) select rep, b.cod, b.n, b.neto, b.ruc, b.nom from jsonb_to_recordset(f) b(cod text, n int, neto numeric, ruc text, nom text);
    update fact_facturas x set estado = 'emitida', fecha_estimada = true, fecha_emision = jue, actualizado_en = now(), notas = concat_ws(' | ', nullif(btrim(x.notas), ''), txt) where x.id in (select (j ->> 'id')::uuid from jsonb_array_elements(facturaron) j);
    insert into fact_facturas (persona_id, asesor, codigo_asesor, ruc, periodo_ind, semana, etiqueta_semana, fecha_emision, fecha_estimada, descripcion, neto, detraccion, a_banco, renta, estado, origen, emisor_id, receptor_id)
    select e.id, e.nombre, b.cod, q.ruc, (b.n - 1) / 2, (b.n - 1) % 2 + 1, b.semana, date '2025-12-26' + b.n * 7, true, 'Pago de comisiones semana ' || fact__semana(b.n) || ' ' || coalesce(e.codigo_division, c.division_default) || ' - ' || b.cod,
           b.neto, d.x, round(b.neto * 1.18, 2) - d.x, round(b.neto * c.renta, 2), 'borrador', 'fpd', q.id, rw
      from jsonb_to_recordset(nuevas) b(persona uuid, cod text, n int, semana text, neto numeric) join eq_personas e on e.id = b.persona
      left join lateral (select i.id, i.ruc from fact_emisores i where i.persona_id = e.id and i.activo order by i.creado_en limit 1) q on true
      cross join lateral (select case when round(b.neto * 1.18, 2) > c.detraccion_umbral then round(round(b.neto * 1.18, 2) * c.detraccion, 2) else 0 end x) d;
    update fact_config set aurora_reporte = rep, aurora_hasta = date '2025-12-24' + rep * 7, actualizado_en = now() where id = 'vigente';
  end if;

  return jsonb_strip_nulls(jsonb_build_object('semana', fact__semana(rep), 'guardado', not p_ensayo, 'comisiones', n, 'anterior', fact__semana(ant), 'saltadas', nullif(rep - c.aurora_reporte - 1, 0),
    'facturaron', (select jsonb_agg(j - 'id') from jsonb_array_elements(facturaron) j), 'nuevas', (select jsonb_agg(j - 'cod' - 'n' - 'persona') from jsonb_array_elements(nuevas) j),
    'facturar_nosotros', (select jsonb_agg(jsonb_build_object('nombre', z.nombre, 'semanas', z.s, 'neto', z.t) order by z.nombre) from (select e.nombre, string_agg(x.etiqueta_semana, ', ' order by x.periodo_ind, x.semana) s, sum(x.neto) t from fact_facturas x join eq_personas e on e.id = x.persona_id join me_facturacion s on s.persona_id = e.id and s.emite = 'nosotros' where x.estado = 'borrador' group by 1) z),
    'dijeron_que_ya_y_siguen', (select jsonb_agg(e.nombre order by e.nombre) from me_facturacion s join eq_personas e on e.id = s.persona_id where s.dijo_en is not null and exists (select 1 from fact_facturas x where x.persona_id = e.id and x.estado = 'borrador')),
    'ruc_que_falta_en_la_ficha', (select jsonb_agg(distinct e.nombre) from jsonb_to_recordset(f) b(cod text, ruc text) join eq_personas e on e.codigo_asesor = b.cod where b.ruc is not null and e.ruc is null),
    'sin_ficha', (select jsonb_agg(distinct coalesce(b.nom, '') || ' (' || b.cod || ')') from jsonb_to_recordset(f) b(cod text, nom text) where not exists (select 1 from eq_personas e where e.codigo_asesor = b.cod)),
    'cruza_de_mes', case when facturaron <> '[]' and date_trunc('month', f_ant) <> date_trunc('month', h) then 'Se facturaron entre el ' || to_char(f_ant, 'DD/MM') || ' y el ' || to_char(h, 'DD/MM') || '. Van con fecha ' || to_char(jue, 'DD/MM/YYYY') || ': falta la fecha real para saber en qué mes se declaran.' end,
    'pendientes', (select jsonb_build_object('comisiones', count(*), 'personas', count(distinct x.persona_id), 'neto', sum(x.neto)) from fact_facturas x where x.origen = 'fpd' and x.estado = 'borrador'),
    'no_cuadra', case when not p_ensayo then (select jsonb_agg(w.t) from (
        select 'En el PDF y no en Facturación: ' || b.cod || ' semana ' || b.et t from jsonb_to_recordset(f) b(cod text, n int, et text) join eq_personas e on e.codigo_asesor = b.cod where b.n >= coalesce(e.fpd_desde_semana, 0) and not exists (select 1 from fact_facturas x where x.persona_id = e.id and x.origen = 'fpd' and x.periodo_ind * 2 + x.semana = b.n)
        union all select 'Pendiente aquí y no en el PDF: ' || x.asesor || ' semana ' || x.etiqueta_semana from fact_facturas x where x.origen = 'fpd' and x.estado = 'borrador' and not exists (select 1 from jsonb_to_recordset(f) b(cod text, n int) where b.cod = x.codigo_asesor and b.n = x.periodo_ind * 2 + x.semana)
        union all select 'Monto distinto: ' || x.asesor || ' semana ' || x.etiqueta_semana from fact_facturas x join jsonb_to_recordset(f) b(cod text, n int, neto numeric) on b.cod = x.codigo_asesor and b.n = x.periodo_ind * 2 + x.semana where x.origen = 'fpd' and x.estado = 'borrador' and abs(x.neto - b.neto) > 0.011) w) end));
end $function$;

revoke all on function fact__semana(int) from public, anon, authenticated;
revoke all on function fact__fpd_toca() from public, anon, authenticated;
revoke all on function fact__cargar_fpd(text, text, boolean) from public, anon, authenticated;

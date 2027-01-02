-- Motor de equipo: lo que va al grupo de WhatsApp del equipo (Nelson, 1/1/2027). Sale en la Bandeja cuando toca y él lo envía.
--   · Cada actividad del horario: la tarde anterior; si es un Zoom de la tarde o de la noche, esa misma mañana; si es lunes, desde el domingo.
--     Así quedan: domingo → Zoom del lunes; lunes → reunión del martes; martes en la mañana → Zoom de la noche; martes en la tarde → taller y campo del miércoles;
--     miércoles en la tarde → Zoom o lanzamiento del jueves; jueves en la mañana → Zoom de la noche; jueves en la tarde → charla y módulos del viernes.
--   · El último día del puntaje adicional: el miércoles de la primera semana de cada período.
--   · El ranking y los ganadores: desde que se hace el reporte de cierre y por cinco días.
-- La regla vive aquí para que la página y «Hoy» digan lo mismo. Solo agrega: una tabla, cuatro funciones y una cuenta más en «Hoy».

create table if not exists me_grupo (
  id bigint generated always as identity primary key,
  clave text not null,                                     -- «ev:<actividad>», «extra:2027-01-13», «ranking:26», «ganadores:26»
  evento_id uuid references hor_eventos(id),
  estado text not null check (estado in ('enviado', 'no_va')),
  texto text, borrador text,                               -- lo que se mandó y cómo estaba antes de que Nelson lo cambiara
  en timestamptz not null default now(), por uuid, anulado_en timestamptz
);
create unique index if not exists me_grupo_uno on me_grupo (clave) where anulado_en is null;
alter table me_grupo enable row level security;
revoke all on me_grupo from anon, authenticated;

-- Qué toca y entre qué horas de Lima. p_ahora solo cambia en las pruebas
create or replace function me__grupo(p_ahora timestamp default null, p_dias int default 7)
returns table(clave text, tipo text, evento_id uuid, desde timestamp, hasta timestamp, dato jsonb)
language sql stable security definer set search_path to 'public' as $fn$
  with a as (select x.n, x.n::date d, coalesce((select (r.valor ->> 'desde')::date from ci_reglas r where r.id = 'motor'), x.n::date) ini from (select coalesce(p_ahora, now() at time zone 'America/Lima') n) x),
  ev as (
    select e.id, e.fecha + e.hora as cuando,
      case when e.modo = 'zoom' and e.hora >= time '13:00' then e.fecha + time '06:00'
           when extract(isodow from e.fecha) = 1 then (e.fecha - 1) + time '06:00'
           else (e.fecha - 1) + time '13:00' end as desde
    from hor_eventos e, a where e.activo and e.fecha between a.d and a.d + p_dias + 1),
  ex as (
    select (x ->> 'pct')::numeric pct, case when x ? 'semana' then periodo_inicio(i) + 7 * (x ->> 'semana')::int - 1 else (x ->> 'hasta')::date end f
    from a, ci_reglas r, jsonb_array_elements(r.valor) x, generate_series(periodo_indice(a.d), periodo_indice(a.d) + 1) i where r.id = 'puntos_extra'),
  ci as (select r.ind, max(r.id) id, min(r.creado_en at time zone 'America/Lima') en from ci_reportes r where r.tipo = 'cierre' group by r.ind order by r.ind desc limit 1)
  select 'ev:' || ev.id, 'evento', ev.id, ev.desde, ev.cuando, null::jsonb from ev, a where ev.cuando > a.n and ev.desde <= a.n + make_interval(days => p_dias) and ev.cuando::date >= a.ini
  union all
  select 'extra:' || ex.f, 'extra', null, ex.f + time '06:00', ex.f + 1 + time '00:00', jsonb_build_object('pct', max(ex.pct)) from ex, a
   where ex.f + 1 + time '00:00' > a.n and ex.f + time '06:00' <= a.n + make_interval(days => p_dias) and ex.f >= a.ini group by ex.f
  union all
  -- el cierre viejo no vuelve: aunque el reporte se haga tarde, se corta a los nueve días de empezar el período que sigue
  select k.k || ':' || ci.ind, k.k, null, ci.en, least(ci.en + interval '5 days', periodo_inicio(ci.ind + 1) + 9 + time '00:00'), jsonb_build_object('ind', ci.ind, 'rep', ci.id)
  from ci, a, unnest(array['ranking', 'ganadores']) k(k) where least(ci.en + interval '5 days', periodo_inicio(ci.ind + 1) + 9 + time '00:00') > a.n
$fn$;
revoke all on function me__grupo(timestamp, int) from public, anon, authenticated;

-- Para la página: los avisos de estos días, lo que ya se marcó y el volante propio de cada actividad, si en Entrenamientos hay uno
create or replace function me_grupo_datos() returns jsonb
language plpgsql security definer set search_path to 'public' as $fn$
declare h date := hoy_lima();
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede ver los avisos del grupo.'; end if;
  return jsonb_build_object('ahora', to_char(now() at time zone 'America/Lima', 'YYYY-MM-DD"T"HH24:MI'),
    'avisos', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('c', g.clave, 't', g.tipo, 'ev', g.evento_id, 'desde', to_char(g.desde, 'YYYY-MM-DD"T"HH24:MI'), 'hasta', to_char(g.hasta, 'YYYY-MM-DD"T"HH24:MI'))) || coalesce(g.dato, '{}') order by g.desde, g.hasta, g.clave desc) from me__grupo() g), '[]'),
    'envios', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'c', v.clave, 'ev', v.evento_id, 'e', v.estado, 'en', v.en) order by v.en) from me_grupo v where v.anulado_en is null and v.en > now() - interval '30 days'), '[]'),
    'flyers', coalesce((select jsonb_object_agg(substr(d.clave, 7), jsonb_build_object('n', d.titulo, 'ruta', v.ruta, 'ct', v.content_type)) from doc_documentos d
      join lateral (select x.ruta, x.content_type from doc_versiones x where x.documento_id = d.id and not x.borrada order by x.version desc limit 1) v on true
      where d.clave ~ '^flyer-\d{4}-\d{2}-\d{2}-\d{4}$' and d.activo and not d.borrado and substr(d.clave, 7, 10) between h::text and (h + 9)::text), '{}'));
end $fn$;

create or replace function me_grupo_anotar(p_clave text, p_estado text, p_texto text default null, p_borrador text default null, p_evento uuid default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $fn$
declare v me_grupo;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede anotar un mensaje del grupo.'; end if;
  if p_estado not in ('enviado', 'no_va') then raise exception 'Estado no válido.'; end if;
  if coalesce(p_clave, '') !~ '^(ev|extra|ranking|ganadores):[0-9a-f-]{1,40}$' then raise exception 'Falta qué mensaje es.'; end if;
  select * into v from me_grupo where clave = p_clave and anulado_en is null;
  if v.estado = 'enviado' then return jsonb_build_object('ok', true, 'id', v.id, 'en', v.en, 'ya', true); end if;
  if v.id is not null then update me_grupo set anulado_en = now() where id = v.id; end if;
  insert into me_grupo (clave, evento_id, estado, texto, borrador, por)
  values (p_clave, p_evento, p_estado, left(nullif(btrim(p_texto), ''), 4000), case when btrim(p_borrador) is distinct from btrim(p_texto) then left(nullif(btrim(p_borrador), ''), 4000) end, auth.uid()) returning * into v;
  return jsonb_build_object('ok', true, 'id', v.id, 'en', v.en);
end $fn$;

create or replace function me_grupo_deshacer(p_id bigint) returns jsonb
language plpgsql security definer set search_path to 'public' as $fn$
declare v me_grupo;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede anotar un mensaje del grupo.'; end if;
  update me_grupo set anulado_en = now() where id = p_id and anulado_en is null returning * into v;
  return jsonb_build_object('ok', v.id is not null);
end $fn$;

do $$ declare f text; begin
  foreach f in array array['me_grupo_datos()', 'me_grupo_anotar(text, text, text, text, uuid)', 'me_grupo_deshacer(bigint)'] loop
    execute 'revoke all on function ' || f || ' from public, anon';
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;

-- «Hoy» de la plataforma: cuántos mensajes al grupo tocan en este momento. Cambia solo esas líneas de las dos funciones
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('me__pendientes()'::regprocedure);
  if d !~ '''grupo''' then
    n := replace(d, 'select jsonb_build_object(
    ''nuevos'',', 'select jsonb_build_object(
    ''grupo'', (select count(*) from me__grupo(null, 0) g where g.desde <= (now() at time zone ''America/Lima'') and not exists (select 1 from me_grupo v where v.clave = g.clave and v.anulado_en is null)),
    ''nuevos'',');
    if n = d then raise exception 'me__pendientes cambió: revisa dónde va la cuenta del grupo.'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('hoy_items_v2(text)'::regprocedure);
  if d !~ 'mensajes para el grupo' then
    n := replace(d, 'if v_a + v_n + v_c + v_d + (q->>''facturar'')::int > 0 then', 'if v_a + v_n + v_c + v_d + (q->>''facturar'')::int + (q->>''grupo'')::int > 0 then');
    n := replace(n, 'case when v_a + v_c + (q->>''facturar'')::int > 0 then ''medio''', 'case when v_a + v_c + (q->>''facturar'')::int + (q->>''grupo'')::int > 0 then ''medio''');
    n := replace(n, '''En tu equipo: '' || lista_es(array_remove(array[', '''En tu equipo: '' || lista_es(array_remove(array[
              case when (q->>''grupo'')::int > 0 then (q->>''grupo'') || case when (q->>''grupo'')::int = 1 then '' mensaje para el grupo'' else '' mensajes para el grupo'' end end,');
    n := replace(n, 'Los mensajes de hoy salen en Enviar y lo que te toca decidir, en la bandeja.', 'Los mensajes de cada persona salen en Enviar; los del grupo y lo que te toca decidir, en la bandeja.');
    if n !~ 'mensajes para el grupo' or n !~ 'los del grupo y lo que te toca' or (length(n) - length(replace(n, '(q->>''grupo'')::int', ''))) / length('(q->>''grupo'')::int') <> 4 then raise exception 'hoy_items_v2 cambió: revisa dónde van los mensajes del grupo.'; end if;
    execute n;
  end if;
end $$;

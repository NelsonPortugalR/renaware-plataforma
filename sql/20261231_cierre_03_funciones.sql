-- Cierre del período (/cierre/)
-- 03 · El cálculo y las funciones de la página, tal como están en la base.
-- Las que empiezan con ci__ son internas: nadie las puede llamar desde el navegador. Las cuatro ci_ (sin doble guion bajo)
-- piden sesión de administrador. Todas solo leen, salvo ci__leer, ci_marcar_pedido, ci_avisar y ci_aviso_anular, que escriben en las tablas ci_,
-- ci__preparar (una llave que vence sola), ci__guardar (deja la lectura en crm_bo_staging), ci__poner_codigos (el código de los nuevos, en su ficha) y ci__cargar, que además pone al día los pedidos (crm_pedidos).

-- Quién perdió el código y no volvió: por la lista oficial de cada cierre o, si fue antes de P26/2026, por ci_personas.perdio_codigo.
create or replace function ci__bajas()
 RETURNS TABLE(persona_id uuid, ind integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select d.persona_id, max(d.ind)
    from ci_desactivar d
    join eq_personas p on p.id = d.persona_id
   where d.ind < periodo_indice(hoy_lima()) and not d.se_mantuvo and exists (select 1 from ci_oficial o where o.ind = d.ind)
     and not exists (select 1 from ci_ingresos i where i.persona_id = d.persona_id and i.ind > d.ind)
     and not coalesce(periodo_indice(p.ingreso_fecha) > d.ind, false)
   group by d.persona_id
  union all                                                -- los que lo perdieron antes de la primera lista oficial
  select c.persona_id, c.perdio_codigo
    from ci_personas c
    join eq_personas p on p.id = c.persona_id
   where c.perdio_codigo is not null
     and not exists (select 1 from ci_desactivar d where d.persona_id = c.persona_id and not d.se_mantuvo and d.ind < periodo_indice(hoy_lima()) and exists (select 1 from ci_oficial o where o.ind = d.ind))
     and not exists (select 1 from ci_ingresos i where i.persona_id = c.persona_id and i.ind > c.perdio_codigo)
     and not coalesce(periodo_indice(p.ingreso_fecha) > c.perdio_codigo, false)
$function$;

-- Quién califica en su cargo y lo que le falta.
create or replace function ci__cargos(p_ind integer, vol ci_t_vol[])
 RETURNS TABLE(persona_id uuid, titulo integer, califica boolean, gracia boolean, ppv integer, gpv integer, antes_ppv integer, antes_gpv integer, f_ppv integer, f_gpv integer, sin_calificar integer, mocion boolean, promedia boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with c as materialized (select (valor ->> 'ppv')::int p, (valor ->> 'gpv')::int g, (valor ->> 'gpv_gracia')::int gr, (valor ->> 'mocion_desde')::int mo from ci_reglas where id = 'cargo_de'),
  a as materialized (select (valor #>> '{A,ppv}')::int ap, (valor #>> '{A,gpv}')::int ag, (valor #>> '{B,ppv}')::int bp, (valor #>> '{B,gpv}')::int bg from ci_reglas where id = 'ascenso_de'),
  v as materialized (select * from unnest(vol)),
  h as materialized (
    select v.*, coalesce(x.ppv, 0) p0, coalesce(x.gpv, 0) g0,
           case when v.rango = 1 then p_ind - 1 - coalesce((select max(z.ind) from v z where z.persona_id = v.persona_id and z.ind < p_ind and (z.califica or z.rango <> 1)),
                  (select min(z.ind) - 1 from v z where z.persona_id = v.persona_id and z.rango = 1)) else 0 end n
      from v left join v x on x.persona_id = v.persona_id and x.ind = p_ind - 1
     where v.ind = p_ind and v.rango > 0)
  select h.persona_id, h.rango, h.califica, h.gracia, h.ppv, h.gpv, h.p0, h.g0,
         case when h.califica then 0
              when h.gracia then greatest(0, c.p - h.ppv)
              when h.rango = 1 and h.n >= c.mo then case when greatest(a.bp - h.ppv - h.p0, a.bg - h.gpv - h.g0) < greatest(a.ap - h.ppv - h.p0, a.ag - h.gpv - h.g0) then greatest(0, a.bp - h.ppv - h.p0) else greatest(0, a.ap - h.ppv - h.p0) end
              when h.p0 > c.p then greatest(0, 2 * c.p - h.p0 - h.ppv) else greatest(0, c.p - h.ppv) end,
         case when h.califica then 0
              when h.gracia then greatest(0, c.gr - h.gpv)
              when h.rango = 1 and h.n >= c.mo then case when greatest(a.bp - h.ppv - h.p0, a.bg - h.gpv - h.g0) < greatest(a.ap - h.ppv - h.p0, a.ag - h.gpv - h.g0) then greatest(0, a.bg - h.gpv - h.g0) else greatest(0, a.ag - h.gpv - h.g0) end
              else greatest(0, least(c.g, 2 * c.g - h.g0) - h.gpv) end,
         h.n, h.rango = 1 and h.n >= c.mo, not h.gracia and h.g0 > c.g
    from h cross join c cross join a
$function$;

-- Una fila de concurso para la página.
create or replace function ci__concurso_json(c ci_t_con)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select jsonb_strip_nulls(jsonb_build_object('ok', (c).cumple, 'ppv', (c).ppv, 'gpv', (c).gpv, 'af', (c).afiliados, 'ey', (c).ganadores, 'gan', nullif((c).ganadoras, 0), 'parte', (c).parte,
    'veces', (c).veces, 'per', (c).periodos, 'dobla', nullif((c).dobla, false), 'det', (c).detalle,
    'f', jsonb_strip_nulls(jsonb_build_object('ppv', nullif((c).f_ppv, 0), 'gpv', nullif((c).f_gpv, 0), 'af', nullif((c).f_afiliados, 0), 'ey', nullif((c).f_ganadores, 0), 'gan', nullif((c).f_ganadoras, 0)))))
$function$;

-- Una meta pendiente llevada a un número, para ordenar.
create or replace function ci__esfuerzo(f jsonb)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select round(greatest(coalesce((f ->> 'ppv')::numeric, 0), coalesce((f ->> 'gpv')::numeric, 0)) / 1000 + coalesce((f ->> 'af')::numeric, 0) * 0.5
               + coalesce((f ->> 'ey')::numeric, 0) * 1.75 + case when coalesce((f ->> 'asc')::boolean, false) then 3.5 else 0 end, 3)
$function$;

-- El texto del back office o del registro, llevado a los 8 estados del tablero.
create or replace function ci__estado(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case
    when t ~* '^\s*ENTREG' then 'entregado'
    when t ~* '^\s*(DESPACH|ENVIAD)' then 'despachado'
    when t ~* '^\s*RECHAZ' then 'rechazado'
    when t ~* '^\s*(CANCEL|ANUL|DEVUEL)' then 'cancelado'
    when t ~* 'CC\s*PEND|PENDIENTE\s*CC|OBSERV' then 'observado'
    when t ~* 'ACH' then 'rebotado'
    when t ~* '^\s*(APROB|ACEPT)' then 'aprobado'
    when t ~* 'ESPERA|PROCES|EVALU' then 'evaluacion'
    else 'evaluacion' end
$function$;

-- El nombre del período como viene en el reporte de Rena Ware.
create or replace function ci__etiqueta(i integer)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  -- «2027-PB01 (24 dic-06 ene)», como viene en el reporte de Rena Ware
  select (2026 + floor(i / 26.0)::int) || '-PB' || lpad((((i % 26) + 26) % 26 + 1)::text, 2, '0') || ' (' || to_char(a, 'DD') || case when to_char(a, 'MM') = to_char(b, 'MM') then '' else ' ' || m[to_char(a, 'MM')::int] end || '-' || to_char(b, 'DD') || ' ' || m[to_char(b, 'MM')::int] || ')'
    from (select date '2025-12-25' + 14 * i a, date '2025-12-25' + 14 * i + 13 b, array['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'] m) z
$function$;

-- Una fecha del back office (día/mes/año).
create or replace function ci__fecha(t text)
 RETURNS date
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when t ~ '^\d{2}/\d{2}/\d{4}$' and substr(t, 4, 2)::int between 1 and 12 and left(t, 2)::int between 1 and 31 then to_date(t, 'DD/MM/YYYY') end
$function$;

-- Las notas de Créditos sin el nombre ni el correo de quien las escribió.
create or replace function ci__notas(t text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  -- notas de Créditos sin el nombre ni el correo de quien las escribió: «C72: Ingresos no demostrados. (23/12/2026)»
  select nullif(btrim(regexp_replace(regexp_replace(coalesce(t, ''), '\s*-\s*[^\s(]+\([^)]*@[^)]*\)\s*-\s*(\d{2}/\d{2}/\d{4})[^\n]*', ' (\1)', 'g'), '\s+', ' ', 'g')), '')
$function$;

-- Una regla de ci_reglas.
create or replace function ci__regla(p_id text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select valor from ci_reglas where id = p_id
$function$;

-- Título de una persona en un período.
create or replace function ci__titulo(p uuid, i integer)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select t.titulo from ci_titulos t where t.persona_id = p and t.desde_ind <= i order by t.desde_ind desc limit 1), 0)
$function$;

-- El período que todavía puede sumar: el que cerró el miércoles sigue vivo hasta su corte real, el viernes a las 11:00 a. m.
create or replace function ci__vivo()
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- El período cierra el miércoles, pero lo pendiente todavía cuenta hasta el corte real (viernes, 11:00 a. m.): hasta entonces sigue vivo.
  select case when hoy_lima() + (now() at time zone 'America/Lima')::time < (cierre_real(x.i - 1) at time zone 'America/Lima') then x.i - 1 else x.i end
    from (select periodo_indice(hoy_lima()) i) x
$function$;

-- Anotar un mensaje enviado.
create or replace function ci_avisar(p_persona uuid, p_tema text DEFAULT 'mensaje'::text, p_texto text DEFAULT NULL::text, p_canal text DEFAULT 'whatsapp'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id bigint;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede anotar un mensaje.'; end if;
  if not exists (select 1 from eq_personas where id = p_persona) then raise exception 'No encuentro a esa persona.'; end if;
  insert into ci_avisos (ind, persona_id, tema, texto, canal, por) values (periodo_indice(hoy_lima()), p_persona, left(coalesce(nullif(btrim(p_tema), ''), 'mensaje'), 60), left(p_texto, 4000), left(coalesce(nullif(btrim(p_canal), ''), 'whatsapp'), 20), auth.uid()) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id, 'en', now());
end $function$;

-- Deshacer ese anotado.
create or replace function ci_aviso_anular(p_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede anotar un mensaje.'; end if;
  update ci_avisos set anulado_en = now() where id = p_id and anulado_en is null;
  return jsonb_build_object('ok', found);
end $function$;

-- Cambiar a mano el estado de un pedido. Vacío: quita la última marca.
create or replace function ci_marcar_pedido(p_clave text, p_estado text, p_nota text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_id bigint;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede marcar un pedido.'; end if;
  if p_clave !~ '^(O\d{5,9}|R\d{3,7})$' then raise exception 'No encuentro ese pedido.'; end if;
  if coalesce(p_estado, '') = '' then
    update ci_marcas set anulado_en = now() where id = (select m.id from ci_marcas m where m.clave = p_clave and m.anulado_en is null order by m.creado_en desc limit 1) returning id into v_id;
    return jsonb_build_object('ok', v_id is not null, 'anulada', v_id);
  end if;
  insert into ci_marcas (clave, estado, nota, por) values (p_clave, p_estado, nullif(left(btrim(p_nota), 300), ''), auth.uid()) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $function$;

-- Puntaje adicional de una fecha: la primera semana del período o un aviso con fechas.
create or replace function ci__extra(p date)
 RETURNS numeric
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(max((x ->> 'pct')::numeric), 0) from jsonb_array_elements(ci__regla('puntos_extra')) x
   where p between coalesce((x ->> 'desde')::date, p) and coalesce((x ->> 'hasta')::date, p)
     and (not x ? 'semana' or p - periodo_inicio(periodo_indice(p)) between 7 * ((x ->> 'semana')::int - 1) and 7 * (x ->> 'semana')::int - 1)
$function$;

-- Lo que falta para cada nivel del Empiece Ya.
create or replace function ci__faltas(e ci_t_ey)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('n', (n ->> 'n')::int,
           'ppv', nullif(greatest(0, (n ->> 'ppv')::int - (e).ppv), 0),
           'af', nullif(greatest(0, (n ->> 'afiliados')::int - cardinality((e).afiliados)), 0),
           'gpv', case when n ? 'gpv' and not (coalesce((n ->> 'o_asciende')::boolean, false) and (e).asciende) then nullif(greatest(0, (n ->> 'gpv')::int - (e).gpv), 0) end,
           'asc', case when coalesce((n ->> 'asciende')::boolean, false) and not (e).asciende then true end)) order by (n ->> 'n')::int), '[]')
    from jsonb_array_elements(ci__regla('empiece_ya')) x cross join jsonb_array_elements(x -> 'niveles') n
   where x ->> 'id' = (e).edicion and (n ->> 'n')::int > (e).nivel
$function$;

-- La red: cada persona con su patrocinador, sin repetidos y sin quienes perdieron el código.
create or replace function ci__gente()
 RETURNS TABLE(id uuid, nombre text, codigo text, celular text, pat uuid, raiz boolean, ingreso date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with recursive al as materialized (select persona_id, misma_que from ci_personas where misma_que is not null),
  baja as materialized (select persona_id from ci__bajas()),
  ult as materialized (
    select distinct on (persona_id) persona_id, patrocinador_id, fecha from ci_ingresos
     where patrocinador_id is not null order by persona_id, ind desc),
  base as materialized (
    select p.id, p.nombre, p.codigo_asesor codigo,
           right(regexp_replace(coalesce(nullif(c.celular, ''), p.celular, ''), '\D', '', 'g'), 9) celular,
           case when p.es_raiz then null else coalesce(a2.misma_que, x.pat) end pat,
           p.es_raiz raiz, p.ingreso_fecha ingreso
      from eq_personas p
      left join ci_personas c on c.persona_id = p.id
      left join ult u on u.persona_id = p.id
      cross join lateral (select case
        when u.patrocinador_id is not null and (p.ingreso_fecha is null or p.patrocinador_id is null or u.fecha >= p.ingreso_fecha - 3) then u.patrocinador_id
        else p.patrocinador_id end as pat) x
      left join al a2 on a2.persona_id = x.pat
     where c.misma_que is null),
  sube as (                                                -- si su patrocinadora perdió el código, su línea sube a la siguiente
    select b.id, b.pat, 0 n from base b
    union all
    select s.id, x.pat, s.n + 1 from sube s join base x on x.id = s.pat where s.pat in (select persona_id from baja) and s.n < 30)
  select b.id, b.nombre, b.codigo, b.celular, s.pat, b.raiz, b.ingreso
    from base b join (select distinct on (id) id, pat from sube order by id, n desc) s on s.id = b.id
$function$;

-- Si ese día atiende la oficina de Rena Ware.
create or replace function ci__habil(p date)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select r -> 'dias' @> to_jsonb(extract(isodow from p)::int) and not (r -> 'feriados' ? p::text) from ci__regla('oficina') r
$function$;

-- Lo que le falta a cada asesor para Desarrollador de Equipo.
create or replace function ci__por_ascender(p_ind integer, vol ci_t_vol[])
 RETURNS TABLE(persona_id uuid, ppv integer, gpv integer, ruta text, f_ppv integer, f_gpv integer, antes_ppv integer, antes_gpv integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with a as materialized (select (valor #>> '{A,ppv}')::int ap, (valor #>> '{A,gpv}')::int ag, (valor #>> '{B,ppv}')::int bp, (valor #>> '{B,gpv}')::int bg from ci_reglas where id = 'ascenso_de'),
  s as materialized (
    select v.persona_id, sum(v.ppv)::int p, sum(v.gpv)::int g, coalesce(sum(v.ppv) filter (where v.ind < p_ind), 0)::int p0, coalesce(sum(v.gpv) filter (where v.ind < p_ind), 0)::int g0
      from unnest(vol) v where v.ind in (p_ind - 1, p_ind) group by 1 having sum(v.gpv) > 0),
  f as materialized (
    select s.*, greatest(0, ap - p) fa, greatest(0, ag - g) ga, greatest(0, bp - p) fb, greatest(0, bg - g) gb from s cross join a where ci__titulo(s.persona_id, p_ind) = 0)
  select f.persona_id, f.p, f.g, case when greatest(fb, gb) < greatest(fa, ga) then 'B' else 'A' end,
         case when greatest(fb, gb) < greatest(fa, ga) then fb else fa end, case when greatest(fb, gb) < greatest(fa, ga) then gb else ga end, f.p0, f.g0
    from f
$function$;

-- Antes de leer el back office: la llave, el lote y qué mirar.
create or replace function ci__preparar()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- Lo que necesita public/cierre/lector.js para leer el back office: una llave que vence sola, el nombre del lote,
-- qué períodos y listas mirar y qué pedidos ya terminaron (para no abrirlos otra vez).
declare
  llave text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  act int := periodo_indice(hoy_lima()); v int := ci__vivo();
begin
  insert into crm_bo_tokens (token, vence, usos) values (llave, now() + interval '40 minutes', 0);
  return jsonb_build_object('token', llave, 'lote', 'bo-' || to_char(now() at time zone 'America/Lima', 'YYYY-MM-DD-HH24MI'),
    'periodos', (select jsonb_agg(jsonb_build_object('id', 184 + i, 'ind', i, 'desde', periodo_inicio(i), 'hasta', periodo_inicio(i) + 13) order by i desc)
                   from generate_series(case when hoy_lima() - periodo_inicio(act) <= 5 then least(v, act - 1) else v end, act) i where not exists (select 1 from ci_oficial o where o.ind = i)),
    'listas', (select jsonb_agg(184 + i order by i desc) from generate_series(act - 2, act) i),
    'abiertos', (select coalesce(jsonb_agg(jsonb_build_object('pedido', c.n_orden, 'cliente', c.cliente, 'estado', c.estatus, 'puntos', c.puntos, 'ordenado', c.fecha_ordenado, 'periodo', 'P' || periodo_numero(periodo_indice(ci__fecha(left(c.fecha_ordenado, 10))))) order by c.n_orden), '[]') from crm_pedidos c where periodo_indice(ci__fecha(left(c.fecha_ordenado, 10))) >= act - 2 and ci__estado(c.estatus) not in ('entregado', 'rechazado', 'cancelado')),
    'afiliados', (select coalesce(jsonb_agg(jsonb_build_object('nombre', upper(e.nombre), 'fecha', n.fecha, 'codigo', e.codigo_asesor) order by n.fecha desc, e.nombre), '[]')          -- los que ya están guardados: en «Nuevos Asesores» solo interesa quien no está aquí
                   from ci_ingresos n join eq_personas e on e.id = n.persona_id where n.ind >= act or (n.ind = act - 1 and not exists (select 1 from ci_oficial o where o.ind = n.ind))),
    'sin_codigo', (select coalesce(jsonb_agg(jsonb_build_object('nombre', upper(e.nombre), 'fecha', e.ingreso_fecha) order by e.ingreso_fecha desc, e.nombre), '[]')                            -- tienen ficha y todavía no su código: si ya salen en «Nuevos Asesores», va en «codigos»
                     from eq_personas e left join ci_personas a on a.persona_id = e.id where not es_codigo_asesor_real(e.codigo_asesor) and e.ingreso_fecha >= hoy_lima() - 45 and a.misma_que is null and not coalesce(e.es_raiz, false)),
    'listos', (select coalesce(jsonb_agg(c.n_orden order by c.n_orden), '[]') from crm_pedidos c where periodo_indice(ci__fecha(left(c.fecha_ordenado, 10))) >= act - 4 and ci__estado(c.estatus) in ('entregado', 'rechazado', 'cancelado')));
end $function$;

-- Carreras por los viajes.
create or replace function ci__viajes(p_ind integer, vol ci_t_vol[], ey ci_t_ey[])
 RETURNS TABLE(persona_id uuid, tipo text, destino text, desde_ind integer, hasta_ind integer, pide integer, lleva uuid[], ey_hasta date, califica_n integer, califico integer, gpv_min integer, gpv_total integer, gpv_lleva integer, quedan integer, posible boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with v as materialized (select * from unnest(vol)),
  e as materialized (select * from unnest(ey)),
  gan as materialized (select e.pat, e.primero_en ind, e.persona_id from e where e.primero_en is not null and not e.gano_antes),
  k as materialized (select c.*, periodo_indice(c.desde) ini, periodo_indice(c.hasta) fin from ci_concursos c where c.activo and c.computo = 'viaje'),
  s as materialized (
    select t.persona_id, k.premio_corto, k.hasta, k.ini, k.fin, t.desde_ind i, (k.requisitos ->> 'ganadores_ey')::int qe, (k.requisitos #>> '{califica,n}')::int n, (k.requisitos #>> '{califica,de}')::int de,
           (k.requisitos #>> '{califica,gpv}')::int g, (k.requisitos ->> 'gpv_total')::int gt
      from k join ci_titulos t on t.desde_ind between k.ini and least(k.fin, p_ind) and (k.requisitos -> 'asciende_a') @> to_jsonb(t.titulo) and t.titulo > ci__titulo(t.persona_id, t.desde_ind - 1)
     where not (k.excluye_nivel3 and exists (select 1 from e where e.persona_id = t.persona_id and e.nivel = 3))),
  m as materialized (
    select s.*, (select count(*) from v where v.persona_id = s.persona_id and v.ind between s.i + 1 and s.i + s.de and v.gpv >= s.g)::int hizo,
           (select coalesce(sum(v.gpv), 0) from v where v.persona_id = s.persona_id and v.ind between s.i + 1 and s.i + s.de)::int suma,
           (select count(*) from generate_series(greatest(p_ind, s.i + 1), s.i + s.de) j(j) where not exists (select 1 from v where v.persona_id = s.persona_id and v.ind = j.j and v.gpv >= s.g))::int quedan,
           coalesce((select array_agg(gan.persona_id) from gan where gan.pat = s.persona_id and gan.ind between s.ini and least(s.fin, p_ind)), '{}') lleva
      from s where p_ind <= s.i + s.de)
  select m.persona_id, 'ascenso', m.premio_corto, m.i, m.i + m.de, m.qe, m.lleva, m.hasta, m.n, m.hizo, m.g, m.gt, m.suma, m.quedan,
         m.quedan >= m.n - m.hizo and (p_ind <= m.fin or cardinality(m.lleva) >= m.qe)
    from m
  union all
  select e.persona_id, 'nivel_iii', 'viaje a ' || (x #>> '{viaje,destino}'), e.nivel_en, e.nivel_en + (x #>> '{viaje,periodos}')::int, (x #>> '{viaje,ganadores}')::int, l.lleva,
         periodo_inicio(e.nivel_en + (x #>> '{viaje,periodos}')::int + 1) - 1, null, null, null, null, null, e.nivel_en + (x #>> '{viaje,periodos}')::int - p_ind + 1, true
    from e join jsonb_array_elements(ci__regla('empiece_ya')) x on x ->> 'id' = e.edicion
    cross join lateral (select coalesce(array_agg(gan.persona_id), '{}') lleva from gan where gan.pat = e.persona_id and gan.ind between e.cohorte and p_ind) l
   where e.nivel = 3 and not e.gano_antes and e.nivel_en + (x #>> '{viaje,periodos}')::int >= p_ind
$function$;

-- Grupos calificados por línea y el camino más corto de cada una.
create or replace function ci__grupos(p_ind integer, vol ci_t_vol[])
 RETURNS TABLE(lider uuid, linea uuid, persona_id uuid, tipo text, f_ppv integer, f_gpv integer, puntos integer, nivel integer, orden integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with recursive g as materialized (select x.id, x.pat from ci__gente() x),
  car as materialized (select * from ci__cargos(p_ind, vol)),
  por as materialized (select * from ci__por_ascender(p_ind, vol)),
  b as (
    select g.pat lider, g.id linea, g.id x, 0 d from g join car on car.persona_id = g.pat
    union all
    select b.lider, b.linea, g.id, b.d + 1 from b join g on g.pat = b.x where b.d < 30),
  z as (
    select b.lider, b.linea, b.x, b.d, case when c.califica then 'califica' else 'calificar' end tipo, c.f_ppv, c.f_gpv from b join car c on c.persona_id = b.x
    union all
    select b.lider, b.linea, b.x, b.d, 'ascender', p.f_ppv, p.f_gpv from b join por p on p.persona_id = b.x)
  select z.lider, z.linea, z.x, z.tipo, z.f_ppv, z.f_gpv, greatest(z.f_ppv, z.f_gpv), z.d,
         (row_number() over (partition by z.lider, z.linea order by greatest(z.f_ppv, z.f_gpv), z.tipo = 'ascender', z.f_ppv, z.d, z.x))::int
    from z
$function$;

-- Ingresos por período: manda la lista oficial; en el abierto, también los de la plataforma. Cuentan para quien afilió, aunque después haya perdido su código.
create or replace function ci__ingresos()
 RETURNS TABLE(persona_id uuid, ind integer, fecha date, pat uuid, oficial boolean, con_codigo boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with cargados as materialized (select distinct i.ind from ci_ingresos i where exists (select 1 from ci_oficial o where o.ind = i.ind)),
  g as materialized (select * from ci__gente())
  select i.persona_id, i.ind, i.fecha, coalesce((select c.misma_que from ci_personas c where c.persona_id = i.patrocinador_id), i.patrocinador_id), true, true
    from ci_ingresos i
  union all
  select g.id, periodo_indice(g.ingreso), g.ingreso,          -- cuenta para quien la afilió, aunque después haya perdido su código y la línea subiera
         (select coalesce(c.misma_que, e.patrocinador_id) from eq_personas e left join ci_personas c on c.persona_id = e.patrocinador_id where e.id = g.id), false, coalesce(length(g.codigo) between 4 and 7, false)
    from g
   where g.ingreso is not null and not g.raiz
     and (periodo_indice(g.ingreso) = periodo_indice(hoy_lima()) or periodo_indice(g.ingreso) not in (select c.ind from cargados c))
     and not exists (select 1 from ci_ingresos i where i.persona_id = g.id and abs(i.fecha - g.ingreso) <= 3)
$function$;

-- Quiénes están en el GPV de Nelson.
create or replace function ci__mios(p_ind integer)
 RETURNS TABLE(persona_id uuid, directo boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Quiénes forman el GPV de Nelson: de él hacia abajo, hasta el primero que ya empezó el período con título
  with recursive g as materialized (select x.id, x.pat, x.raiz from ci__gente() x),
  t as materialized (select z.persona_id from (select distinct on (x.persona_id) x.persona_id, x.titulo from ci_titulos x where x.desde_ind < p_ind order by x.persona_id, x.desde_ind desc) z where z.titulo > 0),
  b as (
    select g.id, true d from g join g r on r.id = g.pat and r.raiz where g.id not in (select t.persona_id from t)
    union all
    select g.id, false from b join g on g.pat = b.id where g.id not in (select t.persona_id from t))
  select b.id, b.d from b
$function$;

-- Si la oficina está atendiendo en ese momento y, si no, qué día vuelve.
create or replace function ci__oficina(p timestamp with time zone DEFAULT now())
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Si Rena Ware está atendiendo en ese momento y, si no, qué día vuelve
  with x as (select (p at time zone 'America/Lima')::date d, (p at time zone 'America/Lima')::time t, (ci__regla('oficina') ->> 'abre')::time a, (ci__regla('oficina') ->> 'cierra')::time c)
  select jsonb_build_object('abierta', ci__habil(x.d) and x.t >= x.a and x.t < x.c,
           'atiende', (select min(g::date) from generate_series(x.d, x.d + 20, interval '1 day') g where ci__habil(g::date) and (g::date > x.d or x.t < x.c)))
    from x
$function$;

-- Los pedidos con su período, su estado y si cuentan: segura (entregado), camino (despachado), pendiente o no.
create or replace function ci__pedidos(p_desde integer, p_hasta integer)
 RETURNS TABLE(clave text, n_orden bigint, registro text, persona_id uuid, ind integer, ind_orden integer, fecha date, puntos integer, estimado boolean, estado text, cuenta text, marcado boolean, cliente text, credito boolean, propia boolean, fuente text, visto timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with ahora as materialized (select periodo_indice(hoy_lima()) as i, ci__vivo() as v),
  al as materialized (select c.persona_id, c.misma_que from ci_personas c where c.misma_que is not null),
  cod as materialized (
    select distinct on (p.codigo_asesor) p.codigo_asesor k, coalesce(a.misma_que, p.id) id
      from eq_personas p left join al a on a.persona_id = p.id where p.codigo_asesor is not null
     order by p.codigo_asesor, p.es_raiz desc),
  nom as materialized (
    select distinct on (clave_nombre(p.nombre)) clave_nombre(p.nombre) k, coalesce(a.misma_que, p.id) id
      from eq_personas p left join al a on a.persona_id = p.id
     order by clave_nombre(p.nombre), p.es_raiz desc, p.codigo_asesor nulls last),
  marca as materialized (
    select distinct on (m.clave) m.clave, m.estado, m.creado_en from ci_marcas m where m.anulado_en is null order by m.clave, m.creado_en desc, m.id desc),
  regs as materialized (                                   -- lo registrado dice de quién es una autocompra: en la lista del back office sale el patrocinador
    select nullif(regexp_replace(coalesce(r.numero_pedido::text, ''), '\D', '', 'g'), '')::bigint n_orden, r.fecha, r.titular cliente, clave_nombre(r.titular) ck,
           case when coalesce(nullif(btrim(r.detalle ->> 'asesor'), ''), btrim(r.asesor)) = btrim(r.asesor) then coalesce(k.id, n.id) else coalesce(n.id, k.id) end persona_id,
           r.tipo::text = 'credito' credito, coalesce((r.detalle ->> 'tipo_venta') ~* 'autocompra', false) propia
      from registros r
      left join cod k on k.k = btrim(r.asesor_codigo)
      left join nom n on n.k = clave_nombre(coalesce(nullif(btrim(r.detalle ->> 'asesor'), ''), r.asesor))
     where r.tipo::text in ('contado', 'credito') and exists (select 1 from ci_ordenes)),
  firmes as materialized (                                 -- el reporte oficial, con el estado de una lectura posterior si la hay, y lo leído que todavía no está en el reporte
    select c.n_orden, coalesce(k.id, n.id, kb.id, nb.id) persona_id, coalesce(o.fecha_orden, to_date(left(c.fecha_ordenado, 10), 'DD/MM/YYYY')) fecha, coalesce(o.puntos, c.puntos)::numeric puntos,
           ci__estado(coalesce(o.estado, c.estatus)) estado, c.cliente, c.credito_contado ~* 'cr[eé]d' credito, coalesce(c.autocompra, false) propia, 'oficial' fuente, greatest(c.updated_at, o.leido_en) visto,
           c.updated_at subido, coalesce(o.suma, true) suma
      from crm_pedidos c
      left join ci_ordenes o on o.n_orden = c.n_orden and (o.leido_en > c.updated_at or ci__estado(o.estado) = ci__estado(c.estatus))
      left join cod k on k.k = c.id_vendedor::text
      left join nom n on n.k = clave_nombre(c.vendedor)
      left join cod kb on kb.k = c.id_vendedor_bo::text    -- si quien compró a precio de asesor no está en la red, los puntos son del vendedor que sale en el back office
      left join nom nb on nb.k = clave_nombre(c.vendedor_bo)
     where c.fecha_ordenado ~ '^\d{2}/\d{2}/\d{4}' and coalesce(o.puntos, c.puntos, 0) > 0
    union all
    select o.n_orden, coalesce(g.persona_id, k.id, n.id), o.fecha_orden, o.puntos, ci__estado(o.estado), coalesce(o.cliente, g.cliente), g.credito, g.propia, 'backoffice', o.leido_en, null, coalesce(o.suma, true)
      from ci_ordenes o
      left join lateral (
        select x.* from regs x where x.n_orden = o.n_orden or (x.n_orden is null and x.ck = clave_nombre(o.cliente) and abs(x.fecha - o.fecha_orden) <= 14)
         order by coalesce(x.n_orden = o.n_orden, false) desc, abs(x.fecha - o.fecha_orden) limit 1) g on true
      left join cod k on k.k = o.id_vendedor::text
      left join nom n on n.k = clave_nombre(o.vendedor)
     where coalesce(o.puntos, 0) > 0 and not exists (select 1 from crm_pedidos c where c.n_orden = o.n_orden)),
  cargado as materialized (
    select greatest(coalesce(max(periodo_indice(f.fecha)), 0), coalesce((select max(periodo_indice((l.leido_en at time zone 'America/Lima')::date - 2)) - 1 from ci_lecturas l where l.que = 'pedidos'), 0)) i from firmes f
     where f.fuente = 'oficial' and (f.subido at time zone 'America/Lima')::date >= periodo_inicio(periodo_indice(f.fecha)) + 14),
  internas as materialized (
    select r.codigo registro, nullif(regexp_replace(coalesce(r.numero_pedido::text, ''), '\D', '', 'g'), '')::bigint n_orden,
           case when coalesce(nullif(btrim(r.detalle ->> 'asesor'), ''), btrim(r.asesor)) = btrim(r.asesor) then coalesce(k.id, n.id) else coalesce(n.id, k.id) end persona_id,
           r.fecha,
           (select sum(coalesce(p.puntos, 0)) from registro_items i left join productos p on p.lista_id = i.lista and p.codigo = i.codigo where i.registro_id = r.id)
             * (1 + ci__extra(r.fecha) / 100) puntos,
           case when r.resultado::text = 'rechazado' then 'rechazado'
                when r.resultado::text = 'observado' then 'observado'
                when exists (select 1 from hitos h where h.registro_id = r.id and h.tipo::text = 'entregado') then 'entregado'
                when exists (select 1 from hitos h where h.registro_id = r.id and h.tipo::text = 'despachado') then 'despachado'
                when r.resultado::text = 'aprobado' then 'aprobado' when coalesce(r.numero_pedido::text, '') ~ '\d' then 'evaluacion' else 'registrado' end estado,
           r.titular cliente, r.tipo::text = 'credito' credito, coalesce((r.detalle ->> 'tipo_venta') ~* 'autocompra', false) propia,
           greatest(r.creado_en, (select max(h.creado_en) from hitos h where h.registro_id = r.id and h.tipo::text in ('aprobado', 'observado', 'rechazado', 'despachado', 'entregado'))) visto
      from registros r
      left join cod k on k.k = btrim(r.asesor_codigo)
      left join nom n on n.k = clave_nombre(coalesce(nullif(btrim(r.detalle ->> 'asesor'), ''), r.asesor))
     where r.tipo::text in ('contado', 'credito') and periodo_indice(r.fecha) > (select c.i from cargado c)),
  todas as (
    select 'O' || f.n_orden clave, f.n_orden, null::text registro, f.persona_id, f.fecha, f.puntos, false estimado, f.estado, f.cliente, f.credito, f.propia, f.fuente, f.visto, f.suma
      from firmes f
    union all
    select i.registro, i.n_orden, i.registro, i.persona_id, i.fecha, ceil(i.puntos), true, i.estado, i.cliente, i.credito, i.propia, 'interno', i.visto, true
      from internas i
     where coalesce(i.puntos, 0) > 0
       and not exists (select 1 from firmes f where f.n_orden = i.n_orden)
       and not exists (select 1 from firmes f where i.n_orden is null and (f.persona_id = i.persona_id or i.propia and abs(f.puntos - i.puntos) <= greatest(60, f.puntos * 0.25)) and clave_nombre(f.cliente) = clave_nombre(i.cliente)
                         and abs(f.fecha - i.fecha) <= 14)),
  con_marca as (
    select t.*, coalesce(m.estado, t.estado) est, m.estado is not null marcado, periodo_indice(t.fecha) io,
           case when m.estado is not null and t.estado in ('registrado', 'evaluacion', 'observado', 'aprobado')
                 and (t.estado = 'observado' or exists (select 1 from ci_marcas o where o.clave = t.clave and o.estado = 'observado' and o.anulado_en is null)
                      or (m.creado_en at time zone 'America/Lima')::date > periodo_inicio(periodo_indice(t.fecha) + 1) + 6)
                then periodo_indice((m.creado_en at time zone 'America/Lima')::date) - (m.creado_en < cierre_real(periodo_indice((m.creado_en at time zone 'America/Lima')::date) - 1))::int end m_ind
      from todas t left join marca m on m.clave = t.clave and m.creado_en > coalesce(t.visto, '-infinity')),
  cuenta_de as (
    select x.*, case when x.est = 'entregado' then 'segura' when x.est = 'despachado' then case when x.suma then 'camino' else 'pendiente' end
                     when x.est in ('rechazado', 'cancelado') then 'no' else 'pendiente' end cuenta
      from con_marca x),
  final as (                                               -- lo pendiente pasa al período abierto hasta que se resuelva
    select z.*, case when z.cuenta = 'pendiente' and z.est <> 'rebotado' and z.io between a.i - 2 and a.i then greatest(z.io, a.v) when z.cuenta <> 'pendiente' then greatest(z.io, coalesce(z.m_ind, z.io)) else z.io end va
      from cuenta_de z cross join ahora a)
  select f.clave, f.n_orden, f.registro, f.persona_id,
         f.va,
         f.io, f.fecha, f.puntos::int, f.estimado, f.est, f.cuenta, f.marcado, f.cliente, f.credito, f.propia, f.fuente, f.visto
    from final f
   where f.va between p_desde and p_hasta
$function$;

-- Afiliados personales de cada quien en un rango de períodos. p_todo incluye a los que no tienen código.
create or replace function ci__afiliados(p_desde integer, p_hasta integer, p_todo boolean)
 RETURNS TABLE(persona_id uuid, pat uuid, ind integer, fecha date, confirmado boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with z as materialized (
    select i.*, i.oficial or i.con_codigo or i.ind <= (select coalesce(max(o.ind), 0) from ci_oficial o) ok from ci__ingresos() i where i.ind between p_desde and p_hasta)
  select z.persona_id, z.pat, z.ind, z.fecha, z.ok from z where z.ok or coalesce(p_todo, false)
$function$;

-- Hasta qué período conserva su código cada persona: 250 puntos en ventas personales en 13 períodos.
create or replace function ci__codigos(p_ind integer)
 RETURNS TABLE(persona_id uuid, vence integer, tiene integer, tiene_todo integer, ultima integer, oficial boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
-- Hasta qué período conserva su código cada persona con lo que ya vendió: se pierde al cerrar el primer período en que
-- los últimos 13 suman menos de 250 en ventas personales. El período en que se afilió no cuenta.
-- «oficial»: verdadero si sale en la lista de por desactivarse del back office; nulo si por sus pedidos ya habría vencido pero siguió
-- activa (salió con volumen después): hay que revisarla en el back office.
-- «vence» menor que p_ind: ya lo perdió. «tiene» son sus puntos en los 13 períodos que terminan en «vence».
declare
  n int := (ci__regla('desactivacion') ->> 'periodos')::int; q int := (ci__regla('desactivacion') ->> 'ppv')::int; lo int := p_ind - 45;
  hay boolean := exists (select 1 from ci_desactivar d where d.ind = p_ind);
  r record; a int[]; t int[]; i int; k int; j int; v int; u int; sig int; duda boolean;
begin
  for r in
    with q0 as materialized (
      select z.persona_id id, z.ind i, coalesce(sum(z.puntos) filter (where z.cuenta in ('segura', 'camino')), 0)::int a, coalesce(sum(z.puntos) filter (where z.cuenta <> 'no'), 0)::int t
        from ci__pedidos(lo, p_ind) z where z.persona_id is not null and z.ind between lo and p_ind group by 1, 2),
    p as materialized (                                    -- en un período cerrado, si el back office le cuenta más puntos que sus pedidos, mandan los del back office
      select coalesce(q0.id, w.id) id, coalesce(q0.i, w.i) i, greatest(coalesce(q0.a, 0), coalesce(w.v, 0)) a, greatest(coalesce(q0.t, 0), coalesce(w.v, 0)) t
        from q0 full join (select o.persona_id id, o.ind i, max(o.ppv)::int v from ci_volumen_oficial o where o.ind between lo and p_ind - 1 and o.ppv > 0 group by 1, 2) w on w.id = q0.id and w.i = q0.i),
    g as materialized (                                    -- una ficha de un período anterior que nunca salió en el back office (código provisional) no es un código activo
      select x.id, periodo_indice(x.ingreso) ing from ci__gente() x
       where not x.raiz and (coalesce(length(x.codigo) between 4 and 7, false) or periodo_indice(x.ingreso) >= p_ind or exists (select 1 from ci_ingresos c where c.persona_id = x.id)))
    select g.id, coalesce((select max(c.ind) from ci_ingresos c where c.persona_id = g.id and c.ind <= p_ind), case when g.ing <= p_ind then g.ing end) ing, b.ind baja,
           exists (select 1 from ci_desactivar d where d.persona_id = g.id and d.ind = p_ind) avisa,
           (select max(w.ind) from ci_volumen_oficial w where w.persona_id = g.id and w.ind <= p_ind) vista,
           (select array_agg(p.i order by p.i) from p where p.id = g.id) pi, (select array_agg(p.a order by p.i) from p where p.id = g.id) pa, (select array_agg(p.t order by p.i) from p where p.id = g.id) pt
      from g left join ci__bajas() b on b.persona_id = g.id
  loop
    -- sumas corridas: a[x] es lo vendido hasta el período lo + x - 2
    a := array_fill(0, array[p_ind + 2 * n + 2 - lo]); t := a; u := null;
    if r.pi is not null then
      for i in 1 .. array_length(r.pi, 1) loop a[r.pi[i] - lo + 2] := r.pa[i]; t[r.pi[i] - lo + 2] := r.pt[i]; if r.pa[i] > 0 then u := r.pi[i]; end if; end loop;
    end if;
    for i in 2 .. array_length(a, 1) loop a[i] := a[i] + a[i - 1]; t[i] := t[i] + t[i - 1]; end loop;
    j := r.ing;
    if j is null and r.pi is not null then select min(x) into j from unnest(r.pi, r.pa) y(x, z) where z > 0; end if;
    if j is null and not r.avisa and r.baja is null then continue; end if;      -- sin fecha de ingreso ni ventas: no se sabe
    v := null; duda := false;
    if r.baja is not null then v := r.baja;
    elsif r.avisa then v := p_ind;
    else
      k := greatest(j + n, lo + n - 1);
      while v is null loop
        if k - lo + 2 > array_length(a, 1) then v := k; exit; end if;
        if a[k - lo + 2] - a[greatest(1, k - n - lo + 2)] < q and not (k = p_ind and hay) then
          if k < p_ind then                                 -- lo habría perdido: si vendió después, es que volvió a entrar
            sig := null;
            if u > k then select min(x) into sig from unnest(r.pi, r.pa) y(x, z) where z > 0 and x > k; end if;
            if sig is not null then k := sig + n; elsif r.vista > k then duda := true; k := r.vista + 1; else v := k; end if;
          else v := k; end if;
        else k := k + 1; end if;
      end loop;
    end if;
    persona_id := r.id; vence := v; ultima := u; oficial := case when not duda then r.avisa end;
    i := least(v - lo + 2, array_length(a, 1));
    tiene := a[i] - a[greatest(1, v - n - lo + 2)]; tiene_todo := t[i] - t[greatest(1, v - n - lo + 2)];
    return next;
  end loop;
end $function$;

-- Cuántos días de oficina completos pasaron desde ese momento.
create or replace function ci__dias_oficina(p_desde timestamp with time zone)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Días de oficina completos que ya pasaron desde ese momento
  select count(*)::int from generate_series((ci__oficina(p_desde) ->> 'atiende')::date, (now() at time zone 'America/Lima')::date, interval '1 day') g
   where ci__habil(g::date) and (g::date < (now() at time zone 'America/Lima')::date or (now() at time zone 'America/Lima')::time >= (ci__regla('oficina') ->> 'cierra')::time)
$function$;

-- Guarda una lectura del back office del período abierto y dice si el tablero cuadra con ella.
create or replace function ci__leer(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- Guarda una lectura del back office del período abierto y dice si el tablero cuadra con ella. Solo escribe en tablas ci_.
-- p = {"leido_en", "ind", "raiz": {"ppv","gpv","tov","nuevos"}, "pedidos": [{"n","cod","vendedor","puntos","estado","fecha","cliente","desp","ent","nota","suma"}], "reclutas": [{"nombre","fecha","patrocinador"}], "nota"}
-- «puntos» son los del detalle del pedido, con el puntaje adicional; no el PV de la lista. "suma": false si ya salió y el volumen todavía no lo cuenta.
declare
  i int := coalesce((p ->> 'ind')::int, ci__vivo()); cuando timestamptz := (p ->> 'leido_en')::timestamptz; t int := (p #>> '{raiz,tov}')::int; c int; raros jsonb; sin_p jsonb; sin_r jsonb; viejos jsonb;
begin
  if cuando is null or cuando > now() + interval '5 minutes' then raise exception 'Falta la hora de la lectura, o está en el futuro'; end if;
  if exists (select 1 from ci_oficial o where o.ind = i) then raise exception 'El período % ya tiene su cierre oficial', i; end if;
  select jsonb_agg(q ->> 'n') into raros from jsonb_array_elements(coalesce(p -> 'pedidos', '[]')) q
   where coalesce(q ->> 'n', '') !~ '^\d{6,8}$' or coalesce((q ->> 'puntos')::numeric, -1) < 0 or (q ->> 'fecha')::date is null or (q ->> 'fecha')::date > (cuando at time zone 'America/Lima')::date or btrim(coalesce(q ->> 'estado', '')) = '';
  if raros is not null then raise exception 'Pedidos mal leídos: %', raros; end if;

  insert into ci_ordenes as o (n_orden, id_vendedor, vendedor, puntos, estado, fecha_orden, cliente, leido_en, despachado_el, entregado_el, nota, suma)
  select (q ->> 'n')::bigint, (q ->> 'cod')::bigint, q ->> 'vendedor', (q ->> 'puntos')::int, q ->> 'estado', (q ->> 'fecha')::date, q ->> 'cliente', cuando, (q ->> 'desp')::date, (q ->> 'ent')::date, q ->> 'nota', (q ->> 'suma')::boolean
    from jsonb_array_elements(coalesce(p -> 'pedidos', '[]')) q
  on conflict (n_orden) do update set id_vendedor = excluded.id_vendedor, vendedor = excluded.vendedor, puntos = excluded.puntos, estado = excluded.estado, fecha_orden = excluded.fecha_orden, cliente = coalesce(excluded.cliente, o.cliente),
    leido_en = excluded.leido_en, despachado_el = coalesce(excluded.despachado_el, o.despachado_el), entregado_el = coalesce(excluded.entregado_el, o.entregado_el), nota = coalesce(excluded.nota, o.nota), suma = excluded.suma
    where excluded.leido_en >= o.leido_en;

  insert into ci_ingresos (persona_id, ind, fecha, patrocinador_id, fuente)
  select e.id, i, (r ->> 'fecha')::date, k.id, 'Reclutas ingresados, leído el ' || to_char(cuando at time zone 'America/Lima', 'DD/MM/YYYY')
    from jsonb_array_elements(coalesce(p -> 'reclutas', '[]')) r
    join lateral (select g.id from ci__gente() g join eq_personas x on x.id = g.id where clave_nombre(x.nombre) = clave_nombre(r ->> 'nombre') limit 1) e on true
    join lateral (select g.id from ci__gente() g join eq_personas x on x.id = g.id where clave_nombre(x.nombre) = clave_nombre(r ->> 'patrocinador') limit 1) k on true
  on conflict (persona_id, ind) do nothing;
  select jsonb_agg(r ->> 'nombre') into sin_r from jsonb_array_elements(coalesce(p -> 'reclutas', '[]')) r
   where not exists (select 1 from ci_ingresos n join eq_personas x on x.id = n.persona_id where n.ind = i and clave_nombre(x.nombre) = clave_nombre(r ->> 'nombre'));

  insert into ci_lecturas (que, ind, leido_en, nota, ppv, gpv, tov, nuevos)
  select z.que, i, cuando, p ->> 'nota', (p #>> '{raiz,ppv}')::int, (p #>> '{raiz,gpv}')::int, t, (p #>> '{raiz,nuevos}')::int from (values ('pedidos', p ? 'pedidos'), ('afiliados', p ? 'reclutas')) z(que, va) where z.va;

  select coalesce(sum(q.puntos) filter (where q.ind = i and q.cuenta in ('segura', 'camino')), 0), jsonb_agg(q.n_orden) filter (where q.persona_id is null and q.ind = i) into c, sin_p from ci__pedidos(i - 1, i) q;
  select jsonb_agg(o.n_orden) into viejos from ci_ordenes o where o.leido_en < cuando and periodo_indice(o.fecha_orden) = i;
  return jsonb_strip_nulls(jsonb_build_object('cuadra', c = t, 'tablero', c, 'back_office', t, 'pedidos_sin_persona', sin_p, 'reclutas_sin_ficha', sin_r, 'del_periodo_que_no_vinieron', viejos));
end $function$;

-- PPV, GPV y TOV por persona y período. p_todo: null solo entregado, false lo que ya cuenta, true también lo pendiente.
create or replace function ci__volumen(p_desde integer, p_hasta integer, p_todo boolean)
 RETURNS TABLE(persona_id uuid, ind integer, ppv integer, gpv integer, tov integer, gpv_sin_de integer, rango integer, rango_antes integer, gracia boolean, califica boolean, grupos integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  c jsonb := ci__regla('cargo_de');
  c_ppv int := (c ->> 'ppv')::int; c_gpv int := (c ->> 'gpv')::int; c_gra int := (c ->> 'gpv_gracia')::int;
  ids uuid[]; pix int[]; n int; j int; k int; q int;
  o_per uuid[]; o_ind int[]; o_pts int[];
  v int[]; g int[]; t int[]; b int[]; r int[]; ra int[]; gr boolean[]; hay boolean[]; of int[]; gc int[];
  va int[]; ga int[]; cal boolean;
begin
  with recursive x as materialized (select id, pat from ci__gente()),
  a as (select id, pat, 0 d from x where pat is null or pat not in (select id from x)
        union all select x.id, x.pat, a.d + 1 from x join a on x.pat = a.id where a.d < 60),
  u as (select id, pat, row_number() over (order by d desc, id) nn from a)
  select array_agg(u.id order by u.nn), array_agg(coalesce(p.nn, 0)::int order by u.nn) into ids, pix from u left join u p on p.id = u.pat;
  n := array_length(ids, 1);

  select array_agg(z.persona_id), array_agg(z.ind), array_agg(z.puntos) into o_per, o_ind, o_pts
    from ci__pedidos(p_desde - 2, p_hasta) z
   where z.persona_id is not null and z.ind between p_desde - 2 and p_hasta and (z.cuenta = 'segura' or (p_todo is not null and z.cuenta = 'camino') or (p_todo and z.cuenta = 'pendiente'));

  va := array_fill(0, array[n]); ga := va;
  for j in p_desde - 2 .. p_hasta loop
    select array_agg(coalesce(s.p, 0) order by i.nn) into v
      from unnest(ids) with ordinality i(id, nn)
      left join (select e.p id, sum(e.pts)::int p from unnest(o_per, o_ind, o_pts) e(p, i, pts) where e.i = j group by 1) s on s.id = i.id;
    select array_agg(coalesce(h.t, 0) order by i.nn), array_agg(coalesce(h0.t, 0) order by i.nn), array_agg(coalesce(h.gra, false) order by i.nn) into r, ra, gr
      from unnest(ids) with ordinality i(id, nn)
      left join (select distinct on (x.persona_id) x.persona_id, x.titulo t, j = any(x.gracia) gra from ci_titulos x where x.desde_ind <= j order by x.persona_id, x.desde_ind desc) h on h.persona_id = i.id
      left join (select distinct on (x.persona_id) x.persona_id, x.titulo t from ci_titulos x where x.desde_ind <= j - 1 order by x.persona_id, x.desde_ind desc) h0 on h0.persona_id = i.id;
    select array_agg(w.pagado order by i.nn) into of from unnest(ids) with ordinality i(id, nn) left join ci_volumen_oficial w on w.persona_id = i.id and w.ind = j;
    g := v; t := v; b := v; gc := array_fill(0, array[n]); hay := array_fill(false, array[n]);
    for k in 1 .. n loop
      cal := coalesce(of[k] >= 1, r[k] > 0 and ((v[k] >= c_ppv and g[k] >= case when gr[k] then c_gra else c_gpv end) or (v[k] + va[k] >= 2 * c_ppv and g[k] + ga[k] >= 2 * c_gpv)));
      q := pix[k];
      if q > 0 then
        t[q] := t[q] + t[k];
        if not (ra[k] > 0 and cal) then g[q] := g[q] + g[k]; end if;
        if ra[k] = 0 then b[q] := b[q] + b[k]; end if;
        if cal or hay[k] then gc[q] := gc[q] + 1; hay[q] := true; end if;
      end if;
      if j >= p_desde and (t[k] > 0 or r[k] > 0 or ra[k] > 0) then
        persona_id := ids[k]; ind := j; ppv := v[k]; gpv := g[k]; tov := t[k]; gpv_sin_de := b[k]; rango := r[k]; rango_antes := ra[k];
        gracia := gr[k]; califica := cal; grupos := gc[k];
        return next;
      end if;
    end loop;
    va := v; ga := g;
  end loop;
end $function$;

-- Concursos vigentes: quién cumple, cuánto lleva y qué le falta.
create or replace function ci__concursos(p_ind integer, vol ci_t_vol[], ey ci_t_ey[], p_todo boolean)
 RETURNS SETOF ci_t_con
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare res ci_t_con[];
begin
  with c as materialized (
    select k.id, k.computo, k.requisitos q, k.titulo_desde td, k.titulo_hasta th, k.excluye_ey xe, k.excluye_nivel3 x3, k.excluidos xs, k.duplica_ey dup,
           case when k.computo = 'por_periodo' then p_ind else periodo_indice(k.desde) end a,
           coalesce(k.titulo_al, periodo_indice(k.desde) - 1) tal, periodo_indice(k.hasta) fi
      from ci_concursos k
     where k.activo and k.computo <> 'viaje' and p_ind between periodo_indice(k.desde) and periodo_indice(k.hasta)),
  v as materialized (select * from unnest(vol)),
  e as materialized (select * from unnest(ey)),
  afi as materialized (select * from ci__afiliados(p_ind - 5, p_ind, p_todo) x where x.pat is not null),
  gan as materialized (select e.pat, e.primero_en ind from e where e.primero_en is not null and not e.gano_antes and e.pat is not null),
  gente as materialized (
    select v.persona_id p, v.ind from v where v.ppv > 0 or v.gpv_sin_de > 0
    union select x.pat, x.ind from afi x
    union select gan.pat, gan.ind from gan
    union select t.persona_id, t.desde_ind from ci_titulos t where t.titulo > 0 and t.desde_ind between p_ind - 5 and p_ind),
  par as materialized (
    select distinct c.id, g.p from c join gente g on g.ind between c.a and p_ind
     where ci__titulo(g.p, c.tal) between coalesce(c.td, 0) and coalesce(c.th, 9)),
  m as materialized (
    select par.id, par.p, j.j, coalesce(v.ppv, 0) ppv, coalesce(v.gpv_sin_de, 0) gpv, n.af, n.ge,
           exists (select 1 from ci_titulos t where t.persona_id = par.p and t.desde_ind = j.j and t.titulo > ci__titulo(par.p, j.j - 1)
                      and (c.q -> 'asciende_a') @> to_jsonb(t.titulo)) sube
      from par join c on c.id = par.id
      cross join lateral generate_series(c.a, p_ind) j(j)
      left join v on v.persona_id = par.p and v.ind = j.j
      cross join lateral (select (select count(*) from afi where afi.pat = par.p and afi.ind = j.j)::int af,
                                 (select count(*) from gan where gan.pat = par.p and gan.ind = j.j)::int ge) n),
  s as materialized (
    select m.id, m.p, sum(m.ppv)::int ppv, sum(m.gpv)::int gpv, sum(m.af)::int af, sum(m.ge)::int ge, bool_or(m.sube) sube, count(*)::int n,
           (count(*) filter (where m.af >= coalesce((c.q ->> 'afiliados')::int, 0) and m.ge >= coalesce((c.q ->> 'ganadores_ey')::int, 0)))::int veces,
           (count(*) filter (where m.j < p_ind and not (m.af >= coalesce((c.q ->> 'afiliados')::int, 0) and m.ge >= coalesce((c.q ->> 'ganadores_ey')::int, 0))))::int fallo,
           max(m.af) filter (where m.j = p_ind) af_hoy, max(m.ge) filter (where m.j = p_ind) ge_hoy,
           jsonb_agg(jsonb_build_object('ind', m.j, 'ppv', m.ppv, 'gpv', m.gpv, 'af', m.af, 'ey', m.ge) order by m.j) det
      from m join c on c.id = m.id group by m.id, m.p),
  f as materialized (
    select s.*, c.computo, c.fi, c.a, c.q, c.dup,
           (c.q ->> 'ppv')::int qp, (c.q ->> 'gpv')::int qg, (c.q ->> 'afiliados')::int qa, (c.q ->> 'ganadores_ey')::int qe,
           case when s.p = any(c.xs) then 'ya calificó o no participa'
                when c.xe and exists (select 1 from e where e.persona_id = s.p and not e.gano_antes and e.cohorte <= p_ind and e.fin >= c.a) then 'corre su propio Empiece Ya'
                when c.x3 and exists (select 1 from e where e.persona_id = s.p and e.nivel = 3) then 'ascendió ganando el nivel III del Empiece Ya'
                when c.computo = 'cada_periodo' and s.fallo > 0 then 'no lo cumplió en un período anterior' end motivo,
           case when c.computo = 'cada_periodo' then s.af_hoy else s.af end tiene_af,
           case when c.computo = 'cada_periodo' then s.ge_hoy else s.ge end tiene_ge
      from s join c on c.id = s.id),
  t as materialized (
    select f.*, coalesce(greatest(0, qp - ppv), 0) fp, coalesce(greatest(0, qg - gpv), 0) fg, coalesce(greatest(0, qa - tiene_af), 0) fa, coalesce(greatest(0, qe - tiene_ge), 0) fe,
           case when q ? 'asciende_a' and not sube then 1 else 0 end fs,
           (q ? 'ppv')::int + (q ? 'gpv')::int + (q ? 'afiliados')::int + (q ? 'ganadores_ey')::int + (q ? 'asciende_a')::int np,
           case when qp > 0 then least(1, ppv::numeric / qp) else 0 end + case when qg > 0 then least(1, gpv::numeric / qg) else 0 end + case when qa > 0 then least(1, tiene_af::numeric / qa) else 0 end
             + case when qe > 0 then least(1, tiene_ge::numeric / qe) else 0 end + case when q ? 'asciende_a' and sube then 1 else 0 end sp
      from f)
  select array_agg(row(t.id, t.p, t.fp + t.fg + t.fa + t.fe + t.fs = 0 and not q ? 'ganadoras' and (t.computo <> 'cada_periodo' or p_ind >= t.fi), t.motivo, case when t.computo = 'cada_periodo' then round((case when t.fallo = 0 then t.n - 1 else 0 end + t.sp / nullif(t.np, 0)) / (t.fi - t.a + 1), 3) else round(t.sp / nullif(t.np, 0), 3) end,
           (t.fp > 0)::int + (t.fg > 0)::int + (t.fa > 0)::int + (t.fe > 0)::int + t.fs = 1
             and least(case when t.fp > 0 then t.ppv::numeric / t.qp end, case when t.fg > 0 then t.gpv::numeric / t.qg end, case when t.fa > 0 then t.tiene_af::numeric / t.qa end,
                       case when t.fe > 0 then t.tiene_ge::numeric / t.qe end, case when t.fs = 1 then 0 end) >= 0.5,
           t.ppv, t.gpv, t.af, t.ge, 0, t.fp, t.fg, t.fa, t.fe, 0, t.veces, t.n, coalesce(t.ge >= t.dup, false), t.det)::ci_t_con)
    into res from t where t.sp > 0 or (t.computo = 'cada_periodo' and t.veces > 0 and t.fallo = 0);
  return query
  with recursive r as materialized (select * from unnest(res)),
  k as materialized (select c.id, array(select jsonb_array_elements_text(c.requisitos #> '{ganadoras,concursos}')) de, (c.requisitos #>> '{ganadoras,n}')::int n from ci_concursos c where c.requisitos ? 'ganadoras'),
  w as materialized (select distinct k.id, r.persona_id from k join r on r.concurso = any(k.de) and r.cumple and r.motivo is null),
  g as materialized (select x.id, x.pat from ci__gente() x),
  sube as (
    select w.id, w.persona_id w, g.pat p from w join g on g.id = w.persona_id
    union all
    select s.id, s.w, g.pat from sube s join g on g.id = s.p where ci__titulo(s.p, p_ind) = 0 and g.pat is not null),
  cuenta as materialized (select s.id, s.p, count(distinct s.w)::int n from sube s group by 1, 2)
  select r.concurso, r.persona_id, r.cumple or (k.id is not null and r.f_ppv + r.f_gpv + r.f_afiliados + r.f_ganadores = 0 and coalesce(q.n, 0) >= k.n), r.motivo,
         case when k.id is null then r.parte else round((r.parte + least(1, coalesce(q.n, 0)::numeric / k.n)) / 2, 3) end, r.cerca and k.id is null,
         r.ppv, r.gpv, r.afiliados, r.ganadores, coalesce(q.n, 0), r.f_ppv, r.f_gpv, r.f_afiliados, r.f_ganadores, greatest(0, coalesce(k.n, 0) - coalesce(q.n, 0)),
         r.veces, r.periodos, r.dobla, r.detalle
    from r left join k on k.id = r.concurso left join cuenta q on q.id = r.concurso and q.p = r.persona_id;
end $function$;

-- Compara con el back office cuántos códigos activos hay y cuántas personas tienen sus 250 puntos.
create or replace function ci__control(p_ind integer, p_niveles jsonb, p_con_250 integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- Dos cifras del back office que dicen si la lista de códigos está completa: cuántos asesores activos hay (la suma de «Niveles de línea descendente», sin la raíz)
-- y cuántas personas ya tienen sus 250 puntos en 13 períodos (Volume34 de la raíz en getdownlinevolumes).
-- p_niveles = {"10": asesores, "20": desarrolladores, "30": líderes, "40": líderes senior}. Lo que no se leyó va nulo y no se compara.
  with q as (select (ci__regla('desactivacion') ->> 'periodos')::int n, (ci__regla('desactivacion') ->> 'ppv')::int v),
  c as materialized (select x.persona_id id from ci__codigos(p_ind) x where x.vence >= p_ind),
  ped as materialized (select z.persona_id id, z.ind i, sum(z.puntos) a from q, ci__pedidos(p_ind - q.n + 1, p_ind) z where z.persona_id is not null and z.cuenta in ('segura', 'camino') group by 1, 2),
  ofi as materialized (select o.persona_id id, o.ind i, max(o.ppv) b from q, ci_volumen_oficial o where o.ind between p_ind - q.n + 1 and p_ind - 1 and o.ppv > 0 group by 1, 2),
  s as (select id, sum(greatest(coalesce(a, 0), coalesce(b, 0))) t from ped full join ofi using (id, i) group by 1),
  r as (select (select sum(x.value::int) from jsonb_each_text(p_niveles) x)::int bo,
               (select count(*) from c join eq_personas e on e.id = c.id where coalesce(length(e.codigo_asesor) between 4 and 7, false) or exists (select 1 from ci_ingresos i where i.persona_id = c.id))::int tab,
               (select count(*) from s join c using (id), q where s.t >= q.v)::int tab_250)
  select jsonb_build_object('codigos_back_office', r.bo, 'codigos_tablero', r.tab, 'con_250_back_office', p_con_250, 'con_250_tablero', r.tab_250,
                            'cuadra', coalesce(r.bo = r.tab, true) and coalesce(p_con_250 = r.tab_250, true)) from r
$function$;

-- Empiece Ya de todos los que lo tienen abierto o cerraron en el período.
create or replace function ci__empiece(p_ind integer, vol ci_t_vol[], p_todo boolean)
 RETURNS SETOF ci_t_ey
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with ed as materialized (
    select x ->> 'id' id, (x ->> 'desde')::date d, (x ->> 'hasta')::date h, (x ->> 'ventana')::int v, (x ->> 'excluye_desde')::date ex, x -> 'niveles' niv
      from jsonb_array_elements(ci__regla('empiece_ya')) x),
  a as materialized (select (valor #>> '{A,ppv}')::int ap, (valor #>> '{A,gpv}')::int ag, (valor #>> '{B,ppv}')::int bp, (valor #>> '{B,gpv}')::int bg from ci_reglas where id = 'ascenso_de'),
  ing as materialized (select * from ci__ingresos() i where i.ind between p_ind - 5 and p_ind),
  afi as materialized (select * from ci__afiliados(p_ind - 5, p_ind, p_todo)),
  r as materialized (
    select i.*, e.id ed, e.ex, e.niv, e.h < i.fecha sin_bases, i.ind + e.v - 1 fin
      from ing i cross join lateral (select * from ed where ed.d <= i.fecha order by (ed.h >= i.fecha) desc, ed.d desc limit 1) e),
  v as materialized (select * from unnest(vol)),
  g as materialized (select id, codigo, clave_nombre(nombre) k from ci__gente()),
  quien as materialized (select r.persona_id, r.ind, r.ex, periodo_inicio(r.ind) ini, g.codigo, g.k from r join g on g.id = r.persona_id),
  gano as materialized (select codigo, clave_nombre(nombre) k, fecha_calificacion f from eya_asesores),
  antes as materialized (
    select q.persona_id, q.ind from quien q join gano w on w.codigo = q.codigo where w.f < q.ini and (q.ex is null or w.f >= q.ex)
    union
    select q.persona_id, q.ind from quien q join gano w on w.k = q.k where w.f < q.ini and (q.ex is null or w.f >= q.ex)),
  paso as materialized (
    select r.persona_id, r.ind c, j.j, r.niv, s.ppv, s.gpv,
           (select count(*) from afi x where x.pat = r.persona_id and x.ind between r.ind and j.j)::int afil,
           s.titulo or (j.j > (select coalesce(max(o.ind), 0) from ci_oficial o) and (d.p >= a.ap and d.g >= a.ag or d.p >= a.bp and d.g >= a.bg)) asciende
      from r cross join a
      cross join lateral generate_series(r.ind, least(r.fin, p_ind)) j(j)
      cross join lateral (select coalesce(sum(v.ppv), 0)::int ppv, coalesce(sum(v.gpv), 0)::int gpv, coalesce(bool_or(v.rango > 0), false) titulo
                            from v where v.persona_id = r.persona_id and v.ind between r.ind and j.j) s
      cross join lateral (select coalesce(sum(v.ppv), 0) p, coalesce(sum(v.gpv), 0) g from v where v.persona_id = r.persona_id and v.ind between j.j - 1 and j.j) d),
  niv as materialized (
    select p.persona_id, p.c, p.j, p.ppv, p.gpv, p.asciende,
           coalesce((select max((n ->> 'n')::int) from jsonb_array_elements(p.niv) n
                      where p.ppv >= (n ->> 'ppv')::int and p.afil >= (n ->> 'afiliados')::int
                        and (not coalesce((n ->> 'asciende')::boolean, false) or p.asciende)
                        and (n ->> 'gpv' is null or p.gpv >= (n ->> 'gpv')::int or (coalesce((n ->> 'o_asciende')::boolean, false) and p.asciende))), 0) n
      from paso p)
  select r.persona_id, r.pat, r.ind, r.fin, r.ed, r.oficial, r.con_codigo, r.fecha, u.ppv, u.gpv,
         coalesce((select array_agg(x.persona_id order by x.fecha, x.persona_id) from afi x where x.pat = r.persona_id and x.ind between r.ind and least(r.fin, p_ind)), '{}'),
         u.asciende, z.nivel, z.antes, z.primero, z.nivel_en,
         exists (select 1 from antes b where b.persona_id = r.persona_id and b.ind = r.ind), r.sin_bases
    from r
    cross join lateral (select max(n.n) nivel, coalesce(max(n.n) filter (where n.j < p_ind), 0) antes, min(n.j) filter (where n.n > 0) primero,
                               (select min(m.j) from niv m where m.persona_id = r.persona_id and m.c = r.ind and m.n > 0
                                   and m.n = (select max(q.n) from niv q where q.persona_id = r.persona_id and q.c = r.ind)) nivel_en
                          from niv n where n.persona_id = r.persona_id and n.c = r.ind) z
    join niv u on u.persona_id = r.persona_id and u.c = r.ind and u.j = least(r.fin, p_ind)
$function$;

-- Empiece Ya de todos los que lo tienen abierto o cerraron en el período.
create or replace function ci__empiece(p_ind integer, vol ci_t_vol[])
 RETURNS SETOF ci_t_ey
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ select * from ci__empiece(p_ind, vol, false) $function$;

-- El tablero completo de un período, en un solo json. Es lo que lee la página y lo que se usa para armar los mensajes.
create or replace function ci__tablero(p_ind integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
declare
  v_hoy date := hoy_lima(); act int := periodo_indice(hoy_lima()); vivo int := ci__vivo(); abierto boolean := p_ind between ci__vivo() and periodo_indice(hoy_lima());
  ini date := periodo_inicio(p_ind); fin date := periodo_inicio(p_ind + 1) - 1; plazo int := coalesce((ci__regla('entrega') ->> 'dias')::int, 7);
  ve ci_t_vol[]; vh ci_t_vol[]; vt ci_t_vol[]; ee ci_t_ey[]; eh ci_t_ey[]; et ci_t_ey[]; ce ci_t_con[]; ch ci_t_con[]; ct ci_t_con[];
  yo uuid; r_av jsonb := ci__regla('avisos'); r_gr jsonb := ci__regla('grupos'); umbral int; cerca int;
  j_ped jsonb; j_rit jsonb; j_tot jsonb; j_nue jsonb; j_ey jsonb; j_con jsonb; j_asc jsonb; j_car jsonb; j_gru jsonb; j_via jsonb; j_des jsonb; j_rea jsonb; j_cob jsonb; j_ase jsonb; j_act jsonb; j_avi jsonb; j_arr jsonb; j_sub jsonb; j_fal jsonb; j_cod jsonb;
  res jsonb;
begin
  umbral := coalesce((r_av ->> 'gpv_para_ascenso')::int, 1250); cerca := coalesce((r_av ->> 'grupo_cerca')::int, 1000);
  select g.id into yo from ci__gente() g where g.raiz limit 1;
  select jsonb_object_agg(c.persona_id, jsonb_strip_nulls(jsonb_build_object('v', c.vence, 't', c.tiene, 'tt', case when c.tiene_todo <> c.tiene then c.tiene_todo end, 'u', c.ultima, 'r', case when c.oficial is null then true end))) into j_cod from ci__codigos(p_ind) c;

  -- puntos, Empiece Ya y concursos, en sus tres lecturas
  select array_agg(row(x.*)::ci_t_vol) into vh from ci__volumen(p_ind - 5, p_ind, false) x;
  vt := vh; ve := vh;
  if exists (select 1 from ci__pedidos(p_ind - 5, p_ind) p where p.cuenta = 'pendiente') then
    select array_agg(row(x.*)::ci_t_vol) into vt from ci__volumen(p_ind - 5, p_ind, true) x;
  end if;
  if exists (select 1 from ci__pedidos(p_ind - 5, p_ind) p where p.cuenta = 'camino') then
    select array_agg(row(x.*)::ci_t_vol) into ve from ci__volumen(p_ind - 5, p_ind, null) x;
  end if;
  select array_agg(row(x.*)::ci_t_ey) into eh from ci__empiece(p_ind, vh, false) x;
  select array_agg(row(x.*)::ci_t_ey) into et from ci__empiece(p_ind, vt, true) x;
  select array_agg(row(x.*)::ci_t_ey) into ee from ci__empiece(p_ind, ve, false) x;
  select array_agg(row(x.*)::ci_t_con) into ch from ci__concursos(p_ind, vh, eh, false) x;
  select array_agg(row(x.*)::ci_t_con) into ct from ci__concursos(p_ind, vt, et, true) x;
  ce := ch;
  if ve is distinct from vh then select array_agg(row(x.*)::ci_t_con) into ce from ci__concursos(p_ind, ve, ee, false) x; end if;

  -- pedidos del período y, si está abierto, los del anterior que faltan entregar
  with recursive p as materialized (select * from ci__pedidos(p_ind - case when abierto then 3 else 1 end, p_ind)),
  q as materialized (select p.* from p where p.ind = p_ind or (abierto and p.ind < p_ind and p.cuenta = 'camino')),
  g as materialized (select x.id, x.pat from ci__gente() x),
  arr as (                                                 -- quien vendió y todos los que están arriba: a ellos les suma
    select q.clave, q.persona_id a, 0 n from q where q.cuenta in ('pendiente', 'camino') and q.ind = p_ind
    union all
    select arr.clave, g.pat, arr.n + 1 from arr join g on g.id = arr.a where g.pat is not null and arr.n < 30),
  asct as materialized (select t.persona_id, t.ppv, t.gpv, greatest(t.f_ppv, t.f_gpv) ft, greatest(h.f_ppv, h.f_gpv) fh from ci__por_ascender(p_ind, vt) t left join ci__por_ascender(p_ind, vh) h on h.persona_id = t.persona_id),
  kt as materialized (select t.persona_id, t.gpv, t.ppv from ci__cargos(p_ind, vt) t join ci__cargos(p_ind, vh) h on h.persona_id = t.persona_id where t.califica and not h.califica),
  rut as materialized (select (valor #>> '{A,ppv}')::int rp, (valor #>> '{A,gpv}')::int rg from ci_reglas where id = 'ascenso_de'),
  niv as materialized (select x ->> 'id' ed, (n ->> 'n')::int n, (n ->> 'ppv')::int ppv from jsonb_array_elements(ci__regla('empiece_ya')) x, jsonb_array_elements(x -> 'niveles') n),
  sos as materialized (                                    -- qué meta se completa con ese pedido y se cae sin él
    select q.clave, jsonb_agg(z.j order by z.o) s from q cross join lateral (
      select 1 o, jsonb_build_object('t', 'ey', 'p', q.persona_id, 'n', max(niv.n)) j
        from unnest(case when q.cuenta = 'pendiente' then et else eh end) e join niv on niv.ed = e.edicion
       where e.persona_id = q.persona_id and not e.gano_antes and q.ind between e.cohorte and e.fin and e.ppv >= niv.ppv and e.ppv - q.puntos < niv.ppv and niv.n < 3 having max(niv.n) is not null
      union all
      select 2, jsonb_build_object('t', 'premio', 'p', c.persona_id, 'c', c.concurso)
        from unnest(case when q.cuenta = 'pendiente' then ct else ch end) c join ci_concursos k on k.id = c.concurso
       where c.persona_id = q.persona_id and c.motivo is null and k.requisitos ? 'ppv' and c.ppv >= (k.requisitos ->> 'ppv')::int and c.ppv - q.puntos < (k.requisitos ->> 'ppv')::int and q.ind = p_ind
      union all
      select 3, jsonb_build_object('t', 'ascenso', 'p', asct.persona_id)
        from arr join asct on asct.persona_id = arr.a cross join rut
       where arr.clave = q.clave and q.cuenta = 'pendiente' and asct.ft = 0 and coalesce(asct.fh, 1) > 0 and (asct.gpv - q.puntos < rg or (asct.persona_id = q.persona_id and asct.ppv - q.puntos < rp))
      union all
      select 4, jsonb_build_object('t', 'califica', 'p', kt.persona_id) from arr join kt on kt.persona_id = arr.a where arr.clave = q.clave and q.cuenta = 'pendiente') z
     where q.cuenta in ('pendiente', 'camino') group by q.clave)
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('k', q.clave, 'n', q.n_orden, 'r', q.registro, 'p', q.persona_id, 'ind', q.ind, 'io', q.ind_orden, 'f', q.fecha, 'pts', q.puntos, 'est', nullif(q.estimado, false),
           'e', q.estado, 'c', q.cuenta, 'm', nullif(q.marcado, false), 'cli', q.cliente, 'cre', q.credito, 'pro', nullif(q.propia, false), 'fu', q.fuente, 'sos', sos.s, 'of', case when q.cuenta = 'pendiente' then ci__dias_oficina((q.fecha + 1)::timestamp at time zone 'America/Lima') end,
           'nota', (select jsonb_build_object('t', m.nota, 'en', m.creado_en, 'id', m.id, 'e', m.estado) from ci_marcas m where m.clave = q.clave and m.anulado_en is null and (m.creado_en > coalesce(q.visto, '-infinity') or m.estado = q.estado) order by m.creado_en desc limit 1),
           'bo', (select jsonb_build_object('t', o.estado, 'en', o.leido_en, 'desp', o.despachado_el, 'ent', o.entregado_el, 'nota', o.nota, 'falta', case when o.suma is false then true end) from ci_ordenes o where o.n_orden = q.n_orden))) order by q.fecha desc, q.puntos desc),
         (select jsonb_object_agg(z.a, z.c) from (select arr.a, jsonb_agg(arr.clave) c from arr join q x on x.clave = arr.clave and x.cuenta = 'pendiente' where arr.a is not null group by 1) z)
    into j_ped, j_arr from q left join sos on sos.clave = q.clave;

  with p as materialized (select * from ci__pedidos(p_ind - 1, p_ind)),
  n as materialized (select * from ci__afiliados(p_ind - 1, p_ind, true)),
  d as (select least(13, greatest(0, v_hoy - ini)) d)
  select jsonb_build_object(
      'antes', (select jsonb_agg(coalesce((select sum(p.puntos) from p where p.ind = p_ind - 1 and p.cuenta in ('segura', 'camino') and p.fecha <= periodo_inicio(p_ind - 1) + g.i), 0) order by g.i) from generate_series(0, 13) g(i)),
      'hoy', (select jsonb_agg(coalesce((select sum(p.puntos) from p where p.ind = p_ind and p.cuenta in ('segura', 'camino') and p.fecha <= ini + g.i), 0) order by g.i) from d, generate_series(0, d.d) g(i)),
      'todo', (select jsonb_agg(coalesce((select sum(p.puntos) from p where p.ind = p_ind and p.cuenta <> 'no' and p.fecha <= ini + g.i), 0) order by g.i) from d, generate_series(0, d.d) g(i))),
    jsonb_build_object(
      'entregado', coalesce((select sum(p.puntos) from p where p.ind = p_ind and p.cuenta = 'segura'), 0), 'camino', coalesce((select sum(p.puntos) from p where p.ind = p_ind and p.cuenta = 'camino'), 0),
      'pendiente', coalesce((select sum(p.puntos) from p where p.ind = p_ind and p.cuenta = 'pendiente'), 0), 'caido', coalesce((select sum(p.puntos) from p where p.ind = p_ind and p.cuenta = 'no'), 0),
      'aprobado', coalesce((select sum(p.puntos) from p where p.ind = p_ind and p.estado = 'aprobado'), 0),
      'n_entregado', (select count(*) from p where p.ind = p_ind and p.cuenta = 'segura'), 'n_camino', (select count(*) from p where p.ind = p_ind and p.cuenta = 'camino'),
      'n_pendiente', (select count(*) from p where p.ind = p_ind and p.cuenta = 'pendiente'), 'n_caido', (select count(*) from p where p.ind = p_ind and p.cuenta = 'no'),
      'antes', coalesce((select sum(p.puntos) from p where p.ind = p_ind - 1 and p.cuenta in ('segura', 'camino')), 0),
      'antes_igual', coalesce((select sum(p.puntos) from p, d where p.ind = p_ind - 1 and p.cuenta in ('segura', 'camino') and p.fecha <= periodo_inicio(p_ind - 1) + d.d), 0),
      'nuevos', (select count(*) from n where n.ind = p_ind), 'sin_codigo', (select count(*) from n where n.ind = p_ind and not n.confirmado),
      'antes_nuevos', (select count(*) from n where n.ind = p_ind - 1),
      'vendieron', (select count(distinct p.persona_id) from p where p.ind = p_ind and p.cuenta <> 'no'), 'antes_vendieron', (select count(distinct p.persona_id) from p where p.ind = p_ind - 1 and p.cuenta in ('segura', 'camino')))
    into j_rit, j_tot;

  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', n.persona_id, 'pat', n.pat, 'f', n.fecha, 'ok', n.confirmado, 'of', case when not n.confirmado then ci__dias_oficina((n.fecha + 1)::timestamp at time zone 'America/Lima') end)) order by n.fecha desc, n.persona_id) into j_nue from ci__afiliados(p_ind, p_ind, true) n;

  -- Empiece Ya con la ventana abierta en este período
  with h as materialized (select * from unnest(eh)), t as materialized (select * from unnest(et)), f as materialized (select * from unnest(ee))
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', h.persona_id, 'pat', h.pat, 'coh', h.cohorte, 'fin', h.fin, 'hasta', periodo_inicio(h.fin + 1) - 1, 'ed', h.edicion, 'sin_bases', nullif(h.sin_bases, false),
           'gano_antes', nullif(h.gano_antes, false), 'sin_codigo', nullif(not coalesce(a.confirmado, true), false), 'firme', f.nivel, 'n', h.nivel, 'n_antes', h.nivel_antes, 'en', h.nivel_en,
           'hoy', jsonb_build_object('ppv', h.ppv, 'gpv', h.gpv, 'af', to_jsonb(h.afiliados), 'asc', h.asciende, 'f', ci__faltas(row(h.*)::ci_t_ey)),
           'todo', case when (t.ppv, t.gpv, t.afiliados) is distinct from (h.ppv, h.gpv, h.afiliados) then jsonb_build_object('ppv', t.ppv, 'gpv', t.gpv, 'af', to_jsonb(t.afiliados), 'n', t.nivel, 'f', ci__faltas(row(t.*)::ci_t_ey)) end))
           order by h.fin, h.nivel desc, t.ppv + 500 * cardinality(t.afiliados) desc, h.persona_id)
    into j_ey
    from h join t on t.persona_id = h.persona_id and t.cohorte = h.cohorte join f on f.persona_id = h.persona_id and f.cohorte = h.cohorte
    left join ci__afiliados(p_ind - 5, p_ind, true) a on a.persona_id = h.persona_id and a.ind = h.cohorte
   where h.fin >= p_ind;

  -- lo que se ganó en los dos últimos períodos y depende de un pedido sin entregar
  with h as materialized (select * from unnest(eh)), f as materialized (select * from unnest(ee))
  select jsonb_agg(jsonb_build_object('p', h.persona_id, 'n', h.nivel, 'firme', f.nivel, 'en', h.nivel_en, 'hasta', periodo_inicio(h.nivel_en + 1) - 1 + plazo) order by h.persona_id)
    into j_ase from h join f on f.persona_id = h.persona_id and f.cohorte = h.cohorte
   where h.nivel > f.nivel and not h.gano_antes and h.nivel_en >= p_ind - 1;

  -- concursos vigentes, con quien ya cumple y quien lleva algo
  with h as materialized (select * from unnest(ch)), t as materialized (select * from unnest(ct)), f as materialized (select * from unnest(ce)),
  u as materialized (
    select t.concurso, t.persona_id, coalesce(h.cumple, false) ok, t.cumple ok_todo, coalesce(f.cumple, false) firme, t.motivo, t.parte, coalesce(h.cerca, false) or t.cerca cerca,
           case when h.concurso is not null then ci__concurso_json(row(h.*)::ci_t_con) end jh, ci__concurso_json(row(t.*)::ci_t_con) jt
      from t left join h on h.concurso = t.concurso and h.persona_id = t.persona_id left join f on f.concurso = t.concurso and f.persona_id = t.persona_id),
  w as materialized (
    select u.*, row_number() over (partition by u.concurso order by u.ok desc, u.ok_todo desc, u.motivo is not null, u.parte desc, u.persona_id) pos from u where u.ok or u.ok_todo or u.parte >= 0.05)
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', k.id, 'programa', k.programa, 'cat', k.categoria, 'nivel', k.nivel, 'premio', k.premio, 'corto', k.premio_corto, 'regla', k.regla, 'desde', k.desde, 'hasta', k.hasta,
           'ini', periodo_indice(k.desde), 'fin', periodo_indice(k.hasta), 'computo', k.computo, 'pide', k.requisitos, 'duplica', k.duplica_ey, 'grupo', k.grupo, 'orden', k.orden, 'valor', k.valor, 'fuente', k.fuente, 'nota', k.nota,
           'filas', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', w.persona_id, 'ok', w.ok, 'ok_todo', w.ok_todo, 'firme', w.firme, 'motivo', w.motivo, 'cerca', nullif(w.cerca, false), 'hoy', w.jh,
                       'todo', case when w.jt is distinct from w.jh then w.jt end)) order by w.pos) from w where w.concurso = k.id and w.pos <= 40)))
           order by k.hasta, k.desde desc, k.programa, k.categoria desc, k.orden, k.id)
    into j_con from ci_concursos k where k.activo and p_ind between periodo_indice(k.desde) and periodo_indice(k.hasta);

  -- ascensos a Desarrollador de Equipo
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', t.persona_id, 'antes', jsonb_build_object('ppv', t.antes_ppv, 'gpv', t.antes_gpv),
           'hoy', jsonb_build_object('ppv', coalesce(h.ppv, 0), 'gpv', coalesce(h.gpv, 0), 'ruta', coalesce(h.ruta, 'A'), 'f', case when h.persona_id is null then ci__regla('ascenso_de') -> 'A' else jsonb_build_object('ppv', h.f_ppv, 'gpv', h.f_gpv) end),
           'todo', case when (t.ppv, t.gpv) is distinct from (h.ppv, h.gpv) then jsonb_build_object('ppv', t.ppv, 'gpv', t.gpv, 'ruta', t.ruta, 'f', jsonb_build_object('ppv', t.f_ppv, 'gpv', t.f_gpv)) end,
           'en_ey', (select true from unnest(eh) e where e.persona_id = t.persona_id and not e.gano_antes and e.fin >= p_ind and e.nivel = 0 limit 1)))
           order by greatest(t.f_ppv, t.f_gpv), t.persona_id)
    into j_asc from ci__por_ascender(p_ind, vt) t left join ci__por_ascender(p_ind, vh) h on h.persona_id = t.persona_id;

  -- cargos y grupos de quienes ya tienen título
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', h.persona_id, 't', h.titulo, 'ok', h.califica, 'gracia', nullif(h.gracia, false), 'ppv', h.ppv, 'gpv', h.gpv, 'antes', jsonb_build_object('ppv', h.antes_ppv, 'gpv', h.antes_gpv),
           'f', jsonb_build_object('ppv', h.f_ppv, 'gpv', h.f_gpv), 'sin', nullif(h.sin_calificar, 0), 'mocion', nullif(h.mocion, false), 'promedia', nullif(h.promedia, false),
           'todo', case when (t.ppv, t.gpv) is distinct from (h.ppv, h.gpv) then jsonb_build_object('ok', t.califica, 'ppv', t.ppv, 'gpv', t.gpv, 'f', jsonb_build_object('ppv', t.f_ppv, 'gpv', t.f_gpv)) end))
           order by h.titulo desc, h.persona_id)
    into j_car from ci__cargos(p_ind, vh) h join ci__cargos(p_ind, vt) t on t.persona_id = h.persona_id;

  with g as materialized (select * from ci__grupos(p_ind, vh)), gt as materialized (select * from ci__grupos(p_ind, vt)),
  l as materialized (select g.lider, g.linea, min(g.puntos) m, bool_or(g.tipo = 'califica' or g.f_ppv + g.f_gpv = 0) ok,
             jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', g.persona_id, 'tipo', g.tipo, 'f', jsonb_build_object('ppv', g.f_ppv, 'gpv', g.f_gpv),
               'ft', (select jsonb_build_object('tipo', x.tipo, 'ppv', x.f_ppv, 'gpv', x.f_gpv) from gt x where x.lider = g.lider and x.linea = g.linea and x.persona_id = g.persona_id and (x.f_ppv, x.f_gpv) is distinct from (g.f_ppv, g.f_gpv)))) order by g.orden) filter (where g.orden <= 3) c
      from g group by 1, 2)
  select jsonb_agg(jsonb_build_object('p', z.lider, 't', z.t, 'a', case when z.lider = yo then null else z.t + 1 end, 'pide', z.pide, 'ok', z.ok, 'ok_todo', (select count(distinct x.linea) from gt x where x.lider = z.lider and (x.tipo = 'califica' or x.f_ppv + x.f_gpv = 0)), 'lineas', z.l) order by z.t desc, z.lider)
    into j_gru
    from (select l.lider, ci__titulo(l.lider, p_ind) t, (r_gr ->> ((ci__titulo(l.lider, p_ind) + 1)::text))::int pide, count(*) filter (where l.ok) ok,
                 jsonb_agg(jsonb_build_object('linea', l.linea, 'ok', l.ok, 'caminos', l.c) order by l.ok desc, l.m, l.linea) l
            from l group by l.lider) z;

  select jsonb_agg(to_jsonb(v) - 'persona_id' || jsonb_build_object('p', v.persona_id, 'hasta', periodo_inicio(v.hasta_ind + 1) - 1) order by v.hasta_ind, v.persona_id) into j_via from ci__viajes(p_ind, vh, eh) v;

  -- por desactivarse, para volver a afiliar y quien necesita puntos propios para cobrar lo de su grupo
  select jsonb_build_object('total', count(*), 'callar', count(*) filter (where d.ultimo_gpv is null or p_ind - 1 - d.ultimo_gpv >= 6),
           'avisar', coalesce(jsonb_agg(jsonb_build_object('p', d.persona_id, 'ultimo', d.ultimo_gpv, 'ppv', coalesce(h.ppv, 0), 'ppv_todo', coalesce(t.ppv, 0), 'tiene', (j_cod #>> array[d.persona_id::text, 't'])::int, 'falta', greatest(0, (ci__regla('desactivacion') ->> 'ppv')::int - coalesce((j_cod #>> array[d.persona_id::text, 't'])::int, h.ppv, 0)), 'gano_ey', d.gano_ey)
              order by d.ultimo_gpv desc, d.persona_id) filter (where p_ind - 1 - d.ultimo_gpv < 6), '[]'))
    into j_des from ci_desactivar d left join unnest(vh) h on h.persona_id = d.persona_id and h.ind = p_ind left join unnest(vt) t on t.persona_id = d.persona_id and t.ind = p_ind where d.ind = p_ind;
  select jsonb_agg(jsonb_build_object('p', b.persona_id, 'pat', g.pat, 'gano_ey', d.gano_ey) order by g.pat, b.persona_id) into j_rea
    from ci__bajas() b join ci__gente() g on g.id = b.persona_id left join ci_desactivar d on d.persona_id = b.persona_id and d.ind = b.ind where b.ind = p_ind - 1;
  select jsonb_agg(jsonb_build_object('p', t.persona_id, 'ppv', coalesce(h.ppv, 0), 'ppv_todo', t.ppv, 'gpv', coalesce(h.gpv, 0), 'gpv_todo', t.gpv, 'falta', z.f) order by t.gpv desc) into j_cob
    from unnest(vt) t left join unnest(vh) h on h.persona_id = t.persona_id and h.ind = p_ind left join unnest(vh) a on a.persona_id = t.persona_id and a.ind = p_ind - 1
    cross join lateral (select (ci__regla('bonos_gpv') ->> 'minimo')::int m) m
    cross join lateral (select greatest(0, case when coalesce(a.ppv, 0) > m.m then 2 * m.m - a.ppv - t.ppv else m.m - t.ppv end) f) z
   where t.ind = p_ind and t.gpv > t.ppv and z.f > 0 and t.persona_id <> yo;

  select jsonb_object_agg(z.persona_id, z.j) into j_avi from (
    select distinct on (a.persona_id) a.persona_id, jsonb_build_object('en', a.momento, 'tema', a.tema, 'canal', a.canal, 'id', a.id, 'veces', count(*) over (partition by a.persona_id)) j
      from ci_avisos a where a.ind between p_ind and case when abierto then act else p_ind end and a.anulado_en is null order by a.persona_id, a.momento desc) z;

  -- ascensos que ya se dieron: los anotados en el período que se mira y los que salen del cálculo y todavía no están anotados
  with i as (select case when abierto then p_ind - 1 else p_ind end i),
  s as (
    select a.persona_id p, 1 a from i cross join lateral ci__por_ascender(i.i, vh) a where a.f_ppv = 0 and a.f_gpv = 0
    union all
    select w.lider, ci__titulo(w.lider, i.i) + 1
      from i cross join lateral (select q.lider, count(*) filter (where q.ok) n from (select y.lider, y.linea, bool_or(y.tipo = 'califica' or y.f_ppv + y.f_gpv = 0) ok from ci__grupos(i.i, vh) y group by 1, 2) q group by 1) w
     where w.lider <> yo and w.n >= coalesce((r_gr ->> ((ci__titulo(w.lider, i.i) + 1)::text))::int, 99)
       and exists (select 1 from unnest(vh) v where v.persona_id = w.lider and v.ind = i.i and v.ppv >= 50)
       and not exists (select 1 from ci_titulos t where t.persona_id = w.lider and t.desde_ind = i.i))
  select jsonb_agg(z.j order by z.j ->> 'p') into j_sub from (
    select jsonb_build_object('p', t.persona_id, 'a', t.titulo) j from ci_titulos t where not abierto and t.desde_ind = p_ind and t.titulo > ci__titulo(t.persona_id, p_ind - 1)
    union all
    select jsonb_build_object('p', s.p, 'a', s.a, 'por_anotar', true) from s) z;

  -- lo que falta cargar para que el tablero esté completo
  if abierto then
    select jsonb_agg(z.j) into j_fal from (
      select jsonb_build_object('t', 'cierre', 'ind', p_ind - 1) j where v_hoy > ini and not exists (select 1 from ci_oficial o where o.ind = p_ind - 1)
      union all
      select jsonb_build_object('t', 'concursos', 'ind', p_ind) where not exists (select 1 from ci_concursos k where k.activo and k.computo <> 'viaje' and p_ind between periodo_indice(k.desde) and periodo_indice(k.hasta))
      union all
      select jsonb_build_object('t', 'bases', 'ind', p_ind) where exists (select 1 from unnest(eh) e where e.sin_bases)
      union all
      select jsonb_build_object('t', 'ventas', 'hasta', ci__regla('ventas') ->> 'vigente_hasta') where (ci__regla('ventas') ->> 'vigente_hasta')::date < v_hoy
      union all
      select jsonb_build_object('t', 'patrocinador', 'quienes', jsonb_agg(g.id order by g.nombre)) from ci__gente() g where not g.raiz and g.pat is null and (j_cod #>> array[g.id::text, 'v'])::int >= p_ind having count(*) > 0
      union all
      select jsonb_build_object('t', 'ascensos', 'quienes', jsonb_agg(x -> 'p')) from jsonb_array_elements(coalesce(j_sub, '[]')) x where x ? 'por_anotar' having count(*) > 0) z;
  end if;

  -- dónde actuar. g: 1 se puede perder, 2 se cierra con el período, 3 sigue abierto después
  if abierto then
    with x as (
      select 'ey' t, (e ->> 'p')::uuid p, case when (e ->> 'fin')::int = p_ind then 2 else 3 end g, ci__esfuerzo(f.f) + case when (e ->> 'n')::int > 0 then 1 else 0 end esf, (e ->> 'hasta')::date hasta,
             jsonb_build_object('n', (f.f ->> 'n')::int, 'f', f.f - 'n', 'ft', case when e ? 'todo' then f.ft - 'n' end, 'nt', case when e ? 'todo' then (f.ft ->> 'n')::int end, 'ppv', e #> '{hoy,ppv}', 'af', jsonb_array_length(e #> '{hoy,af}'), 'ed', e ->> 'ed', 'tiene', (e ->> 'n')::int) d
        from jsonb_array_elements(coalesce(j_ey, '[]')) e cross join lateral (select e #> '{hoy,f,0}' f, e #> '{todo,f,0}' ft) f
       where not e ? 'gano_antes' and f.f is not null and ((e #>> '{hoy,ppv}')::int > 0 or jsonb_array_length(e #> '{hoy,af}') > 0 or e ? 'todo')
      union all
      select 'ey_cero', null, 2, 90, (e ->> 'hasta')::date, jsonb_build_object('quienes', jsonb_agg(e -> 'p'), 'f', (array_agg(e #> '{hoy,f,0}'))[1] - 'n', 'ed', min(e ->> 'ed'))
        from jsonb_array_elements(coalesce(j_ey, '[]')) e
       where not e ? 'gano_antes' and (e ->> 'fin')::int = p_ind and (e #>> '{hoy,ppv}')::int = 0 and jsonb_array_length(e #> '{hoy,af}') = 0 and not e ? 'todo' group by 5
      union all
      select 'ascenso', (a ->> 'p')::uuid, case when (a #>> '{antes,gpv}')::int > 0 then 2 else 3 end, ci__esfuerzo(a #> '{hoy,f}'), fin,
             jsonb_build_object('f', a #> '{hoy,f}', 'ft', a #> '{todo,f}', 'gpv', a #> '{hoy,gpv}', 'ppv', a #> '{hoy,ppv}', 'antes', a -> 'antes', 'ped', case when a ? 'todo' then j_arr -> (a ->> 'p') end,
               'arrastra', (select jsonb_agg(u -> 'p') from jsonb_array_elements(j_gru) u where (u ->> 't')::int = 1 and (u ->> 'ok')::int = 0 and u #>> '{lineas,0,caminos,0,p}' = a ->> 'p'))
        from jsonb_array_elements(coalesce(j_asc, '[]')) a
       where not a ? 'en_ey' and ((a #>> '{hoy,gpv}')::int >= umbral or (a #>> '{todo,gpv}')::int >= umbral)
      union all
      select case when c ? 'gracia' then 'gracia' else 'cargo' end, (c ->> 'p')::uuid, 1, ci__esfuerzo(c -> 'f'), fin,
             jsonb_build_object('f', c -> 'f', 'ft', c #> '{todo,f}', 'sin', c -> 'sin', 't', c -> 't', 'mocion', c -> 'mocion', 'antes', c -> 'antes', 'promedia', c -> 'promedia', 'ped', case when c ? 'todo' then j_arr -> (c ->> 'p') end)
        from jsonb_array_elements(coalesce(j_car, '[]')) c
       where not (c ->> 'ok')::boolean and (c ? 'gracia' or (c ->> 't')::int = 1 and coalesce((c ->> 'sin')::int, 0) = (ci__regla('cargo_de') ->> 'avisar_desde')::int)
      union all
      select 'lider', (u ->> 'p')::uuid, 2, z.s + 3.5 * greatest(0, (u ->> 'pide')::int - (u ->> 'ok')::int - z.n), fin, jsonb_build_object('a', u -> 'a', 'pide', u -> 'pide', 'ok', u -> 'ok', 'lineas', z.l)
        from jsonb_array_elements(coalesce(j_gru, '[]')) u cross join lateral (
          select sum(ci__esfuerzo(l #> '{caminos,0,f}')) s, jsonb_agg(l) l, min(ci__esfuerzo(l #> '{caminos,0,f}')) m, count(*) n
            from (select l from jsonb_array_elements(u -> 'lineas') with ordinality o(l, i) where not (l ->> 'ok')::boolean order by i limit greatest(0, (u ->> 'pide')::int - (u ->> 'ok')::int)) q) z
       where (u ->> 'p')::uuid <> yo and (u ->> 't')::int in (2, 3) and z.n >= 1 and ((u ->> 't')::int = 3 or z.m * 1000 <= cerca)
      union all
      select 'desactivar', (d ->> 'p')::uuid, 1, (d ->> 'falta')::numeric / 1000, fin, jsonb_build_object('f', jsonb_build_object('ppv', d -> 'falta'), 'ultimo', d -> 'ultimo', 'tiene', nullif((d ->> 'tiene')::int, 0))
        from jsonb_array_elements(j_des -> 'avisar') d where (d ->> 'falta')::int > 0
      union all
      select 'premio', p, case when f = p_ind then 2 else 3 end, esf, hasta, d from (
        select distinct on (z.p, z.gr) z.* from (
          select (w ->> 'p')::uuid p, coalesce(k ->> 'grupo', k ->> 'id') gr, (k ->> 'fin')::int f, (k ->> 'hasta')::date hasta, (k ->> 'orden')::int o, ci__esfuerzo(coalesce(w -> 'hoy', w -> 'todo') -> 'f') esf,
                 jsonb_build_object('c', k -> 'id', 'f', coalesce(w #> '{hoy,f}', w #> '{todo,f}'), 'ft', w #> '{todo,f}', 'hoy', w -> 'hoy', 'todo', w -> 'todo') d
            from jsonb_array_elements(coalesce(j_con, '[]')) k cross join jsonb_array_elements(coalesce(k -> 'filas', '[]')) w
           where not w ? 'motivo' and not (w ->> 'ok')::boolean and k ->> 'computo' <> 'viaje' and not (k -> 'pide') ? 'asciende_a' and not (k -> 'pide') ? 'ganadoras' and coalesce(w #> '{hoy,f}', w #> '{todo,f}') <> '{}'::jsonb
             and ((w ->> 'cerca')::boolean or greatest((w #>> '{hoy,parte}')::numeric, (w #>> '{todo,parte}')::numeric) >= 0.4)) z
         order by z.p, z.gr, z.o) y
      union all
      select 'viaje', (v ->> 'p')::uuid, case when (v ->> 'ey_hasta')::date <= fin then 2 else 3 end, 50 + (v ->> 'pide')::int - jsonb_array_length(v -> 'lleva'), (v ->> 'ey_hasta')::date, v - 'p' from jsonb_array_elements(coalesce(j_via, '[]')) v where (v ->> 'posible')::boolean
      union all
      select 'pedido', (q ->> 'p')::uuid, 1, case q ->> 'e' when 'observado' then 0 when 'rebotado' then 0.01 when 'despachado' then 0.02 when 'registrado' then 0.04 else 0.05 end + case when q ? 'sos' then 0 else 0.1 end,
             case when (q ->> 'ind')::int < p_ind then periodo_inicio((q ->> 'ind')::int + 1) - 1 + plazo else fin end, q
        from jsonb_array_elements(coalesce(j_ped, '[]')) q
       where (q ->> 'e') in ('observado', 'rebotado') or ((q ->> 'ind')::int < p_ind and q ->> 'c' = 'camino') or ((q ->> 'e') in ('registrado', 'evaluacion') and (q ->> 'of')::int > 0)
      union all
      select 'codigo', (n ->> 'p')::uuid, 1, case when (n ->> 'of')::int > 0 then 0.03 else 9 end, fin, jsonb_build_object('pat', n -> 'pat', 'desde', n -> 'f', 'of', n -> 'of') from jsonb_array_elements(coalesce(j_nue, '[]')) n where not (n ->> 'ok')::boolean)
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('t', x.t, 'p', x.p, 'g', x.g, 'esf', round(x.esf, 2), 'hasta', x.hasta, 'd', x.d)) order by x.g, x.esf, x.hasta, x.t, x.p) into j_act from x;
  end if;

  res := jsonb_build_object('ind', p_ind, 'actual', act, 'vivo', vivo, 'hoy', v_hoy, 'generado', now(), 'yo', yo, 'oficina', ci__oficina(),
    'periodo', jsonb_build_object('ind', p_ind, 'n', periodo_numero(p_ind), 'anio', 2026 + p_ind / 26, 'desde', ini, 'hasta', fin, 'abierto', abierto, 'dia', case when abierto then v_hoy - ini + 1 end, 'quedan', case when abierto then fin - v_hoy end, 'entrega', fin + plazo, 'corte', to_char(cierre_real(p_ind) at time zone 'America/Lima', 'YYYY-MM-DD"T"HH24:MI'), 'extra', abierto and p_ind < act),
    'periodos', (select jsonb_agg(jsonb_build_object('ind', i, 'n', periodo_numero(i), 'desde', periodo_inicio(i), 'hasta', periodo_inicio(i + 1) - 1) order by i desc) from generate_series(23, act) i),
    'lecturas', (select jsonb_object_agg(z.que, jsonb_strip_nulls(jsonb_build_object('en', z.leido_en, 'ind', z.ind, 'ppv', z.ppv, 'gpv', z.gpv, 'tov', z.tov, 'nuevos', z.nuevos))) from (select distinct on (l.que) l.* from ci_lecturas l order by l.que, l.ind = p_ind desc nulls last, l.leido_en desc) z),
    'oficial', (select to_jsonb(o) from ci_oficial o where o.ind = p_ind), 'oficial_antes', (select to_jsonb(o) from ci_oficial o where o.ind = p_ind - 1),
    'totales', j_tot, 'ritmo', j_rit, 'pedidos', coalesce(j_ped, '[]'), 'nuevos', coalesce(j_nue, '[]'), 'empiece', coalesce(j_ey, '[]'), 'asegurar', coalesce(j_ase, '[]'), 'concursos', coalesce(j_con, '[]'),
    'ascensos', coalesce(j_asc, '[]'), 'cargos', coalesce(j_car, '[]'), 'grupos', coalesce(j_gru, '[]'), 'viajes', coalesce(j_via, '[]'), 'desactivar', j_des, 'reafiliar', coalesce(j_rea, '[]'), 'subieron', coalesce(j_sub, '[]'), 'por_cargar', coalesce(j_fal, '[]'),
    'cobrar', coalesce(j_cob, '[]'), 'actuar', coalesce(j_act, '[]'), 'avisos', coalesce(j_avi, '{}'),
    'reglas', (select jsonb_object_agg(r.id, r.valor) from ci_reglas r where r.id <> 'empiece_ya') || jsonb_build_object('ediciones', (select jsonb_object_agg(x ->> 'id', x - 'id') from jsonb_array_elements(ci__regla('empiece_ya')) x)));

  -- todas las personas, para poder contestar por cualquiera; de las que salen en algún lado, además, a quién se le dice lo suyo y su volumen
  return res || jsonb_build_object('personas', (
    with recursive g as materialized (select * from ci__gente()),
    m as materialized (select distinct (x #>> '{}')::uuid id from jsonb_path_query(res, 'strict $.**') x where jsonb_typeof(x) = 'string' and x #>> '{}' ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          union select k::uuid from jsonb_object_keys(res -> 'avisos') k),
    s as (select g.id, g.pat from g where g.id in (select m.id from m) union select g.id, g.pat from s join g on g.id = s.pat),
    lleva as materialized (select g.id, coalesce(c.mensaje, true) and not g.raiz si, c.avisar_a from g left join ci_personas c on c.persona_id = g.id),
    va as (
      select s.id, s.id a, 0 n from s
      union all
      select va.id, coalesce(l.avisar_a, g.pat), va.n + 1 from va join lleva l on l.id = va.a join g on g.id = va.a where not l.si and va.n < 15 and coalesce(l.avisar_a, g.pat) is not null),
    dest as materialized (select distinct on (va.id) va.id, va.a from va order by va.id, va.n desc),
    vol as materialized (
      select coalesce(h.persona_id, t.persona_id) id, coalesce(h.ind, t.ind) ind, h.ppv, h.gpv, h.tov, t.ppv tp, t.gpv tg, t.tov tt from unnest(vh) h full join unnest(vt) t on t.persona_id = h.persona_id and t.ind = h.ind),
    hist as materialized (select z.persona_id id, jsonb_object_agg(z.ind, z.p) h from (select q.persona_id, q.ind, sum(q.puntos)::int p from ci__pedidos(p_ind - 13, p_ind) q where q.persona_id is not null and q.cuenta in ('segura', 'camino') group by 1, 2) z group by 1),
    mio as materialized (select x.persona_id id from ci__mios(p_ind) x),
    ing as materialized (select distinct on (i.persona_id) i.persona_id id, i.fecha from ci_ingresos i order by i.persona_id, i.ind desc),
    gano as materialized (select w.codigo, max(w.fecha_calificacion) f from eya_asesores w group by 1),
    eyn as materialized (select distinct on (e.persona_id) e.persona_id id, jsonb_build_object('n', e.nivel, 'en', e.nivel_en) j from unnest(eh) e where e.nivel > 0 and not e.gano_antes order by e.persona_id, e.cohorte desc),
    ug as materialized (select x.persona_id id, max(x.ind) i from unnest(vh) x where x.gpv > 0 group by 1),
    act as materialized (select g.id, g.pat from g where not g.raiz and (j_cod #>> array[g.id::text, 'v'])::int >= p_ind),
    sobre as (select act.id, act.pat p, 1 n from act union all select o.id, g.pat, o.n + 1 from sobre o join g on g.id = o.p where o.n < 30),
    eq as materialized (select o.p id, count(*)::int n from sobre o where o.p is not null group by 1)
    select jsonb_object_agg(g.id, jsonb_strip_nulls(jsonb_build_object('nombre', g.nombre, 'cod', g.codigo, 'cel', nullif(g.celular, ''), 'pat', g.pat, 't', nullif(ci__titulo(g.id, p_ind), 0), 'yo', nullif(g.raiz, false),
             'ing', coalesce(ing.fecha, g.ingreso), 'c', j_cod -> g.id::text, 'mio', case when mio.id is not null then true end, 'g', ug.i, 'eq', eq.n, 'h', hist.h, 'ey', gano.f, 'eyn', eyn.j,
             'llaman', c.llaman, 'nombrar', c.nombrar, 'trato', c.trato, 'gen', c.genero, 'saludo', c.saludo, 'despedida', c.despedida, 'va_a', case when d.a <> s.id then d.a end, 'mueve', c.mueve_equipo, 'nota', c.nota,
             'vol', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('ind', v.ind, 'ppv', coalesce(v.ppv, 0), 'gpv', coalesce(v.gpv, 0), 'tov', coalesce(v.tov, 0),
                       'todo', case when (coalesce(v.ppv, 0), coalesce(v.gpv, 0), coalesce(v.tov, 0)) is distinct from (coalesce(v.tp, 0), coalesce(v.tg, 0), coalesce(v.tt, 0)) then jsonb_build_object('ppv', v.tp, 'gpv', v.tg, 'tov', v.tt) end)) order by v.ind desc)
                       from vol v where v.id = s.id and coalesce(v.tt, v.tov, 0) > 0))))
      from g left join s on s.id = g.id left join ci_personas c on c.persona_id = g.id left join dest d on d.id = s.id left join ing on ing.id = g.id left join mio on mio.id = g.id left join ug on ug.id = g.id
      left join eq on eq.id = g.id left join hist on hist.id = g.id left join gano on gano.codigo = g.codigo left join eyn on eyn.id = g.id));
end $function$;

-- El tablero en filas: una por persona y meta, con lo que tiene, lo que le falta y a quién decírselo. De aquí salen los mensajes y la respuesta del chat.
create or replace function ci__brecha(p_ind integer DEFAULT NULL::integer, p_persona text DEFAULT ''::text, p_tema text DEFAULT ''::text)
 RETURNS TABLE(orden integer, bloque text, persona text, tema text, vence date, tiene text, falta text, con_lo_pendiente text, gana text, detalle text, se_le_dice_a text, trato text, celular text, ultimo_mensaje date)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with t as materialized (select ci__tablero(coalesce(p_ind, ci__vivo())) j),
  a as materialized (
    select x.n::int n, x.a, x.a -> 'd' d, x.a ->> 't' t, (t.j -> 'personas') ps, t.j from t cross join lateral jsonb_array_elements(t.j -> 'actuar') with ordinality x(a, n)),
  z as (
    select a.*, a.ps -> (a.a ->> 'p') p, coalesce(a.ps #>> array[a.a ->> 'p', 'va_a'], a.a ->> 'p') di from a),
  f as (                                                   -- una meta pendiente, en palabras
    select z.n, k.k, nullif(concat_ws(' y ', case when (k.f ->> 'gpv')::int > 0 then to_char((k.f ->> 'gpv')::int, 'FM999,999') || ' puntos de grupo' || case when (k.f ->> 'ppv')::int > 0 then ' (mínimo ' || to_char((k.f ->> 'ppv')::int, 'FM999,999') || ' propios)' else '' end
             when (k.f ->> 'ppv')::int > 0 then to_char((k.f ->> 'ppv')::int, 'FM999,999') || ' puntos en ventas personales' end,
           case when (k.f ->> 'af')::int > 0 then (k.f ->> 'af') || case when (k.f ->> 'af')::int = 1 then ' afiliado' else ' afiliados' end end, case when (k.f ->> 'ey')::int > 0 then (k.f ->> 'ey') || ' Empiece Ya' end,
           case when (k.f ->> 'asc')::boolean then 'ascender a Desarrollador de Equipo' end), '') s
      from z cross join lateral (values ('f', z.d -> 'f'), ('ft', z.d -> 'ft')) k(k, f) where k.f is not null)
  select z.n, case z.a ->> 'g' when '1' then 'se puede perder' when '2' then 'se cierra este período' else 'sigue abierto después' end,
         coalesce(z.p ->> 'nombre', (select string_agg(z.ps #>> array[q #>> '{}', 'nombre'], ', ') from jsonb_array_elements(z.d -> 'quienes') q), initcap(z.d ->> 'cli')),
         case z.t when 'ey' then 'Empiece Ya nivel ' || (z.d ->> 'n') when 'ey_cero' then 'Empiece Ya, en cero' when 'ascenso' then 'ascenso a Desarrollador de Equipo' when 'gracia' then 'período de gracia'
           when 'cargo' then 'tercer período sin calificar' when 'lider' then 'ascenso a ' || (array['Desarrollador de Equipo', 'Líder', 'Líder Senior', 'Líder Ejecutivo', 'Líder Ejecutivo Silver'])[(z.d ->> 'a')::int] when 'desactivar' then 'por desactivarse' when 'premio' then 'premio' when 'viaje' then coalesce(z.d ->> 'destino', 'viaje')
           when 'pedido' then 'pedido ' || (z.d ->> 'e') when 'codigo' then 'afiliación sin código' else z.t end,
         (z.a ->> 'hasta')::date,
         nullif(concat_ws(', ', case when z.d ? 'ppv' then to_char((z.d ->> 'ppv')::int, 'FM999,999') || ' propios' end, case when z.d ? 'gpv' then to_char((z.d ->> 'gpv')::int, 'FM999,999') || ' de grupo (dos períodos)' end,
           case when z.d ? 'af' then (z.d ->> 'af') || case when (z.d ->> 'af')::int = 1 then ' afiliado' else ' afiliados' end end, case when z.d ? 'pts' then to_char((z.d ->> 'pts')::int, 'FM999,999') || ' puntos del pedido' end,
           case when jsonb_typeof(z.d -> 'lleva') = 'array' then jsonb_array_length(z.d -> 'lleva') || ' de ' || (z.d ->> 'pide') || ' Empiece Ya' end), ''),
         coalesce((select f.s from f where f.n = z.n and f.k = 'f'), case when z.t in ('ascenso', 'gracia', 'cargo') then 'nada: ya lo completó' end),
         case when z.d ? 'ft' then coalesce((select f.s from f where f.n = z.n and f.k = 'ft'), 'nada: lo completa') end,
         case z.t when 'ey' then z.j #>> array['reglas', 'ediciones', z.d ->> 'ed', 'premios', z.d ->> 'n'] when 'premio' then (select c ->> 'premio' from jsonb_array_elements(z.j -> 'concursos') c where c ->> 'id' = z.d ->> 'c')
           when 'ascenso' then (select c ->> 'premio' from jsonb_array_elements(z.j -> 'concursos') c where c #> '{pide,asciende_a}' @> '1' and c ->> 'computo' <> 'viaje' limit 1) end,
         case z.t when 'pedido' then concat_ws(' ', z.d #>> '{nota,t}', (select 'De él depende: ' || string_agg((s ->> 't') || ' de ' || (z.ps #>> array[s ->> 'p', 'nombre']), ', ') from jsonb_array_elements(z.d -> 'sos') s))
           when 'lider' then (select string_agg((z.ps #>> array[c ->> 'p', 'nombre']) || ': ' || (c ->> 'tipo') || ' con ' || greatest((c #>> '{f,gpv}')::int, (c #>> '{f,ppv}')::int), '; ') from jsonb_array_elements(z.d -> 'lineas') l cross join lateral (select l #> '{caminos,0}' c) c)
           when 'ascenso' then (select 'Con su ascenso asciende a Líder: ' || string_agg(z.ps #>> array[q #>> '{}', 'nombre'], ', ') from jsonb_array_elements(z.d -> 'arrastra') q) end,
         case when z.di is distinct from z.a ->> 'p' then z.ps #>> array[z.di, 'nombre'] end, z.ps #>> array[z.di, 'trato'], z.ps #>> array[z.di, 'cel'],
         ((z.j #>> array['avisos', z.di, 'en'])::timestamptz at time zone 'America/Lima')::date
    from z
   where (coalesce(p_persona, '') = '' or unaccent_safe(z.p ->> 'nombre') like '%' || unaccent_safe(p_persona) || '%' or unaccent_safe(z.p ->> 'llaman') like '%' || unaccent_safe(p_persona) || '%')
     and (coalesce(p_tema, '') = '' or z.t = p_tema)
   order by z.n
$function$;

-- Lo que hay que saber de una persona para contestarle. La usa el chat.
create or replace function ci__ficha(p_nombre text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Lo que hay que saber de una persona para contestarle: puntos, Empiece Ya, ascenso, premios, código y pedidos del período abierto. Hasta 5 que coincidan.
  with t as materialized (select ci__tablero(ci__vivo()) j),
  p as materialized (
    select e.key id, e.value v, (e.value #>> '{c,v}')::int fin, (e.value #>> '{c,t}')::int tiene, (t.j ->> 'ind')::int i
      from t cross join lateral jsonb_each(t.j -> 'personas') e
     where btrim(coalesce(p_nombre, '')) <> '' and (select bool_and(clave_nombre(coalesce(e.value ->> 'nombre', '') || ' ' || coalesce(e.value ->> 'llaman', '')) like '%' || w || '%') from regexp_split_to_table(clave_nombre(p_nombre), '\s+') w)
     order by coalesce((e.value #>> '{c,v}')::int, 0) >= (t.j ->> 'ind')::int desc, e.value ? 'llaman' desc, e.value ->> 'nombre' limit 5)
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'persona', p.v ->> 'nombre', 'trato', p.v ->> 'trato', 'titulo', case when coalesce((p.v ->> 't')::int, 0) > 0 then (array['Desarrollador de Equipo', 'Líder', 'Líder Senior', 'Líder Ejecutivo', 'Líder Ejecutivo Silver'])[(p.v ->> 't')::int] else 'Asesor' end,
    'se_afilio', p.v ->> 'ing', 'patrocinador', t.j #>> array['personas', p.v ->> 'pat', 'nombre'], 'en_el_grupo_de_nelson', p.v -> 'mio', 'activos_en_su_equipo', p.v -> 'eq',
    'afiliados_directos', (select jsonb_agg((x.value ->> 'nombre') || coalesce(' (' || to_char((x.value ->> 'ing')::date, 'DD/MM/YYYY') || ')', '') order by x.value ->> 'ing' desc nulls last) from jsonb_each(t.j -> 'personas') x where x.value ->> 'pat' = p.id and (x.value #>> '{c,v}')::int >= p.i),          -- los que tienen código activo
    'codigo', case when p.fin is null then null when p.fin < p.i then jsonb_build_object('activo', false, 'vencio', periodo_inicio(p.fin + 1) - 1)
                   else jsonb_build_object('activo', true, 'hasta', periodo_inicio(p.fin + 1) - 1, 'tiene', p.tiene, 'le_faltan_para_mantenerlo', greatest(0, (ci__regla('desactivacion') ->> 'ppv')::int - p.tiene), 'revisar_en_back_office', p.v #> '{c,r}') end,
    'puntos', (select jsonb_agg(jsonb_build_object('periodo', 'P' || periodo_numero((x ->> 'ind')::int), 'personales', x -> 'ppv', 'de_grupo', x -> 'gpv', 'si_se_confirma_lo_pendiente', x -> 'todo')) from jsonb_array_elements(p.v -> 'vol') x),
    'ventas_personales_por_periodo', (select jsonb_object_agg('P' || periodo_numero(h.key::int) || ' de ' || to_char(periodo_inicio(h.key::int) + 13, 'YYYY'), h.value) from jsonb_each(p.v -> 'h') h),
    'empiece_ya', coalesce((select jsonb_build_object('ya_lo_gano_antes', e -> 'gano_antes', 'hasta', e -> 'hasta', 'nivel_ganado', e -> 'n', 'puntos', e #> '{hoy,ppv}', 'afiliados', jsonb_array_length(e #> '{hoy,af}'), 'le_falta_por_nivel', e #> '{hoy,f}', 'le_falta_si_se_confirma_lo_pendiente', e #> '{todo,f}', 'fecha_en_que_gano', p.v -> 'ey')
                              from jsonb_array_elements(t.j -> 'empiece') e where e ->> 'p' = p.id limit 1),
                           case when p.v ? 'ey' or p.v ? 'eyn' then jsonb_build_object('ya_lo_gano', true, 'fecha', p.v -> 'ey', 'nivel', p.v #> '{eyn,n}') else jsonb_build_object('su_plazo_ya_paso', true) end),
    'ascenso_a_desarrollador', (select jsonb_build_object('de_grupo_en_los_dos_periodos', x #> '{hoy,gpv}', 'personales', x #> '{hoy,ppv}', 'le_falta', x #> '{hoy,f}', 'le_falta_si_se_confirma_lo_pendiente', x #> '{todo,f}') from jsonb_array_elements(t.j -> 'ascensos') x where x ->> 'p' = p.id limit 1),
    'calificar_en_su_cargo', (select jsonb_build_object('califica', x -> 'ok', 'le_falta', x -> 'f', 'periodo_de_gracia', x -> 'gracia', 'periodos_sin_calificar', x -> 'sin') from jsonb_array_elements(t.j -> 'cargos') x where x ->> 'p' = p.id limit 1),
    'grupos_para_el_siguiente_titulo', (select jsonb_build_object('tiene', x -> 'ok', 'necesita', x -> 'pide') from jsonb_array_elements(t.j -> 'grupos') x where x ->> 'p' = p.id limit 1),
    'premios', (select jsonb_agg(jsonb_build_object('concurso', c ->> 'programa', 'premio', c ->> 'premio', 'hasta', c ->> 'hasta', 'ya_lo_gana', f -> 'ok', 'le_falta', coalesce(f #> '{hoy,f}', f #> '{todo,f}'), 'no_participa', f -> 'motivo')) from jsonb_array_elements(t.j -> 'concursos') c cross join jsonb_array_elements(coalesce(c -> 'filas', '[]')) f where f ->> 'p' = p.id),
    'pedidos', (select jsonb_agg(jsonb_build_object('cliente', q ->> 'cli', 'puntos', q -> 'pts', 'estado', q ->> 'e', 'suma', q ->> 'c' in ('segura', 'camino'), 'fecha', q ->> 'f', 'nota', coalesce(q #>> '{nota,t}', q #>> '{bo,nota}'))) from jsonb_array_elements(t.j -> 'pedidos') q where q ->> 'p' = p.id))))
    from p cross join t
$function$;

-- Lo que llama la página. Solo administrador.
create or replace function ci_tablero(p_ind integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare act int := periodo_indice(hoy_lima());
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede ver el cierre del período.'; end if;
  return ci__completo(least(act, greatest(23, coalesce(p_ind, ci__vivo()))));
end $function$;

-- Cómo va la meta de Nelson y qué atender primero, en corto. Sale al final de cada lectura.
create or replace function ci__resumen()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  -- Cómo va la meta de Nelson y qué atender primero, en corto: para contárselo después de cada lectura
  with t as materialized (select ci__tablero(ci__vivo()) j),
  x as materialized (select t.j, (t.j ->> 'ind')::int i, t.j ->> 'yo' yo, t.j #> '{reglas,meta}' m, (t.j #>> '{totales,entregado}')::int + (t.j #>> '{totales,camino}')::int van from t),
  v as materialized (select (q ->> 'ind')::int - x.i d, (q ->> 'ppv')::int ppv from x cross join lateral jsonb_array_elements(x.j #> array['personas', x.yo, 'vol']) q),
  n as materialized (select q ->> 'pat' = x.yo suyo, coalesce((x.j #>> array['personas', q ->> 'p', 'mio'])::boolean, false) grupo from x cross join lateral jsonb_array_elements(x.j -> 'nuevos') q)
  select jsonb_build_object('periodo', 'P' || periodo_numero(x.i), 'cierra', x.j #>> '{periodo,hasta}', 'quedan_dias', x.j #> '{periodo,quedan}',
    'produccion_total', jsonb_build_object('va', x.van, 'meta', x.m -> 'tov', 'falta', greatest(0, (x.m ->> 'tov')::int - x.van), 'por_confirmar', x.j #> '{totales,pendiente}'),
    'grupos_calificados', (select jsonb_build_object('va', g -> 'ok', 'meta', x.m -> 'grupos', 'si_se_confirma_lo_pendiente', g -> 'ok_todo') from jsonb_array_elements(x.j -> 'grupos') g where g ->> 'p' = x.yo limit 1),
    'empiece_ya_en_su_grupo', jsonb_build_object('meta', x.m -> 'empiece_ya', 'va', (select count(*) from jsonb_array_elements(x.j -> 'empiece') q
        where not q ? 'gano_antes' and (q ->> 'n')::int > 0 and coalesce((q ->> 'n_antes')::int, 0) = 0 and coalesce((x.j #>> array['personas', q ->> 'p', 'mio'])::boolean, false))),
    'venta_personal', jsonb_build_object('va', coalesce((select v.ppv from v where v.d = 0), 0), 'pide', least((x.m ->> 'ppv')::int, greatest(0, 2 * (x.m ->> 'ppv')::int - coalesce((select v.ppv from v where v.d = -1), 0)))),
    'afiliados_nuevos', (select jsonb_build_object('suyos', count(*) filter (where n.suyo), 'de_su_grupo', count(*) filter (where n.suyo or n.grupo), 'en_total', count(*)) from n) || jsonb_build_object('sin_codigo', x.j #> '{totales,sin_codigo}'),
    'oficina', x.j -> 'oficina',
    'atender', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('persona', b.persona, 'tema', b.tema, 'falta', b.falta, 'detalle', b.detalle, 'vence', b.vence)) order by b.orden) from (select * from ci__brecha(null, '', '') order by orden limit 6) b))
    from x
$function$;

-- Después de leerlo: pasa lo leído a los pedidos y al tablero, y dice qué cambió y si cuadra.
create or replace function ci__cargar(p_lote text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
#variable_conflict use_column
-- Pasa una lectura del back office (la deja public/cierre/lector.js en crm_bo_staging) a los pedidos, que alimentan post venta, y al tablero.
-- De un pedido que ya estaba solo cambia lo que cambia en Rena Ware: estado, fechas, guía, puntos y período. Nunca cliente, celular, dirección ni vendedor.
declare
  m jsonb; cuando timestamptz; f jsonb; malos jsonb; total int; novedades jsonb; nn int; nc int; i int; r jsonb; v jsonb; raros jsonb; per jsonb := '[]'; primero boolean := true; d record; falta int; c int; idos jsonb;
begin
  select s.datos into m from crm_bo_staging s where s.lote = p_lote and s.n_orden = 0 order by s.id desc limit 1;
  if m is null then raise exception 'No llegó la lectura «%»', p_lote; end if;
  cuando := (m ->> 'leido_en')::timestamptz;
  if cuando is null or cuando > now() + interval '5 minutes' then raise exception 'La hora de la lectura no es válida: %', m ->> 'leido_en'; end if;
  if coalesce(m -> 'raices', '{}') = '{}'::jsonb then raise exception 'La lectura no trae los totales del back office'; end if;

  -- 1) cada pedido, con los nombres de siempre. Lo que no se entendió no entra y se avisa
  with s as (select distinct on (x.n_orden) x.n_orden n, x.datos d from crm_bo_staging x where x.lote = p_lote and x.n_orden > 0 order by x.n_orden, x.id desc),
  z as (
    select s.n, s.d, btrim(regexp_replace(coalesce(case when s.d ->> 'est' ~* '^\s*a la espera' then nullif(btrim(m #>> array['listas', s.n::text]), '') end, s.d ->> 'est', ''), '\s+\d{1,2}/\d{1,2}/\d{4}\s*$', '')) e, ci__fecha(s.d ->> 'ord') ord, ci__fecha(s.d ->> 'bp') bp, (s.d ->> 'pts')::numeric pts, ci__notas(s.d ->> 'notas') nota from s),
  y as (
    select z.*, z.e <> '' and z.ord is not null and z.ord <= (cuando at time zone 'America/Lima')::date and z.bp is not null and z.pts is not null and btrim(coalesce(z.d ->> 'vend', '')) <> '' and btrim(coalesce(z.d ->> 'cli', '')) <> '' bien from z)
  select coalesce(jsonb_agg(jsonb_build_object('n', y.n, 'ord', y.ord, 'ind', periodo_indice(y.ord), 'per', ci__etiqueta(periodo_indice(y.bp)), 'crudo', y.e, 'pts', y.pts::int, 'nota', y.nota, 'd', y.d - 'notas',
           'est', case when y.e ~* '^entreg' then 'ENTREGADA' when y.e ~* '^despach' then 'DESPACHADA' when y.e ~* '^rechaz' then 'RECHAZADA' when y.e ~* '^(cancel|anul)' then 'CANCELADO' else upper(y.e) end)) filter (where y.bien), '[]'),
         jsonb_agg(y.n) filter (where not y.bien), count(*)
    into f, malos, total from y;
  if total > 3 and jsonb_array_length(coalesce(malos, '[]')) * 2 > total then raise exception 'El back office cambió de forma: no se entienden los pedidos %', malos; end if;

  -- 2) qué cambió desde la última vez, para contárselo a Nelson
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('pedido', x.n, 'cliente', initcap(x.d ->> 'cli'), 'vendedor', initcap(x.d ->> 'vend'), 'puntos', x.pts, 'estado', x.crudo, 'antes', b.antes, 'nuevo', case when b.antes is null then true end)) order by x.ord, x.n)
    into novedades
    from jsonb_to_recordset(f) as x(n bigint, ord date, est text, crudo text, pts int, d jsonb)
    cross join lateral (select coalesce((select o.estado from ci_ordenes o where o.n_orden = x.n and not exists (select 1 from crm_pedidos k where k.n_orden = x.n and k.updated_at > o.leido_en)), (select k.estatus from crm_pedidos k where k.n_orden = x.n)) antes) b
   where b.antes is null or ci__estado(b.antes) <> ci__estado(x.est);

  -- 3) los pedidos: se actualiza lo que estaba y entra lo nuevo
  update crm_pedidos k
     set estatus = x.est, periodo = x.per, puntos = x.pts, fecha_ordenado = to_char(x.ord, 'DD/MM/YYYY'), fecha_comision = coalesce(nullif(x.d ->> 'com', ''), k.fecha_comision),
         fecha_entrega_aprox = coalesce(nullif(x.d ->> 'apr', ''), k.fecha_entrega_aprox), fecha_despacho = coalesce(nullif(x.d ->> 'desp', ''), k.fecha_despacho), fecha_enviado = coalesce(nullif(x.d ->> 'env', ''), k.fecha_enviado),
         delivery_date = coalesce(nullif(x.d ->> 'ent', ''), k.delivery_date), gdr = coalesce(nullif(x.d ->> 'gdr', ''), k.gdr), comisionable = coalesce(nullif(upper(btrim(x.d ->> 'comis')), ''), k.comisionable),
         commissionable_value = coalesce((x.d ->> 'cv')::numeric, k.commissionable_value),
         notas = case when x.nota is not null and (coalesce(k.notas, '') = '' or k.notas ~ '^Saldo pendiente') then x.nota else k.notas end, updated_at = now()
    from jsonb_to_recordset(f) as x(n bigint, ord date, per text, est text, pts int, nota text, d jsonb)
   where x.n = k.n_orden
     and (k.estatus, k.periodo, k.puntos, k.fecha_ordenado, coalesce(k.fecha_despacho, ''), coalesce(k.fecha_enviado, ''), coalesce(k.delivery_date, ''), coalesce(k.gdr, ''))
         is distinct from (x.est, x.per, x.pts, to_char(x.ord, 'DD/MM/YYYY'), coalesce(nullif(x.d ->> 'desp', ''), k.fecha_despacho, ''), coalesce(nullif(x.d ->> 'env', ''), k.fecha_enviado, ''),
                           coalesce(nullif(x.d ->> 'ent', ''), k.delivery_date, ''), coalesce(nullif(x.d ->> 'gdr', ''), k.gdr, ''));
  get diagnostics nc = row_count;
  insert into crm_pedidos (n_orden, periodo, fecha_ordenado, fecha_comision, fecha_entrega_aprox, fecha_despacho, fecha_enviado, delivery_date, gdr, estatus, vendedor, id_vendedor, codigo_oficina, almacen, tipo_orden, comisionable, document_type,
                           commissionable_value, puntos, cliente, direccion, ciudad, celular, email, credito_contado, cuotas, tasa, cupon, deposito, financiado, interes, expenses, total, productos, notas, updated_at)
  select x.n, x.per, to_char(x.ord, 'DD/MM/YYYY'), coalesce(x.d ->> 'com', ''), coalesce(x.d ->> 'apr', ''), coalesce(x.d ->> 'desp', ''), coalesce(x.d ->> 'env', ''), coalesce(x.d ->> 'ent', ''), coalesce(x.d ->> 'gdr', ''), x.est,
         initcap(btrim(regexp_replace(x.d ->> 'vend', '\s+', ' ', 'g'))), nullif(x.d ->> 'idv', '')::bigint, 'WV08', upper(btrim(x.d ->> 'alm')), btrim(x.d ->> 'tord'), upper(btrim(x.d ->> 'comis')), upper(btrim(x.d ->> 'doc')),
         (x.d ->> 'cv')::numeric, x.pts, initcap(btrim(regexp_replace(x.d ->> 'cli', '\s+', ' ', 'g'))), btrim(x.d ->> 'dir'),
         initcap(btrim(split_part(x.d ->> 'ciu', ',', 1)) || coalesce(', ' || nullif(btrim(split_part(x.d ->> 'ciu', ',', 2)), ''), '')), nullif(regexp_replace(coalesce(x.d ->> 'cel', ''), '\D', '', 'g'), ''), nullif(lower(btrim(x.d ->> 'mail')), ''),
         case when x.d ->> 'tord' ~* 'finance' then 'Crédito' else 'Contado' end, (x.d ->> 'cuo')::int, (x.d ->> 'tasa')::numeric, (x.d ->> 'cup')::numeric, (x.d ->> 'dep')::numeric, (x.d ->> 'fin')::numeric, (x.d ->> 'inter')::numeric, (x.d ->> 'expe')::numeric,
         (x.d ->> 'tot')::numeric, x.d ->> 'prod', coalesce(x.nota, case when (x.d ->> 'sal')::numeric > 0 then 'Saldo pendiente S/' || to_char((x.d ->> 'sal')::numeric, 'FM999,990.00') || '.' end), now()
    from jsonb_to_recordset(f) as x(n bigint, ord date, per text, est text, pts int, nota text, d jsonb)
   where not exists (select 1 from crm_pedidos k where k.n_orden = x.n);
  get diagnostics nn = row_count;
  insert into rw_importaciones (tipo, filas, nuevos, actualizados, periodos) values ('pedidos-backoffice', total, nn, nc, (select array_agg(distinct x.per) from jsonb_to_recordset(f) as x(per text)));

  -- 4) el tablero, período por período; los pedidos de períodos anteriores van con el primero
  for i in select k::int from jsonb_object_keys(m -> 'raices') k order by 1 loop
    if exists (select 1 from ci_oficial o where o.ind = i) then continue; end if;
    r := ci__leer(jsonb_build_object('leido_en', m ->> 'leido_en', 'ind', i, 'raiz', m #> array['raices', i::text], 'reclutas', coalesce(m #> array['reclutas', i::text], '[]'), 'nota', 'Lectura automática',
      'pedidos', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('n', x.n::text, 'cod', nullif(x.d ->> 'idv', ''), 'vendedor', x.d ->> 'vend', 'puntos', x.pts, 'estado', x.crudo, 'fecha', x.ord, 'cliente', x.d ->> 'cli',
                    'desp', ci__fecha(x.d ->> 'desp'), 'ent', ci__fecha(x.d ->> 'ent'),
                    'nota', case when ci__estado(x.est) in ('observado', 'rechazado') and x.nota is not null
                                  and (o.nota is null or (select max(to_date(y[1], 'DD/MM/YYYY')) from regexp_matches(x.nota, '(\d{2}/\d{2}/\d{4})', 'g') y) > (o.leido_en at time zone 'America/Lima')::date)
                                 then left(regexp_replace(x.nota, '\mC\d+:\s*', '', 'g'), 260) end))), '[]')
                    from jsonb_to_recordset(f) as x(n bigint, ord date, ind int, est text, crudo text, pts int, nota text, d jsonb) left join ci_ordenes o on o.n_orden = x.n
                   where x.ind = i or (primero and x.ind < i))));
    primero := false; raros := '[]'; v := m #> array['volumen', i::text];

    -- lo que ya salió y el volumen del back office todavía no cuenta: queda por confirmar hasta que lo sume
    if v is not null then
      for d in
        with t as (select q.persona_id id, sum(q.puntos)::int p from ci__pedidos(i, i) q where q.ind = i and q.cuenta in ('segura', 'camino') and q.persona_id is not null group by 1),
        g as (select distinct on (clave_nombre(e.nombre)) clave_nombre(e.nombre) k, coalesce(a.misma_que, e.id) id from eq_personas e left join ci_personas a on a.persona_id = e.id order by clave_nombre(e.nombre), e.codigo_asesor nulls last),
        b0 as (select case when coalesce((x ->> 'raiz')::boolean, false) then (select e.id from eq_personas e where e.es_raiz limit 1) else g.id end id, x ->> 'nombre' nombre, (x ->> 'ppv')::numeric p from jsonb_array_elements(v) x left join g on g.k = clave_nombre(x ->> 'nombre')),
        b as (select b0.id, min(b0.nombre) nombre, sum(b0.p)::int p from b0 group by b0.id, case when b0.id is null then b0.nombre end)
        select coalesce(t.id, b.id) id, b.nombre, coalesce(t.p, 0) t, coalesce(b.p, 0) b from t full join b on b.id = t.id where coalesce(t.p, 0) <> coalesce(b.p, 0)
      loop
        falta := d.t - d.b;
        if d.id is not null and falta > 0 then
          update ci_ordenes o set suma = false where o.n_orden = (select q.n_orden from ci__pedidos(i, i) q where q.persona_id = d.id and q.ind = i and q.cuenta = 'camino' and q.puntos = falta order by q.fecha desc limit 1);
          if found then continue; end if;
          if falta = (select sum(q.puntos) from ci__pedidos(i, i) q where q.persona_id = d.id and q.ind = i and q.cuenta = 'camino') then
            update ci_ordenes o set suma = false where o.n_orden in (select q.n_orden from ci__pedidos(i, i) q where q.persona_id = d.id and q.ind = i and q.cuenta = 'camino');
            continue;
          end if;
        end if;
        raros := raros || jsonb_build_object('persona', coalesce(d.nombre, (select e.nombre from eq_personas e where e.id = d.id)), 'tablero', d.t, 'back_office', d.b);
      end loop;
    end if;
    select coalesce(sum(q.puntos), 0) into c from ci__pedidos(i, i) q where q.ind = i and q.cuenta in ('segura', 'camino');
    per := per || jsonb_strip_nulls(jsonb_build_object('periodo', 'P' || periodo_numero(i), 'cuadra', c = (m #>> array['raices', i::text, 'tov'])::int, 'tablero', c, 'back_office', (m #>> array['raices', i::text, 'tov'])::int,
      'nuevos_back_office', (m #>> array['raices', i::text, 'nuevos'])::int, 'personas_que_no_cuadran', nullif(raros, '[]'), 'pedidos_sin_persona', r -> 'pedidos_sin_persona', 'afiliados_sin_ficha', r -> 'reclutas_sin_ficha'));
  end loop;

  -- 5) lo que seguía abierto y ya no salió en las listas
  select jsonb_agg(jsonb_build_object('pedido', k.n_orden, 'cliente', k.cliente, 'estado', k.estatus)) into idos from crm_pedidos k
   where periodo_indice(ci__fecha(left(k.fecha_ordenado, 10))) >= periodo_indice(hoy_lima()) - 2 and ci__estado(k.estatus) not in ('entregado', 'rechazado', 'cancelado')
     and not exists (select 1 from jsonb_to_recordset(f) as x(n bigint) where x.n = k.n_orden);
  update crm_bo_tokens set vence = now() where vence > now();

  return jsonb_strip_nulls(jsonb_build_object('leido', to_char(cuando at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), 'pedidos_leidos', total, 'pedidos_nuevos_en_el_sistema', nn, 'pedidos_actualizados', nc, 'novedades', novedades,
    'mal_leidos', malos, 'no_se_pudieron_abrir', nullif(m -> 'sin_leer', '[]'), 'abiertos_que_no_salieron', idos, 'periodos', per, 'resumen', ci__resumen()));
end $function$;

-- El código de los afiliados nuevos, en la ficha de cada uno.
create or replace function ci__poner_codigos(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- Pone en la ficha de cada asesor (eq_personas) el código que ya sale en «Nuevos Asesores» del back office; de ahí lo toman la bienvenida y lo demás. Lo pidió Nelson el 1/1/2027.
-- Solo completa a quien no lo tiene: no cambia un código que ya estaba ni pone uno que es de otra persona. Eso lo devuelve en «por_ver», para que lo decida él.
-- p = [{"nombre", "codigo"}]
declare
  q record; f record; n int; por text; puestos jsonb := '[]'; ver jsonb := '[]';
begin
  for q in select distinct upper(btrim(regexp_replace(coalesce(x ->> 'nombre', ''), '\s+', ' ', 'g'))) nombre, btrim(coalesce(x ->> 'codigo', '')) codigo
             from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) x order by 1, 2 loop
    continue when q.nombre = '' or q.codigo = '';
    select count(*) over () n, e.id, e.nombre, e.codigo_asesor, e.dni, e.registro_id into f
      from eq_personas e left join ci_personas a on a.persona_id = e.id where e.nombre_norm = clave_nombre(q.nombre) and a.misma_que is null and not coalesce(e.es_raiz, false) limit 1;
    n := case when found then f.n else 0 end;
    por := case when not es_codigo_asesor_real(q.codigo) then 'no parece un código de asesor'
                when n = 0 then 'no tiene ficha con ese nombre'
                when n > 1 then 'hay ' || n || ' fichas con ese nombre'
                when f.codigo_asesor = q.codigo then ''
                when es_codigo_asesor_real(f.codigo_asesor) then 'en su ficha tiene otro: ' || f.codigo_asesor
                when exists (select 1 from eq_personas e where e.codigo_asesor = q.codigo) then 'ese código ya es de ' || (select min(e.nombre) from eq_personas e where e.codigo_asesor = q.codigo) end;
    continue when por = '';
    if por is not null then ver := ver || jsonb_build_object('nombre', q.nombre, 'codigo', q.codigo, 'por', por); continue; end if;
    update eq_personas e set codigo_asesor = q.codigo, actualizado_en = now(), notas = concat_ws('. ', nullif(btrim(e.notas), ''), 'Código puesto el ' || to_char(hoy_lima(), 'DD/MM/YYYY') || ' según el back office') where e.id = f.id;
    update registros r set detalle = coalesce(r.detalle, '{}') || jsonb_build_object('codigo_asesor_nuevo', q.codigo)                     -- también en su afiliación, como cuando se escribe a mano en el panel
     where r.id = (select x.id from registros x where x.tipo = 'afiliacion' and (x.id = f.registro_id or x.dni = f.dni) order by x.fecha desc nulls last, x.creado_en desc limit 1)
       and not es_codigo_asesor_real(btrim(r.detalle ->> 'codigo_asesor_nuevo'));
    puestos := puestos || jsonb_build_object('nombre', f.nombre, 'codigo', q.codigo);
  end loop;
  return jsonb_strip_nulls(jsonb_build_object('guardados', nullif(puestos, '[]'), 'por_ver', nullif(ver, '[]')));
end $function$;

-- Guarda una lectura hecha página por página, sin lector.js, y la pasa a los pedidos y al tablero. Es la de cada mañana.
create or replace function ci__guardar(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- Guarda una lectura del back office hecha página por página (sin lector.js) y la pasa a los pedidos y al tablero con ci__cargar.
-- p = {"leido_en": "2027-01-02 07:50-05",
--      "periodos": {"26": {"raiz": {"ppv", "gpv", "tov", "nuevos"}, "volumen": [{"nombre", "ppv", "gpv", "tov"}], "afiliados": [{"nombre", "fecha": "2026-12-28", "patrocinador"}]}},
--      "listas": {"<pedido>": "<estado de la lista>"}, "sin_leer": ["<pedido>"],
--      "pedidos": [{"n_orden", "ord", "bp", "est", "pts", "vend", "idv", "cli", "desp", "env", "ent", "gdr", "com", "apr", "cv", "notas", …}]}
--      "codigos": [{"nombre", "codigo"}], opcional: los de los afiliados nuevos y los de «sin_codigo» que ya salen. Quedan en su ficha (ci__poner_codigos) y vuelve «codigos_nuevos».
-- Control de los códigos, opcional: "niveles": {"10": 293, "20": 4, "30": 3, "40": 1} (Niveles de línea descendente) y "activos" dentro de «raiz» (Volume34). Sale en «codigos».
-- «volumen» es opcional: si el total no cuadra, hay que mandarlo, con todas las personas que tienen puntos propios (sin la raíz).
-- Fechas de los pedidos, como salen: dd/mm/aaaa. Un pedido que ya está en el sistema basta con esos campos; uno nuevo lleva todos.
declare
  cuando timestamptz := (p ->> 'leido_en')::timestamptz; l text; q jsonb; k text; v jsonb; falta text[]; vol jsonb := '{}'; rai jsonb := '{}'; rec jsonb := '{}'; base text[] := array['n_orden', 'ord', 'bp', 'est', 'pts', 'vend', 'cli'];
  r jsonb; i int; cod jsonb := '{}';
  todo text[] := array['idv', 'alm', 'tord', 'comis', 'doc', 'cv', 'dir', 'ciu', 'tot', 'prod'];
begin
  if cuando is null or cuando > now() + interval '5 minutes' or cuando < now() - interval '12 hours' then raise exception 'Revisa leido_en: %', p ->> 'leido_en'; end if;
  if jsonb_typeof(p -> 'periodos') is distinct from 'object' or p -> 'periodos' = '{}' then raise exception 'Falta «periodos», con los totales de la raíz'; end if;
  for k, v in select * from jsonb_each(p -> 'periodos') loop
    if k !~ '^\d+$' or exists (select 1 from unnest(array['ppv', 'gpv', 'tov', 'nuevos']) c where v #>> array['raiz', c] !~ '^\d+$' or v #>> array['raiz', c] is null) then raise exception 'Período %: la raíz lleva ppv, gpv, tov y nuevos', k; end if;
    if k::int not in (periodo_indice(hoy_lima()), periodo_indice(hoy_lima()) - 1) then raise exception 'El período % no es el actual ni el anterior', k; end if;
    rai := rai || jsonb_build_object(k, v -> 'raiz');
    rec := rec || jsonb_build_object(k, coalesce(v -> 'afiliados', '[]'));
    if jsonb_typeof(v -> 'volumen') is distinct from 'array' then continue; end if;          -- sin el volumen por persona solo se compara el total
    vol := vol || jsonb_build_object(k, jsonb_build_array((v -> 'raiz') || '{"raiz": true, "nombre": "raíz"}') || (v -> 'volumen'));
    if coalesce((select sum((x ->> 'ppv')::int) from jsonb_array_elements(coalesce(v -> 'volumen', '[]')) x), 0) + (v #>> '{raiz,ppv}')::int <> (v #>> '{raiz,tov}')::int then
      raise exception 'Período %: los puntos propios de la raíz más los de cada persona suman %, y la producción total dice %. Falta abrir alguna línea', k,
        coalesce((select sum((x ->> 'ppv')::int) from jsonb_array_elements(coalesce(v -> 'volumen', '[]')) x), 0) + (v #>> '{raiz,ppv}')::int, v #>> '{raiz,tov}'; end if;
  end loop;
  for q in select * from jsonb_array_elements(coalesce(p -> 'pedidos', '[]')) loop
    select array_agg(c) into falta from unnest(base || case when exists (select 1 from crm_pedidos r where r.n_orden::text = q ->> 'n_orden') then '{}'::text[] else todo end) c where coalesce(btrim(q ->> c), '') = '';
    if falta is not null then raise exception 'Al pedido % le falta: %', coalesce(q ->> 'n_orden', '(sin número)'), array_to_string(falta, ', '); end if;
  end loop;
  l := 'bo-' || to_char(now() at time zone 'America/Lima', 'YYYY-MM-DD-HH24MISS');
  insert into crm_bo_staging (lote, n_orden, datos)
    values (l, 0, jsonb_build_object('n_orden', '0', 'leido_en', p ->> 'leido_en', 'raices', rai, 'volumen', vol, 'reclutas', rec, 'listas', coalesce(p -> 'listas', '{}'), 'sin_leer', coalesce(p -> 'sin_leer', '[]')));
  insert into crm_bo_staging (lote, n_orden, datos) select l, (x ->> 'n_orden')::bigint, x from jsonb_array_elements(coalesce(p -> 'pedidos', '[]')) x;
  cod := ci__poner_codigos(p -> 'codigos');                                  -- antes que lo demás: así el control cuenta también a los nuevos
  r := ci__cargar(l) || jsonb_build_object('lote', l) || case when cod <> '{}' then jsonb_build_object('codigos_nuevos', cod) else '{}' end;
  select max(x::int) into i from jsonb_object_keys(p -> 'periodos') x;
  if p ? 'niveles' or p #>> array['periodos', i::text, 'raiz', 'activos'] is not null then
    r := r || jsonb_build_object('codigos', ci__control(i, p -> 'niveles', (p #>> array['periodos', i::text, 'raiz', 'activos'])::int));
  end if;
  return r;
end $function$;

-- Permisos: las internas, para nadie; las de la página, solo con sesión (y adentro se revisa que sea administrador)
do $$
declare f record;
begin
  for f in select p.oid::regprocedure fn, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ci\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.proname not like 'ci\_\_%' then execute format('grant execute on function %s to authenticated', f.fn); end if;
  end loop;
end $$;

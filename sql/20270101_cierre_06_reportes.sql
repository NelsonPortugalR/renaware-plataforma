-- Cierre del período (/cierre/)
-- 06 · Reportes guardados (cierre y parcial), rankings de afiliados, premios declarados y carga del cierre oficial.
-- Pedido de Nelson del 01/01/2027: ranking de ventas personales, de grupo y de afiliados; que lo ganado salga «declarado» con lo que
-- dice Premios; y una pestaña Reportes con el de cierre (viernes, 2 p. m.) y el parcial (jueves, mediodía), cada uno con sus mensajes.

create table if not exists ci_reportes (
  id         bigint generated always as identity primary key,
  tipo       text not null check (tipo in ('cierre', 'parcial')),
  ind        int  not null,                                -- período del que trata
  creado_en  timestamptz not null default now(),
  leido_en   timestamptz,                                  -- hora de la lectura del back office con la que se hizo
  origen     text not null default 'automatico',           -- automatico (tarea programada) o pagina (botón)
  datos      jsonb not null,                               -- {"t": tablero del período, "s": tablero del que sigue, solo en el cierre}
  resumen    jsonb
);
create index if not exists ci_reportes_orden on ci_reportes (creado_en desc);
alter table ci_reportes enable row level security;
revoke all on table ci_reportes from public, anon, authenticated;
comment on table ci_reportes is 'Cierre del período: reportes de cierre y parciales, guardados como quedaron ese día.';

-- A quién no se le recuerda lo que vendió en otros períodos («esta vez puedes lograr eso y más!!»)
alter table ci_personas add column if not exists recuerda boolean;
comment on column ci_personas.recuerda is 'false: en sus mensajes no se le recuerda lo que vendió en otros períodos';

-- En qué va cada premio de su red, según Premios. Lo declarado por la oficina pesa más que la lista de resultados.
create or replace function ci__premios(p_desde int, p_hasta int) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with g as materialized (select x.id, x.codigo, clave_nombre(x.nombre) k from ci__gente() x),
  r as materialized (select * from pr_premios x where x.periodo_fin between periodo_inicio(p_desde) and periodo_inicio(p_hasta) + 13 and x.origen in ('declarado', 'resultado')),
  z as (select g.id p, r.*, row_number() over (partition by g.id, r.programa, r.periodo_fin, coalesce(r.nivel, '') order by r.origen = 'declarado' desc, r.creado_en) n
          from r join g on g.codigo = r.codigo or (r.origen = 'declarado' and g.k = clave_nombre(r.nombre)))
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('p', z.p, 'prog', z.programa, 'niv', z.nivel, 'premio', z.premio, 'en', periodo_indice(z.periodo_fin), 'o', z.origen,
           'd', z.declarado_en, 'c', z.confirmado_en, 'r', z.recibido_en, 'e', z.entregado_en)) order by z.periodo_fin desc, z.declarado_en), '[]') from z where z.n = 1
$function$;

-- El tablero con lo que usan Ranking, Premios y Reportes: afiliados de cada quien por período, premios declarados y hasta qué cierre llega la lista de Empiece Ya.
create or replace function ci__completo(p_ind int) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select ci__tablero(p_ind) || jsonb_build_object(
    'afil', coalesce((select jsonb_object_agg(z.ind, z.j) from (select y.ind, jsonb_object_agg(y.pat, y.l) j from (
              select a.ind, a.pat, jsonb_agg(a.persona_id order by a.fecha, a.persona_id) l from ci__afiliados(p_ind - 2, p_ind, true) a where a.pat is not null group by 1, 2) y group by 1) z), '{}'),
    'premios', ci__premios(p_ind - 3, p_ind),
    'sin_recordar', coalesce((select jsonb_agg(c.persona_id) from ci_personas c where c.recuerda = false), '[]'),
    'lista_ey', (select jsonb_build_object('pb', e.pb, 'al', e.fecha_cierre) from eya_periodos e order by e.fecha_cierre desc nulls last limit 1))
$function$;

-- Declarar un premio desde el tablero, con la misma forma que la página de Premios. No repite. Con p_ver solo dice qué premio le toca.
create or replace function ci_declarar(p_persona uuid, p_ind int, p_concurso text default null, p_nivel int default null, p_antes int default 0, p_ver boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  g eq_personas; c ci_concursos; k pr_catalogo; r pr_premios; f date := periodo_inicio(p_ind) + 13; ing date; prog text; niv text; pre text; rom text[] := array['I', 'II', 'III'];
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede declarar un premio.'; end if;
  select * into g from eq_personas e where e.id = p_persona;
  if g.id is null then raise exception 'No encuentro a esa persona.'; end if;
  if not coalesce(length(g.codigo_asesor) between 4 and 7, false) then raise exception 'Todavía no tiene su código de Rena Ware.'; end if;
  if p_ind is null or p_ind > periodo_indice(hoy_lima()) then raise exception 'Ese período todavía no empieza.'; end if;
  if p_concurso is not null then
    select * into c from ci_concursos x where x.id = p_concurso;
    if c.id is null then raise exception 'No encuentro ese concurso.'; end if;
    prog := c.programa; niv := concat_ws(' · ', c.categoria, c.nivel); pre := c.premio;
    select * into k from pr_catalogo x where x.programa = c.programa and x.categoria = c.categoria and x.vigencia_desde <= c.desde and x.vigencia_hasta >= c.desde
       and replace(unaccent_safe(lower(coalesce(x.nivel, ''))), 'consecutivos', 'seguidos') = unaccent_safe(lower(coalesce(c.nivel, ''))) order by x.creado_en desc limit 1;
  else
    if p_nivel is null or p_nivel not between 1 and 3 then raise exception 'Falta el nivel del Empiece Ya.'; end if;
    prog := 'Programa ¡Empiece Ya!';
    select max(i.fecha) into ing from ci__ingresos() i where i.persona_id = g.id and i.ind <= p_ind;
    select * into k from pr_catalogo x where x.programa = prog and x.categoria = 'Empiece Ya' and x.vigencia_desde <= ing and x.vigencia_hasta >= ing       -- las bases son las de su fecha de ingreso
       and case when coalesce(p_antes, 0) = 0 then x.nivel = 'Nivel ' || rom[p_nivel] else x.nivel ~ ('^Nivel ' || rom[p_nivel] || ' \(.*\m' || rom[p_antes] || '\M') end order by x.creado_en desc limit 1;
    if k.id is null then raise exception 'En el catálogo de Premios no está ese nivel del Empiece Ya: decláralo desde Premios.'; end if;
  end if;
  if k.id is not null then niv := concat_ws(' · ', k.categoria, k.nivel); pre := k.premio; end if;
  select * into r from pr_premios x where x.codigo = g.codigo_asesor and x.programa = prog and x.periodo_fin = f and x.origen = 'declarado' and (p_concurso is null or x.catalogo_id = k.id or x.nivel = niv) limit 1;
  if p_ver or r.id is not null then return jsonb_strip_nulls(jsonb_build_object('ya', r.id is not null, 'premio', coalesce(r.premio, pre), 'nivel', coalesce(r.nivel, niv), 'd', r.declarado_en)); end if;
  insert into pr_premios (clave, programa, codigo, nombre, div, organizacion, cantidad, premio, nivel, periodo_fin, periodo_num, tipo, origen, declarado_en, catalogo_id, nota)
    values ('dec-' || left(coalesce(k.id::text, md5(prog || niv)), 8) || '-' || f || '-' || g.codigo_asesor, prog, g.codigo_asesor, upper(g.nombre), 'WV08', '04. ARRASADORES', 1, pre, niv, f, periodo_numero(p_ind), 'declarado', 'declarado', hoy_lima(), k.id,
            'Cierre P' || periodo_numero(p_ind) || '. Declarado desde el Cierre del período el ' || to_char(hoy_lima(), 'DD/MM/YYYY') || '.') returning * into r;
  return jsonb_build_object('ok', true, 'premio', r.premio, 'nivel', r.nivel, 'd', r.declarado_en);
end $function$;

-- Guarda un reporte como queda en este momento. Cierre: el último período cerrado, con su cierre oficial ya cargado. Parcial: el que está abierto.
create or replace function ci__reporte_crear(p_tipo text, p_ind int default null, p_origen text default 'automatico') returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare act int := periodo_indice(hoy_lima()); i int; t jsonb; s jsonb; l timestamptz; v_id bigint; res jsonb;
begin
  if p_tipo not in ('cierre', 'parcial') then raise exception 'El reporte es de cierre o parcial.'; end if;
  i := coalesce(p_ind, case when p_tipo = 'parcial' then act else act - 1 end);
  if p_tipo = 'parcial' and i <> act then raise exception 'El parcial es solo del período abierto.'; end if;
  if p_tipo = 'cierre' and not exists (select 1 from ci_oficial o where o.ind = i) then raise exception 'Todavía falta cargar los puntos finales del P%.', periodo_numero(i); end if;
  t := ci__completo(i);
  if p_tipo = 'cierre' then s := ci__completo(i + 1); end if;
  select coalesce((select o.leido_en from ci_oficial o where o.ind = i), (select max(x.leido_en) from ci_lecturas x where x.ind = i)) into l;
  res := jsonb_build_object('tov', coalesce((select o.tov from ci_oficial o where o.ind = i), (t #>> '{totales,entregado}')::int + (t #>> '{totales,camino}')::int), 'nuevos', t #> '{totales,nuevos}');
  insert into ci_reportes (tipo, ind, leido_en, origen, datos, resumen) values (p_tipo, i, l, p_origen, jsonb_strip_nulls(jsonb_build_object('t', t, 's', s)), res) returning id into v_id;
  return jsonb_build_object('id', v_id, 'tipo', p_tipo, 'periodo', 'P' || periodo_numero(i), 'leido', to_char(l at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'));
end $function$;

-- Lo que llama la página. Solo administrador.
create or replace function ci_reportes(p_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede ver los reportes.'; end if;
  if p_id is not null then return (select jsonb_build_object('id', r.id, 'tipo', r.tipo, 'ind', r.ind, 'en', r.creado_en, 'leido', r.leido_en, 'datos', r.datos) from ci_reportes r where r.id = p_id); end if;
  return (select coalesce(jsonb_agg(x.j), '[]') from (select jsonb_build_object('id', r.id, 'tipo', r.tipo, 'ind', r.ind, 'en', r.creado_en, 'leido', r.leido_en) j from ci_reportes r order by r.ind desc, r.creado_en desc limit 40) x);
end $function$;
create or replace function ci_reporte_crear(p_tipo text) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede hacer un reporte.'; end if;
  return ci__reporte_crear(p_tipo, null, 'pagina');
end $function$;

-- Qué reporte toca hoy: el parcial, el jueves en que termina la primera semana; el cierre, el viernes después de cerrar.
-- Para el cierre da también a quién le vencía el código (si siguen saliendo en el back office, todavía no cierra) y quién tiene título.
create or replace function ci__toca(p_dia date default null) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with d as (select coalesce(p_dia, hoy_lima()) h), x as (select h, periodo_indice(h) a, h - periodo_inicio(periodo_indice(h)) n from d),
  y as (select h, case when n = 7 then 'parcial' when n = 1 then 'cierre' end q, case when n = 1 then a - 1 else a end i from x)
  select jsonb_strip_nulls(jsonb_build_object('hoy', h, 'toca', coalesce(q, 'nada'), 'ind', i, 'id', 184 + i, 'periodo', 'P' || periodo_numero(i), 'desde', periodo_inicio(i), 'hasta', periodo_inicio(i) + 13,
    'reporte_hecho', (select max(r.id) from ci_reportes r where r.tipo = q and r.ind = i and (r.creado_en at time zone 'America/Lima')::date >= h),
    'ultima_lectura', (select to_char(max(l.leido_en) at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI') from ci_lecturas l where l.ind = i), 'hace_horas', (select round(extract(epoch from now() - max(l.leido_en)) / 3600, 1) from ci_lecturas l where l.ind = i)))
    || case when q = 'cierre' then jsonb_build_object('corte', to_char(cierre_real(i) at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), 'puntos_finales_cargados', exists (select 1 from ci_oficial o where o.ind = i),
         'vencian', coalesce((select jsonb_agg(e.nombre order by e.nombre) from ci_desactivar v join eq_personas e on e.id = v.persona_id where v.ind = i), '[]'),
         'con_titulo', coalesce((select jsonb_object_agg(e.nombre, ci__titulo(e.id, i)) from eq_personas e where not e.es_raiz and ci__titulo(e.id, i) > 0 and not exists (select 1 from ci_personas c where c.persona_id = e.id and c.misma_que is not null)), '{}')) else '{}' end
    from y
$function$;

-- Carga el cierre oficial leído en el back office el viernes, después del corte. Revisa antes de guardar y devuelve en quiénes no cuadra con los pedidos.
-- p = {"leido_en", "ind": 26, "raiz": {"ppv","gpv","tov","nuevos","pagado"}, "volumen": [{"nombre","codigo","ppv","gpv","tov","pagado"}], "afiliados": [{"nombre","codigo","fecha","patrocinador"}],
--      "titulos": [{"nombre","codigo","titulo": 1}], "bajan": ["nombre"], "por_desactivar": ["nombre"]}. Títulos: 1 Desarrollador, 2 Líder, 3 Líder Senior, 4 Ejecutivo, 5 Silver. «ensayo»: true no mira las fechas.
-- Quien no tiene ficha no detiene la carga: sale en «sin_ficha». Quien tenía título y no salió en las listas la detiene, hasta que se mire otra vez y vaya en «bajan».
create or replace function ci__cerrar(p jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  i int := (p ->> 'ind')::int; leido timestamptz := (p ->> 'leido_en')::timestamptz; ens boolean := coalesce((p ->> 'ensayo')::boolean, false); raiz uuid := (select e.id from eq_personas e where e.es_raiz limit 1);
  f text; z jsonb; suma int; sin text; dif jsonb; baja jsonb; nv int; ni int; nt int; nd int;
begin
  if exists (select 1 from ci_oficial o where o.ind = i) then raise exception 'El cierre del P% ya está cargado.', periodo_numero(i); end if;
  if leido is null or not ens and (i <> periodo_indice(hoy_lima()) - 1 or leido < cierre_real(i) or leido > now() + interval '5 minutes') then raise exception 'El cierre se lee después del corte: %', to_char(cierre_real(i) at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'); end if;
  if exists (select 1 from unnest(array['ppv', 'gpv', 'tov', 'nuevos']) c where coalesce(p #>> array['raiz', c], '') !~ '^\d+$') then raise exception 'La raíz lleva ppv, gpv, tov y nuevos.'; end if;
  f := to_char(leido at time zone 'America/Lima', 'DD/MM/YYYY');
  -- cada nombre, con su persona: por código y, si no, por nombre completo
  select coalesce(jsonb_agg(jsonb_build_object('que', w.que, 'pid', coalesce(m.misma_que, w.pid), 'nombre', w.x ->> 'nombre', 'x', w.x)), '[]') into z from (
    select q.que, q.x, coalesce((select e.id from eq_personas e where e.codigo_asesor = nullif(q.x ->> 'codigo', '') limit 1), (select e.id from eq_personas e where clave_nombre(e.nombre) = clave_nombre(q.x ->> 'nombre') order by e.codigo_asesor nulls last limit 1)) pid
      from (select 'volumen' que, y x from jsonb_array_elements(coalesce(p -> 'volumen', '[]')) y union all select 'afiliados', y from jsonb_array_elements(coalesce(p -> 'afiliados', '[]')) y
            union all select 'titulos', y from jsonb_array_elements(coalesce(p -> 'titulos', '[]')) y union all select 'por_desactivar', jsonb_build_object('nombre', y) from jsonb_array_elements_text(coalesce(p -> 'por_desactivar', '[]')) y) q) w
    left join ci_personas m on m.persona_id = w.pid;
  select coalesce(sum((t.x ->> 'ppv')::int), 0) + (p #>> '{raiz,ppv}')::int into suma from jsonb_to_recordset(z) as t(que text, pid uuid, x jsonb) where t.que = 'volumen' and t.pid is distinct from raiz;
  if suma <> (p #>> '{raiz,tov}')::int then raise exception 'Los puntos propios suman % y la producción total dice %: falta abrir alguna línea.', suma, p #>> '{raiz,tov}'; end if;
  if not exists (select 1 from jsonb_to_recordset(z) as t(que text) where t.que = 'titulos') or not exists (select 1 from jsonb_to_recordset(z) as t(que text) where t.que = 'por_desactivar') then raise exception 'Faltan los títulos o la lista de quienes están en su último período.'; end if;
  select string_agg(e.nombre, ', ') into sin from eq_personas e where not e.es_raiz and coalesce(ci__titulo(e.id, i), 0) > 0 and not exists (select 1 from ci_personas c where c.persona_id = e.id and c.misma_que is not null)
    and not exists (select 1 from jsonb_to_recordset(z) as t(que text, pid uuid) where t.que = 'titulos' and t.pid = e.id) and not exists (select 1 from jsonb_array_elements_text(coalesce(p -> 'bajan', '[]')) b where clave_nombre(b) = clave_nombre(e.nombre));
  if sin is not null then raise exception 'Tenían título y no salieron en las listas: %. Míralo otra vez; si ya no están, van en bajan.', sin; end if;
  select string_agg(distinct t.nombre, ', ') into sin from jsonb_to_recordset(z) as t(pid uuid, nombre text) where t.pid is null;

  select jsonb_agg(jsonb_build_object('persona', (select e.nombre from eq_personas e where e.id = y.id), 'tablero', y.v, 'back_office', y.o)) into dif from (     -- en quiénes no coincide con los pedidos: propios, de grupo y total
    select coalesce(v.persona_id, o.pid) id, coalesce(v.t, '0 / 0 / 0') v, coalesce(o.t, '0 / 0 / 0') o from (select q.persona_id, concat_ws(' / ', q.ppv, q.gpv, q.tov) t from ci__volumen(i, i, false) q where q.tov > 0) v
      full join (select t.pid, concat_ws(' / ', sum((t.x ->> 'ppv')::int), max((t.x ->> 'gpv')::int), max((t.x ->> 'tov')::int)) t from jsonb_to_recordset(z) as t(que text, pid uuid, x jsonb) where t.que = 'volumen' and t.pid <> raiz group by 1
                 union all select raiz, concat_ws(' / ', p #>> '{raiz,ppv}', p #>> '{raiz,gpv}', p #>> '{raiz,tov}')) o on o.pid = v.persona_id where v.t is distinct from o.t) y;
  insert into ci_volumen_oficial (persona_id, ind, ppv, gpv, tov, pagado, leido_en)
    select t.pid, i, sum((t.x ->> 'ppv')::int), max((t.x ->> 'gpv')::int), max((t.x ->> 'tov')::int), max((t.x ->> 'pagado')::int), leido from jsonb_to_recordset(z) as t(que text, pid uuid, x jsonb) where t.que = 'volumen' and t.pid <> raiz group by t.pid
    union all select raiz, i, (p #>> '{raiz,ppv}')::int, (p #>> '{raiz,gpv}')::int, (p #>> '{raiz,tov}')::int, (p #>> '{raiz,pagado}')::int, leido
    on conflict (persona_id, ind) do update set ppv = excluded.ppv, gpv = excluded.gpv, tov = excluded.tov, pagado = excluded.pagado, leido_en = excluded.leido_en;
  get diagnostics nv = row_count;
  insert into ci_ingresos (persona_id, ind, fecha, patrocinador_id, fuente)
    select distinct on (t.pid) t.pid, i, (t.x ->> 'fecha')::date, (select g.id from eq_personas g where clave_nombre(g.nombre) = clave_nombre(t.x ->> 'patrocinador') order by g.codigo_asesor nulls last limit 1), 'Cierre, leído el ' || f
      from jsonb_to_recordset(z) as t(que text, pid uuid, x jsonb) where t.que = 'afiliados' and t.pid is not null and not exists (select 1 from ci_ingresos g where g.persona_id = t.pid and g.ind = i);
  get diagnostics ni = row_count;
  insert into ci_titulos (persona_id, desde_ind, titulo, gracia, fuente, nota)
    select distinct on (t.pid) t.pid, i, (t.x ->> 'titulo')::int, '{}', 'Cierre, leído el ' || f, 'Ascendió en el P' || periodo_numero(i)
      from jsonb_to_recordset(z) as t(que text, pid uuid, x jsonb) where t.que = 'titulos' and t.pid is not null and t.pid <> raiz and (t.x ->> 'titulo')::int > coalesce(ci__titulo(t.pid, i), 0) order by t.pid, (t.x ->> 'titulo')::int desc;
  get diagnostics nt = row_count;
  with b as (insert into ci_titulos (persona_id, desde_ind, titulo, gracia, fuente, nota)          -- quien bajó, desde el período que sigue
    select e.id, i + 1, coalesce(n.t, 0), '{}', 'Cierre, leído el ' || f, 'Bajó de título al cerrar el P' || periodo_numero(i) from eq_personas e left join lateral (select max((t.x ->> 'titulo')::int) t from jsonb_to_recordset(z) as t(que text, pid uuid, x jsonb) where t.que = 'titulos' and t.pid = e.id) n on true
     where not e.es_raiz and coalesce(ci__titulo(e.id, i), 0) > coalesce(n.t, 0) and not exists (select 1 from ci_personas c where c.persona_id = e.id and c.misma_que is not null) returning persona_id)
    select jsonb_agg(e.nombre) into baja from b join eq_personas e on e.id = b.persona_id;
  update ci_desactivar d set se_mantuvo = true where d.ind = i and exists (select 1 from ci__codigos(i) c where c.persona_id = d.persona_id and c.tiene >= (ci__regla('desactivacion') ->> 'ppv')::int);
  insert into ci_desactivar (ind, persona_id, nota) select distinct i + 1, t.pid, 'Cierre, leído el ' || f from jsonb_to_recordset(z) as t(que text, pid uuid) where t.que = 'por_desactivar' and t.pid is not null and not exists (select 1 from ci_desactivar d where d.ind = i + 1 and d.persona_id = t.pid);
  get diagnostics nd = row_count;
  insert into ci_oficial (ind, tov, gpv, nuevos, pagado, leido_en) values (i, (p #>> '{raiz,tov}')::int, (p #>> '{raiz,gpv}')::int, greatest((p #>> '{raiz,nuevos}')::int, (select count(*)::int from ci_ingresos g where g.ind = i)), (p #>> '{raiz,pagado}')::int, leido);
  return jsonb_strip_nulls(jsonb_build_object('periodo', 'P' || periodo_numero(i), 'cuadra_persona_por_persona', dif is null, 'no_cuadran', dif, 'personas_con_puntos', nv, 'afiliados_agregados', ni, 'ascensos', nt, 'bajaron_de_titulo', baja, 'en_su_ultimo_periodo', nd, 'sin_ficha', sin));
end $function$;

-- Lo principal de un reporte, para contarlo en pocas líneas: cifras, quién ganó y si ya está declarado, quién ascendió y dónde se abre.
create or replace function ci__reporte_corto(p_id bigint) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  with r as (select x.*, x.datos -> 't' t from ci_reportes x where x.id = p_id),
  n as (select k id, j ->> 'nombre' nombre, case when jsonb_typeof(j -> 'vol') = 'array' then j -> 'vol' else '[]' end vol from r, jsonb_each(r.t -> 'personas') z(k, j)),
  vo as (select n.id, n.nombre, (w.x ->> 'ind')::int i, (w.x ->> 'ppv')::int ppv, (w.x ->> 'gpv')::int gpv from n, jsonb_array_elements(n.vol) w(x)),
  ya as (select distinct w.x ->> 'p' p, w.x ->> 'prog' prog, w.x ->> 'o' o from r, jsonb_array_elements(r.t -> 'premios') w(x) where (w.x ->> 'en')::int = r.ind),
  g as (select e.x ->> 'p' p, 'Empiece Ya nivel ' || (array['I', 'II', 'III'])[(e.x ->> 'n')::int] que, 'Programa ¡Empiece Ya!' prog from r, jsonb_array_elements(r.t -> 'empiece') e(x) where (e.x ->> 'en')::int = r.ind and coalesce((e.x ->> 'n')::int, 0) > 0 and not coalesce((e.x ->> 'gano_antes')::boolean, false)
        union all select f.x ->> 'p', c.x ->> 'premio', c.x ->> 'programa' from r, jsonb_array_elements(r.t -> 'concursos') c(x), jsonb_array_elements(case when jsonb_typeof(c.x -> 'filas') = 'array' then c.x -> 'filas' else '[]' end) f(x)
         where coalesce((f.x ->> 'ok')::boolean, false) and f.x ->> 'motivo' is null and c.x ->> 'computo' <> 'viaje' and (c.x ->> 'computo' = 'por_periodo' or (c.x ->> 'fin')::int = r.ind))
  select jsonb_strip_nulls(jsonb_build_object('id', r.id, 'tipo', r.tipo, 'periodo', 'P' || periodo_numero(r.ind), 'leido', to_char(r.leido_en at time zone 'America/Lima', 'DD/MM/YYYY HH24:MI'), 'direccion', 'https://renaware-plataforma.nelson1614.workers.dev/cierre/#reportes/reporte/' || r.id,
    'tov', coalesce((r.t #>> '{oficial,tov}')::int, (r.t #>> '{totales,entregado}')::int + (r.t #>> '{totales,camino}')::int), 'tov_antes', (r.t #>> '{totales,antes}')::int, 'por_confirmar', nullif((r.t #>> '{totales,pendiente}')::int, 0),
    'tu_ppv', (select vo.ppv from vo where vo.id = r.t ->> 'yo' and vo.i = r.ind), 'tu_gpv', (select vo.gpv from vo where vo.id = r.t ->> 'yo' and vo.i = r.ind), 'tu_gpv_antes', (select vo.gpv from vo where vo.id = r.t ->> 'yo' and vo.i = r.ind - 1),
    'te_pagan_como', (array['Asesor', 'Desarrollador de Equipo', 'Líder', 'Líder Senior', 'Líder Ejecutivo', 'Líder Ejecutivo Silver'])[(r.t #>> '{oficial,pagado}')::int + 1],
    'afiliados_nuevos', (r.t #>> '{totales,nuevos}')::int, 'afiliados_antes', (r.t #>> '{totales,antes_nuevos}')::int,
    'ganaron', coalesce((select jsonb_agg(n.nombre || ': ' || g.que || case when ya.p is null then ' (falta declarar)' when ya.o = 'declarado' then ' (ya declarado)' else ' (confirmado)' end) from g join n on n.id = g.p left join lateral (select * from ya y where y.p = g.p and y.prog = g.prog limit 1) ya on true), '[]'),
    'ascendieron', (select jsonb_agg(n.nombre || ' a ' || (array['Desarrollador de Equipo', 'Líder', 'Líder Senior', 'Líder Ejecutivo', 'Líder Ejecutivo Silver'])[(s.x ->> 'a')::int]) from jsonb_array_elements(case when jsonb_typeof(r.t -> 'subieron') = 'array' then r.t -> 'subieron' else '[]' end) s(x) join n on n.id = s.x ->> 'p'),
    'mas_ventas_personales', (select jsonb_agg(z.nombre || ', ' || z.ppv) from (select vo.nombre, vo.ppv from vo where vo.i = r.ind and vo.ppv > 0 and vo.id <> r.t ->> 'yo' order by 2 desc limit 3) z)))
  from r
$function$;

-- Permisos: las internas, para nadie; las de la página, con sesión (adentro se revisa que sea administrador)
do $$
declare f record;
begin
  for f in select p.oid::regprocedure fn, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'ci\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.proname not like 'ci\_\_%' then execute format('grant execute on function %s to authenticated', f.fn); end if;
  end loop;
end $$;

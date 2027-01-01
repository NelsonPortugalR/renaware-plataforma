-- Motor de equipo (/cierre/): quién va, asistencia, mensajes de cada semana y lo que espera una decisión. Prefijo me_.
-- Lo que ya existía no se copia: las clases y el test son de Nivel Cero (n0_*, ts_*), el horario de Entrenamientos (hor_*),
-- la marca ✓ / ✗ y los textos de la bienvenida de Bienvenida (wa_*), y el puntaje y los reportes del cierre (ci_*).
-- Solo lo usa el administrador, con su sesión del hub. Las tablas no tienen políticas: se entra por las funciones.

-- Quién va: dentro, fuera (no hace el negocio) o en pausa (pidió salir o tuvo una mala experiencia). Sin fila, está por decidir.
create table if not exists me_personas (
  persona_id uuid primary key references eq_personas(id),
  estado text not null check (estado in ('dentro', 'fuera', 'pausa')),
  motivo text, detalle text, revisar_el date,
  donde text check (donde in ('oficina', 'zoom')),        -- vacío: lo dice su dirección
  horario text check (horario ~ '^[1-6][mt]$'),           -- vacío: cuando más viene. 3t = miércoles en la tarde
  bienvenida boolean not null default true,               -- quien vuelve ya no recibe la bienvenida
  desde timestamptz not null default now(), actualizado_en timestamptz not null default now(), por uuid
);
create table if not exists me_historia (
  id bigint generated always as identity primary key, persona_id uuid not null references eq_personas(id),
  estado text not null, motivo text, detalle text, en timestamptz not null default now(), por uuid
);
-- Asistencia de quienes no están en Nivel Cero, y la del Zoom. La de los nuevos en la oficina sigue en n0_asistencias.
create table if not exists me_asistencias (
  evento_id uuid not null references hor_eventos(id), persona_id uuid not null references eq_personas(id),
  presente boolean not null default true, marcado_en timestamptz not null default now(), por uuid, primary key (evento_id, persona_id)
);
-- Eventos cuya asistencia ya se tomó, aunque no haya venido nadie
create table if not exists me_eventos (evento_id uuid primary key references hor_eventos(id), tomada_en timestamptz not null default now(), por uuid);
-- Un mensaje por persona y clave («oficina:2027-01-04» es la invitación de esa semana)
create table if not exists me_envios (
  id bigint generated always as identity primary key, persona_id uuid not null references eq_personas(id),
  clave text not null, tipo text not null, evento_id uuid references hor_eventos(id),
  estado text not null check (estado in ('listo', 'enviado', 'no_va')), para date, texto text, canal text not null default 'whatsapp',
  en timestamptz not null default now(), por uuid, aviso_id bigint references ci_avisos(id), n0_id uuid references n0_mensajes(id), anulado_en timestamptz
);
alter table me_envios add column if not exists borrador text;      -- cómo lo había armado la página, si Nelson lo cambió antes de enviarlo
create unique index if not exists me_envios_uno on me_envios (persona_id, clave) where anulado_en is null;
create index if not exists me_envios_en on me_envios (en);
-- Lo que preguntan y no está en las respuestas, o lo que hay que decidir
create table if not exists me_bandeja (
  id bigint generated always as identity primary key, persona_id uuid references eq_personas(id), tipo text not null default 'pregunta' check (tipo in ('pregunta', 'decision')),
  texto text not null, origen text not null default 'nelson', en timestamptz not null default now(), por uuid, resuelto_en timestamptz, respuesta text
);
create table if not exists me_vistos (clave text primary key, hasta date not null, en timestamptz not null default now(), por uuid);
-- Lo que más preguntan, ya contestado: [a|b] es «tú» o «usted». El texto vive en la base, no en el repositorio.
create table if not exists me_respuestas (
  id bigint generated always as identity primary key, tema text not null, pregunta text not null, respuesta text not null, claves text,
  activa boolean not null default true, en timestamptz not null default now(), actualizado_en timestamptz not null default now(), por uuid
);
do $$ declare t text; begin
  foreach t in array array['me_personas', 'me_historia', 'me_asistencias', 'me_eventos', 'me_envios', 'me_bandeja', 'me_vistos', 'me_respuestas'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
  end loop;
end $$;

-- Las reglas del motor: se cambian aquí, sin tocar la página. zoom: al que se invita cada semana (4 = jueves).
insert into ci_reglas (id, valor) values ('motor', '{"desde":"2027-01-02","zoom":{"dia":4,"hora":"21:00"},"nuevo":30,"historial":120,"revisar":30}')
on conflict (id) do nothing;

-- Cada inscrito del Nivel Cero, con su persona: por DNI o, si no tiene, por nombre
create or replace function me__inscritos() returns table(inscrito_id uuid, persona_id uuid, fecha date)
language sql stable security definer set search_path to 'public' as $function$
  select i.id, coalesce(m.misma_que, p.id), i.fecha_inscripcion from n0_inscritos i
   cross join lateral (select e.id from eq_personas e where case when nullif(i.dni, '') is not null then e.dni = i.dni else clave_nombre(e.nombre) = clave_nombre(i.nombre) end
                        order by e.activo desc, e.codigo_asesor nulls last limit 1) p
   left join ci_personas m on m.persona_id = p.id
$function$;

-- Quién vino a qué: lo del Nivel Cero y lo del motor, juntos y sin repetir
create or replace function me__asistencias(p_desde date) returns table(persona_id uuid, evento_id uuid, clase_id uuid, fecha date, hora time, titulo text, modo text)
language sql stable security definer set search_path to 'public' as $function$
  select distinct on (z.persona_id, z.fecha, z.hora) z.* from (
    select x.persona_id, k.evento_id, k.id, k.fecha, k.hora, coalesce(e.titulo, k.tema, 'Clase') titulo, coalesce(e.modo, 'presencial') modo
      from n0_asistencias a join n0_clases k on k.id = a.clase_id and not k.borrada join me__inscritos() x on x.inscrito_id = a.inscrito_id left join hor_eventos e on e.id = k.evento_id
     where a.presente and k.fecha >= p_desde
    union all
    select a.persona_id, e.id, e.n0_clase_id, e.fecha, e.hora, e.titulo, e.modo from me_asistencias a join hor_eventos e on e.id = a.evento_id where a.presente and e.fecha >= p_desde) z
   order by z.persona_id, z.fecha, z.hora, z.evento_id nulls last
$function$;

-- Desde dónde participa: la provincia de Arequipa viene a la oficina; los demás, solo por Zoom. Vacío: no se sabe.
create or replace function me__donde(p eq_personas) returns text language sql stable set search_path to 'public' as $function$
  select case when coalesce(btrim(p.provincia), '') = '' and coalesce(btrim(p.departamento), '') = '' then null
              when clave_nombre(coalesce(nullif(btrim(p.provincia), ''), p.departamento)) = 'arequipa' then 'oficina' else 'zoom' end
$function$;

-- Los nuevos: sus primeros 30 días, sus clases, su test y su botella
create or replace function me__nuevos() returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select coalesce(jsonb_object_agg(z.persona_id, z.j), '{}') from (
    select distinct on (i.persona_id) i.persona_id, jsonb_build_object('i', x ->> 'id', 'ini', x ->> 'inicio', 'vence', x ->> 'vence', 'clases', (x ->> 'validas')::int, 'estado', x ->> 'estado', 'afiliador', x ->> 'afiliador',
             'test', jsonb_strip_nulls(jsonb_build_object('e', x #>> '{test,estado}', 'hasta', x #>> '{test,hasta}', 'en', x #>> '{test,aprobado_en}')),
             'botella', coalesce(x ->> 'botella_entregada_en', x #>> '{test,botella_entregada_en}') is not null, 'ey', coalesce(jsonb_typeof(x -> 'ey') = 'object', false),
             'pasos', coalesce((select jsonb_object_agg(m ->> 'paso', m ->> 'en') from jsonb_array_elements(x -> 'mensajes') m), '{}'),
             'sec', (select s.entra from wa_secuencia s where s.tipo = 'asesor' and s.ref = (x ->> 'id')::uuid order by s.id desc limit 1)) j
      from jsonb_array_elements(n0_inscritos_json(null)) x join me__inscritos() i on i.inscrito_id = (x ->> 'id')::uuid
     where x ->> 'estado' <> 'excluido' and ((x ->> 'inicio')::date >= hoy_lima() - 45 or x ->> 'estado' = 'logro' and coalesce(x ->> 'botella_entregada_en', x #>> '{test,botella_entregada_en}') is null and x #>> '{test,estado}' in ('habilitado', 'aprobado'))
     order by i.persona_id, i.fecha desc) z
$function$;

-- Todo lo que necesita la página. Las personas, su puntaje y los reportes llegan aparte, con ci_tablero y ci_reportes.
-- bienvenida: si la promoción del mensaje 3 ya venció, y qué adjuntos son anteriores a la campaña de ahora.
create or replace function me_datos() returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare h date := hoy_lima(); cfg jsonb := coalesce((select valor from ci_reglas where id = 'motor'), '{}');
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede ver el motor de equipo.'; end if;
  perform hor_materializar(h, h + 21);
  return jsonb_build_object('hoy', h, 'ahora', to_char(now() at time zone 'America/Lima', 'HH24:MI'), 'lunes', h - ((extract(dow from h)::int + 6) % 7), 'cfg', cfg,
    'personas', coalesce((select jsonb_object_agg(m.persona_id, jsonb_strip_nulls(jsonb_build_object('e', m.estado, 'm', m.motivo, 'det', m.detalle, 'rev', m.revisar_el, 'd', m.donde, 'h', m.horario, 'bv', case when not m.bienvenida then false end, 'desde', (m.desde at time zone 'America/Lima')::date, 'en', m.actualizado_en))) from me_personas m), '{}'),
    'lugar', coalesce((select jsonb_object_agg(e.id, jsonb_build_array(me__donde(e), initcap(lower(coalesce(nullif(btrim(e.provincia), ''), e.departamento))))) from eq_personas e where e.activo and me__donde(e) is distinct from 'oficina'), '{}'),
    'nuevos', me__nuevos(),
    'asis', coalesce((select jsonb_object_agg(z.persona_id, z.l) from (select a.persona_id, jsonb_agg(jsonb_build_array(a.fecha, to_char(a.hora, 'HH24:MI'), a.evento_id, a.titulo, left(a.modo, 1)) order by a.fecha desc, a.hora desc) l from me__asistencias(h - coalesce((cfg ->> 'historial')::int, 120)) a group by 1) z), '{}'),
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'f', e.fecha, 'h', to_char(e.hora, 'HH24:MI'), 't', e.titulo, 'modo', e.modo, 'tipo', e.tipo, 'lugar', e.lugar, 'quien', e.facilitador, 'enlace', e.enlace, 'nota', e.nota, 'det', e.descripcion, 'asis', e.asistencia, 'activo', e.activo, 'fijo', e.plantilla_id is not null,
                                                         'n', (select count(*) from me__asistencias(h - 42) a where a.fecha = e.fecha and a.hora = e.hora), 'tomada', exists (select 1 from me_eventos t where t.evento_id = e.id)) order by e.fecha, e.hora) from hor_eventos e where e.fecha between h - 42 and h + 20), '[]'),
    'envios', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'p', v.persona_id, 'c', v.clave, 't', v.tipo, 'ev', v.evento_id, 'e', v.estado, 'en', v.en) order by v.en) from me_envios v where v.anulado_en is null and v.en > now() - interval '60 days'), '[]'),
    'temas', coalesce((select jsonb_agg(jsonb_build_array(a.persona_id, a.tema, a.momento) order by a.momento) from ci_avisos a where a.anulado_en is null and a.momento > now() - interval '45 days'), '[]'),
    'bandeja', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'p', b.persona_id, 't', b.tipo, 'txt', b.texto, 'de', b.origen, 'en', b.en) order by b.en) from me_bandeja b where b.resuelto_en is null), '[]'),
    'bienvenida', (select jsonb_build_object('n', a.data ->> 'promoNumero', 'precio', (a.data ->> 'promoPrecio')::numeric,
        'hasta', (select max(l.vigente_hasta) from productos p join listas_precios l on l.id = p.lista_id where p.precio = (a.data ->> 'promoPrecio')::numeric and p.nombre ~ ('#' || (a.data ->> 'promoNumero') || '\M')),
        'archivos', (select jsonb_agg(jsonb_build_object('n', d.nombre, 'dia', d.dia, 'f', d.actualizado_en::date) order by d.dia, d.orden) from wa_bv_adjuntos d where not d.borrado and d.dia in (3, 4, 5) and d.nombre ~* 'promoc|sorteo'
                       and d.actualizado_en::date < (select max(l.vigente_desde) from listas_precios l where l.activa and l.vigente_desde <= h and l.nombre ilike 'Especiales%'))) from wa_bv_ajustes a where a.id = 'vigente' and a.data ->> 'promoPrecio' ~ '^[0-9.]+$'),
    'vistos', coalesce((select jsonb_object_agg(v.clave, v.hasta) from me_vistos v where v.hasta >= h), '{}'),
    'respuestas', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'tema', r.tema, 'q', r.pregunta, 'r', r.respuesta, 'k', r.claves) order by r.tema, r.id) from me_respuestas r where r.activa), '[]'));
end $function$;

-- Los textos y los archivos de la bienvenida: los mismos de la página Bienvenida por WhatsApp
create or replace function me_bienvenida() returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede ver el motor de equipo.'; end if;
  return wa_bv_datos_int() || wa_bv_clases();
end $function$;

-- Entra, queda fuera o sale. La marca de Bienvenida (✓ / ✗) se mueve igual, para que las dos páginas digan lo mismo.
create or replace function me_estado(p_persona uuid, p_estado text, p_motivo text default null, p_detalle text default null, p_revisar date default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare era me_personas; ins uuid; r me_personas; marca boolean;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador decide quién va.'; end if;
  if p_estado not in ('dentro', 'fuera', 'pausa') then raise exception 'Estado no válido.'; end if;
  if not exists (select 1 from eq_personas where id = p_persona and not es_raiz) then raise exception 'No encuentro a esa persona.'; end if;
  select * into era from me_personas where persona_id = p_persona;
  insert into me_personas (persona_id, estado, motivo, detalle, revisar_el, por) values (p_persona, p_estado, nullif(btrim(p_motivo), ''), left(nullif(btrim(p_detalle), ''), 400), p_revisar, auth.uid())
  on conflict (persona_id) do update set estado = excluded.estado, motivo = excluded.motivo, detalle = excluded.detalle, revisar_el = excluded.revisar_el, por = excluded.por, actualizado_en = now(),
    bienvenida = me_personas.bienvenida and not (excluded.estado = 'dentro' and me_personas.estado = 'pausa'), desde = case when excluded.estado = 'dentro' and me_personas.estado <> 'dentro' then now() else me_personas.desde end
  returning * into r;
  insert into me_historia (persona_id, estado, motivo, detalle, por) values (p_persona, r.estado, r.motivo, r.detalle, auth.uid());
  select i.inscrito_id into ins from me__inscritos() i where i.persona_id = p_persona order by i.fecha desc limit 1;
  if ins is not null then
    select s.entra into marca from wa_secuencia s where s.tipo = 'asesor' and s.ref = ins order by s.id desc limit 1;
    if marca is distinct from (r.estado = 'dentro') then insert into wa_secuencia (tipo, ref, entra) values ('asesor', ins, r.estado = 'dentro'); end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('e', r.estado, 'm', r.motivo, 'det', r.detalle, 'rev', r.revisar_el, 'd', r.donde, 'h', r.horario, 'bv', case when not r.bienvenida then false end, 'desde', (r.desde at time zone 'America/Lima')::date, 'en', r.actualizado_en));
end $function$;

-- Desde dónde participa, en qué horario prefiere venir y cómo le habla Nelson
create or replace function me_ajustar(p_persona uuid, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede cambiar esto.'; end if;
  if not exists (select 1 from eq_personas where id = p_persona) then raise exception 'No encuentro a esa persona.'; end if;
  if p ?| array['donde', 'horario', 'revisar_el'] then
    update me_personas m set donde = case when p ? 'donde' then nullif(p ->> 'donde', '') else m.donde end, horario = case when p ? 'horario' then nullif(p ->> 'horario', '') else m.horario end,
           revisar_el = case when p ? 'revisar_el' then nullif(p ->> 'revisar_el', '')::date else m.revisar_el end, actualizado_en = now(), por = auth.uid() where m.persona_id = p_persona;
    if not found then raise exception 'Primero dile si entra al motor.'; end if;
  end if;
  if p ?| array['trato', 'llaman', 'genero'] then
    insert into ci_personas (persona_id, trato, llaman, genero) values (p_persona, nullif(p ->> 'trato', ''), left(nullif(btrim(p ->> 'llaman'), ''), 40), nullif(p ->> 'genero', ''))
    on conflict (persona_id) do update set trato = coalesce(excluded.trato, ci_personas.trato), llaman = coalesce(excluded.llaman, ci_personas.llaman), genero = coalesce(excluded.genero, ci_personas.genero), actualizado_en = now();
  end if;
  return jsonb_build_object('ok', true);
end $function$;

-- Marcar o quitar a alguien de una asistencia. Un nuevo en la oficina se anota en Nivel Cero, que es donde se cuentan sus clases.
create or replace function me_asistio(p_evento uuid, p_persona uuid, p_presente boolean default true) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare e hor_eventos; ins uuid; r jsonb;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede tomar asistencia.'; end if;
  select * into e from hor_eventos where id = p_evento;
  if e.id is null then raise exception 'No encuentro ese evento.'; end if;
  if e.fecha > hoy_lima() then raise exception 'Ese evento todavía no ocurre.'; end if;
  if e.n0_clase_id is not null then select i.inscrito_id into ins from me__inscritos() i where i.persona_id = p_persona order by i.fecha desc limit 1; end if;
  if p_presente then
    if ins is not null then
      insert into n0_asistencias (clase_id, inscrito_id, presente) values (e.n0_clase_id, ins, true) on conflict (clase_id, inscrito_id) do update set presente = true, marcado_en = now() where not n0_asistencias.presente;
    else
      insert into me_asistencias (evento_id, persona_id, por) values (e.id, p_persona, auth.uid()) on conflict (evento_id, persona_id) do update set presente = true, marcado_en = now(), por = auth.uid();
    end if;
    insert into me_eventos (evento_id, por) values (e.id, auth.uid()) on conflict do nothing;
  else
    update me_asistencias set presente = false, marcado_en = now(), por = auth.uid() where evento_id = e.id and persona_id = p_persona and presente;
    update n0_asistencias a set presente = false, marcado_en = now() from me__inscritos() i where a.clase_id = e.n0_clase_id and a.inscrito_id = i.inscrito_id and i.persona_id = p_persona and a.presente;
  end if;
  if ins is not null then r := n0_inscritos_json(ins) -> 0; end if;
  return jsonb_build_object('n', (select count(*) from me__asistencias(e.fecha) a where a.fecha = e.fecha and a.hora = e.hora),
    'nuevo', case when r is not null then jsonb_build_object('clases', (r ->> 'validas')::int, 'estado', r ->> 'estado', 'vence', r ->> 'vence', 'test', jsonb_strip_nulls(jsonb_build_object('e', r #>> '{test,estado}', 'hasta', r #>> '{test,hasta}', 'en', r #>> '{test,aprobado_en}'))) end);
end $function$;

-- «Ya tomé la asistencia» (también cuando no vino nadie)
create or replace function me_evento_tomado(p_evento uuid) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede tomar asistencia.'; end if;
  insert into me_eventos (evento_id, por) values (p_evento, auth.uid()) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $function$;

-- «Qué haremos» y el enlace del Zoom, que salen en la invitación. Fechas, horas y actividades nuevas se cambian solo en el horario de Entrenamientos.
create or replace function me_evento_guardar(p_id uuid, p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r hor_eventos;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede cambiar esto.'; end if;
  if nullif(btrim(p ->> 'enlace'), '') is not null and btrim(p ->> 'enlace') !~* '^https?://[^\s]+$' then raise exception 'El enlace tiene que empezar con https://'; end if;
  update hor_eventos e set enlace = case when p ? 'enlace' then nullif(btrim(p ->> 'enlace'), '') else e.enlace end, nota = case when p ? 'nota' then left(nullif(btrim(p ->> 'nota'), ''), 300) else e.nota end, actualizado_en = now()
   where e.id = p_id returning * into r;
  if r.id is null then raise exception 'No encuentro esa actividad.'; end if;
  return jsonb_build_object('ok', true, 'enlace', r.enlace, 'nota', r.nota);
end $function$;
-- «Ya se lo envié» o «No va». Lo enviado queda también en los avisos del cierre y, si es del Nivel Cero o de la bienvenida, en sus mensajes.
create or replace function me_enviar(p_persona uuid, p_clave text, p_tipo text, p_tema text default null, p_texto text default null, p_evento uuid default null, p_estado text default 'enviado', p_paso text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare av bigint; n0 uuid; ins uuid; v me_envios;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede anotar un mensaje.'; end if;
  if p_estado not in ('enviado', 'no_va') then raise exception 'Estado no válido.'; end if;
  if coalesce(p_clave, '') !~ '^[a-z0-9_]{2,20}(:.{1,60})?$' then raise exception 'Falta qué mensaje es.'; end if;
  if not exists (select 1 from eq_personas where id = p_persona) then raise exception 'No encuentro a esa persona.'; end if;
  select * into v from me_envios where persona_id = p_persona and clave = p_clave and anulado_en is null;
  if v.estado = 'enviado' then return jsonb_build_object('ok', true, 'id', v.id, 'en', v.en, 'ya', true); end if;
  if v.id is not null then update me_envios set anulado_en = now() where id = v.id; end if;
  if p_estado = 'enviado' then
    insert into ci_avisos (ind, persona_id, tema, texto, canal, por) values (periodo_indice(hoy_lima()), p_persona, left(coalesce(nullif(btrim(p_tema), ''), 'Mensaje'), 60), left(p_texto, 4000), 'whatsapp', auth.uid()) returning id into av;
  end if;
  if p_paso is not null then
    select i.inscrito_id into ins from me__inscritos() i where i.persona_id = p_persona order by i.fecha desc limit 1;
    if ins is not null and not exists (select 1 from n0_mensajes m where m.inscrito_id = ins and m.paso = p_paso and not m.anulado) then
      insert into n0_mensajes (inscrito_id, paso, modo, texto) values (ins, p_paso, case when p_estado = 'enviado' then 'whatsapp' else 'omitido' end, left(nullif(btrim(p_texto), ''), 1500)) returning id into n0;
    end if;
  end if;
  insert into me_envios (persona_id, clave, tipo, evento_id, estado, texto, por, aviso_id, n0_id) values (p_persona, p_clave, left(p_tipo, 20), p_evento, p_estado, left(p_texto, 4000), auth.uid(), av, n0) returning * into v;
  return jsonb_build_object('ok', true, 'id', v.id, 'en', v.en);
end $function$;

create or replace function me_enviar_deshacer(p_id bigint) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v me_envios;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede anotar un mensaje.'; end if;
  update me_envios set anulado_en = now() where id = p_id and anulado_en is null returning * into v;
  if v.aviso_id is not null then update ci_avisos set anulado_en = now() where id = v.aviso_id and anulado_en is null; end if;
  if v.n0_id is not null then update n0_mensajes set anulado = true where id = v.n0_id; end if;
  return jsonb_build_object('ok', v.id is not null);
end $function$;

-- Cómo estaba el borrador antes de que Nelson lo cambiara: para aprender de sus correcciones
create or replace function me_borrador(p_id bigint, p_borrador text) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede anotar un mensaje.'; end if;
  update me_envios set borrador = left(nullif(btrim(p_borrador), ''), 4000) where id = p_id and anulado_en is null;
  return jsonb_build_object('ok', found);
end $function$;
-- La bandeja: anotar algo que preguntaron, cerrarlo y, si sirve para otras personas, guardarlo entre las respuestas
create or replace function me_preguntar(p_persona uuid, p_texto text, p_tipo text default 'pregunta') returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v bigint;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede usar la bandeja.'; end if;
  if coalesce(btrim(p_texto), '') = '' then raise exception 'Escribe qué preguntó.'; end if;
  insert into me_bandeja (persona_id, tipo, texto, por) values (p_persona, coalesce(nullif(p_tipo, ''), 'pregunta'), left(btrim(p_texto), 600), auth.uid()) returning id into v;
  return jsonb_build_object('ok', true, 'id', v, 'en', now());
end $function$;
create or replace function me_resolver(p_id bigint, p_respuesta text default null, p_pregunta text default null, p_tema text default null) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare b me_bandeja; r bigint;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede usar la bandeja.'; end if;
  update me_bandeja set resuelto_en = now(), respuesta = left(nullif(btrim(p_respuesta), ''), 1500) where id = p_id and resuelto_en is null returning * into b;
  if b.id is not null and nullif(btrim(p_pregunta), '') is not null and nullif(btrim(p_respuesta), '') is not null then
    insert into me_respuestas (tema, pregunta, respuesta, por) values (coalesce(nullif(btrim(p_tema), ''), 'Otros'), left(btrim(p_pregunta), 200), left(btrim(p_respuesta), 1500), auth.uid()) returning id into r;
  end if;
  return jsonb_build_object('ok', b.id is not null, 'respuesta', r);
end $function$;
create or replace function me_respuesta_guardar(p_id bigint, p_respuesta text, p_activa boolean default true) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede cambiar las respuestas.'; end if;
  update me_respuestas set respuesta = coalesce(left(nullif(btrim(p_respuesta), ''), 1500), respuesta), activa = coalesce(p_activa, activa), actualizado_en = now(), por = auth.uid() where id = p_id;
  return jsonb_build_object('ok', found);
end $function$;
-- «Después»: una decisión calculada se esconde hasta ese día
create or replace function me_visto(p_clave text, p_hasta date) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede usar la bandeja.'; end if;
  insert into me_vistos (clave, hasta, por) values (left(p_clave, 120), least(p_hasta, hoy_lima() + 400), auth.uid()) on conflict (clave) do update set hasta = excluded.hasta, en = now(), por = excluded.por;
  return jsonb_build_object('ok', true);
end $function$;

-- Lo que espera una decisión, contado por la base: lo usan «Hoy», en el inicio de la plataforma, y Claude
create or replace function me__pendientes() returns jsonb language sql stable security definer set search_path to 'public' as $function$
  with h as (select hoy_lima() d, coalesce((select (valor ->> 'desde')::date from ci_reglas where id = 'motor'), hoy_lima()) desde)
  select jsonb_build_object(
    'nuevos', (select count(*) from jsonb_each(me__nuevos()) n(k, j) where not exists (select 1 from me_personas m where m.persona_id = n.k::uuid) and (n.j ->> 'sec') is distinct from 'false' and (n.j ->> 'ini')::date >= (select d from h) - 45),
    'asistencias', (select count(*) from hor_eventos e, h where e.activo and e.modo <> 'zoom' and e.fecha >= h.desde and (e.fecha < h.d or e.fecha = h.d and e.hora < ((now() at time zone 'America/Lima')::time - interval '2 hours')) and not exists (select 1 from me_eventos t where t.evento_id = e.id)
                      and not exists (select 1 from n0_asistencias a where a.clase_id = e.n0_clase_id and a.presente)),
    'preguntas', (select count(*) from me_bandeja where resuelto_en is null),
    'revisar', (select count(*) from me_personas m, h where m.estado = 'pausa' and m.revisar_el <= h.d))
$function$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure::text firma, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'me\_%' loop
    execute 'revoke all on function ' || f.firma || ' from public, anon, authenticated';
    if f.proname not like 'me\_\_%' then execute 'grant execute on function ' || f.firma || ' to authenticated'; end if;
  end loop;
end $$;

-- «Hoy», en el inicio de la plataforma: asistencias por tomar, afiliados nuevos por decidir, preguntas y pausas por revisar.
-- Se agrega a hoy_items_v2 tal como está en la base, por su ancla, para no pisar lo que otros módulos pusieron.
do $do$
declare f text := pg_get_functiondef('hoy_items_v2'::regproc); a text := E'  -- ---- Cierre del período (solo admin): cuánto falta'; c text := $c$'id','cierre','modulo','Cierre del período',$c$; d text := $d$'Ahí ves quién está por ganar, por ascender o por perder algo.'$d$; n text := $n$  -- ---- Motor de equipo (solo admin): asistencias por tomar, afiliados nuevos por decidir, preguntas y pausas por revisar ----
  if p_rol = 'admin' then
    begin
      declare q jsonb := me__pendientes();
      begin
        v_a := (q->>'asistencias')::int; v_n := (q->>'nuevos')::int; v_c := (q->>'preguntas')::int; v_d := (q->>'revisar')::int;
        if v_a + v_n + v_c + v_d > 0 then
          v_items := v_items || jsonb_build_array(jsonb_build_object(
            'id','motor-equipo','modulo','Motor de equipo','nivel', case when v_a + v_c > 0 then 'medio' else 'info' end,
            'titulo', 'En tu equipo: ' || lista_es(array_remove(array[
              case when v_a > 0 then v_a || case when v_a = 1 then ' asistencia por tomar' else ' asistencias por tomar' end end,
              case when v_n > 0 then v_n || case when v_n = 1 then ' afiliado nuevo por decidir' else ' afiliados nuevos por decidir' end end,
              case when v_c > 0 then v_c || case when v_c = 1 then ' pregunta sin respuesta' else ' preguntas sin respuesta' end end,
              case when v_d > 0 then v_d || case when v_d = 1 then ' persona en pausa por revisar' else ' personas en pausa por revisar' end end], null)),
            'detalle','Los mensajes de hoy salen en Enviar y lo que te toca decidir, en la bandeja.','enlace','cierre'));
        end if;
      end;
    exception when others then null;
    end;
  end if;

$n$;
begin
  if position('motor-equipo' in f) > 0 then return; end if;
  if position(a in f) = 0 or position(c in f) = 0 or position(d in f) = 0 then raise exception 'no encuentro el lugar'; end if;
  f := replace(f, a, n || a); f := replace(f, c, $c$'id','cierre','modulo','Motor de equipo',$c$); f := replace(f, d, $d$'En Período ves quién está por ganar, por ascender o por perder algo.'$d$);
  execute f;
end $do$;
update plataforma_modulos set nombre = 'Motor de equipo', descripcion = 'A quién escribirle hoy, quién vino a la oficina y qué te toca decidir. También el cierre del período.' where id = 'cierre';

-- Quién empezó: se cargó una sola vez en la base, el 01/01/2027. Dentro, a quienes Nelson ya les había escrito el 30/12/2026; fuera, los marcados ✗ en Bienvenida;
-- en pausa, quien tuvo una mala experiencia; y los afiliados nuevos, por decidir en la bandeja. Las respuestas de me_respuestas también se cargaron ahí: este repositorio es público.

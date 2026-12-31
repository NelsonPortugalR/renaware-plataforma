-- Entrenamientos: tres niveles, básico, intermedio y avanzado (Nelson, 31/12/2026, 6:23).
-- «Conoce los productos que esté dentro de entrenamiento básico, después de bienvenida; luego entrenamiento intermedio iría: citas,
-- presentaciones, cierre, después del sí; entrenamiento avanzado: domina los productos, cobra tus comisiones, crece tu negocio».
--
-- Hasta hoy un módulo podía ir dentro de otro un solo nivel. Ahora son hasta tres (Entrenamiento avanzado › Domina los productos ›
-- Ollas), y dentro de un módulo sus lecciones y sus submódulos comparten un solo orden, para que «Conoce los productos» vaya justo
-- después de la lección «Bienvenida».
-- Se corre por partes: la 1 sirve también con la página anterior; la 2 y la 3, cuando la página nueva ya está publicada.
-- Correrlo dos veces no duplica nada. Más adelante no conviene repetir la parte 2: repondría este orden.

-- ---------- 1. Las funciones ----------
-- ent_arbol: los módulos con su nivel, su ruta («Entrenamiento avanzado › Domina los productos › Ollas») y su lugar en el orden
-- general. p_todo = false: solo lo que ve un asesor (si uno está oculto, tampoco sale lo que lleva dentro). Es interna.
create or replace function public.ent_arbol(p_todo boolean)
returns table (id uuid, nivel integer, ruta text, lugar integer[])
language sql
stable
set search_path to 'public'
as $function$
  with recursive a as (
    select m.id, 1 as nivel, m.titulo as ruta, array[m.orden] as lugar
      from ent_modulos m
     where m.padre_id is null and not m.borrado and (p_todo or (m.activo and 'asesor' = any (m.roles)))
    union all
    select m.id, a.nivel + 1, a.ruta || ' › ' || m.titulo, a.lugar || m.orden
      from ent_modulos m join a on m.padre_id = a.id
     where not m.borrado and (p_todo or (m.activo and 'asesor' = any (m.roles))))
  select a.id, a.nivel, a.ruta, a.lugar from a
$function$;
revoke all on function public.ent_arbol(boolean) from public, anon, authenticated;

-- ent_modulo_cabe: nulo si el módulo (con lo que lleva dentro) puede ir en ese lugar; si no, por qué no. Es interna.
create or replace function public.ent_modulo_cabe(p_id uuid, p_padre uuid)
returns text
language plpgsql
stable
set search_path to 'public'
as $function$
declare v_nivel integer; v_alto integer := 1; v_adentro boolean := false;
begin
  if p_padre is null then return null; end if;
  if p_padre = p_id then return 'Elige otro modulo: este no puede ir dentro del mismo'; end if;
  select a.nivel into v_nivel from ent_arbol(true) a where a.id = p_padre;
  if v_nivel is null then return 'El modulo donde va no existe'; end if;
  if p_id is not null then
    with recursive d as (
      select p_id as id, 1 as n
      union all
      select m.id, d.n + 1 from ent_modulos m join d on m.padre_id = d.id where not m.borrado)
    select max(d.n), bool_or(d.id = p_padre) into v_alto, v_adentro from d;
  end if;
  if v_adentro then return 'Elige otro modulo: ese ya va dentro de este'; end if;
  if v_nivel + v_alto > 3 then return 'Ahi no cabe: son hasta tres niveles, uno dentro de otro'; end if;
  return null;
end $function$;
revoke all on function public.ent_modulo_cabe(uuid, uuid) from public, anon, authenticated;

-- ent_orden_siguiente: el lugar al final de un módulo, contando sus lecciones y sus submódulos (nulo: entre los principales). Es interna.
create or replace function public.ent_orden_siguiente(p_modulo uuid, p_menos uuid default null)
returns integer
language sql
stable
set search_path to 'public'
as $function$
  select 1 + greatest(
    coalesce((select max(m.orden) from ent_modulos m where not m.borrado and m.padre_id is not distinct from p_modulo and m.id is distinct from p_menos), 0),
    coalesce((select max(l.orden) from ent_lecciones l where not l.borrada and l.modulo_id = p_modulo and l.id is distinct from p_menos), 0))
$function$;
revoke all on function public.ent_orden_siguiente(uuid, uuid) from public, anon, authenticated;

-- ent_modulo_guardar: un módulo puede ir dentro de otro que ya va dentro de uno. Al cambiar de lugar, va al final de donde llega.
create or replace function public.ent_modulo_guardar(p_token uuid, p_id uuid, p_datos jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r ent_modulos; v_padre uuid; v_cambia boolean := false; v_no text;
begin
  if not public.es_admin(p_token) then raise exception 'Sesion invalida'; end if;
  if p_datos is null or jsonb_typeof(p_datos) <> 'object' then raise exception 'Datos no validos'; end if;
  if p_datos ? 'padre_id' then
    v_cambia := true;
    v_padre := nullif(btrim(coalesce(p_datos->>'padre_id', '')), '')::uuid;
    v_no := ent_modulo_cabe(p_id, v_padre);
    if v_no is not null then raise exception '%', v_no; end if;
  end if;
  if p_id is null then
    if coalesce(btrim(p_datos->>'titulo'), '') = '' then raise exception 'Falta el titulo del modulo'; end if;
    insert into ent_modulos (titulo, descripcion, padre_id, orden, activo)
    values (left(btrim(p_datos->>'titulo'), 120), nullif(btrim(coalesce(p_datos->>'descripcion', '')), ''), v_padre,
            coalesce((p_datos->>'orden')::int, ent_orden_siguiente(v_padre)),
            coalesce((p_datos->>'activo')::boolean, true))
    returning * into r;
  else
    update ent_modulos m set
      titulo = case when p_datos ? 'titulo' then left(btrim(p_datos->>'titulo'), 120) else m.titulo end,
      descripcion = case when p_datos ? 'descripcion' then nullif(btrim(coalesce(p_datos->>'descripcion', '')), '') else m.descripcion end,
      padre_id = case when v_cambia then v_padre else m.padre_id end,
      orden = case when p_datos ? 'orden' then (p_datos->>'orden')::int
                   when v_cambia and v_padre is distinct from m.padre_id then ent_orden_siguiente(v_padre, m.id)
                   else m.orden end,
      activo = case when p_datos ? 'activo' then (p_datos->>'activo')::boolean else m.activo end,
      actualizado_en = now()
    where m.id = p_id and not m.borrado returning * into r;
    if not found then raise exception 'El modulo no existe'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'titulo', r.titulo, 'descripcion', r.descripcion, 'padre_id', r.padre_id, 'orden', r.orden, 'activo', r.activo);
end $function$;

-- ent_leccion_guardar: la lección nueva, y la que se cambia de módulo, van al final de su módulo (contando los submódulos).
-- Como las tres de abajo, se parcha la definición viva; si las anclas no aparecen una sola vez, falla sin cambiar nada.
do $$
declare
  d text := pg_get_functiondef('public.ent_leccion_guardar(uuid,uuid,jsonb)'::regprocedure);
  a1 text := $a$(select coalesce(max(orden), 0) + 1 from ent_lecciones where modulo_id = v_mod and not borrada)$a$;
  n1 text := $n$ent_orden_siguiente(v_mod)$n$;
  a2 text := $a$orden = case when p_datos ? 'orden' then (p_datos->>'orden')::int else l.orden end,$a$;
  n2 text := $n$orden = case when p_datos ? 'orden' then (p_datos->>'orden')::int
                   when p_datos ? 'modulo_id' and (p_datos->>'modulo_id')::uuid is distinct from l.modulo_id then ent_orden_siguiente((p_datos->>'modulo_id')::uuid, l.id)
                   else l.orden end,$n$;
begin
  if position('ent_orden_siguiente' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a1, ''))) / length(a1) <> 1 or (length(d) - length(replace(d, a2, ''))) / length(a2) <> 1 then
    raise exception 'ent_leccion_guardar: las anclas del orden no aparecen una sola vez';
  end if;
  execute replace(replace(d, a1, n1), a2, n2);
end $$;

-- ent_datos: si un módulo está oculto, a la asesora no le llega nada de lo que lleva dentro, a cualquier nivel.
do $$
declare
  d text := pg_get_functiondef('public.ent_datos(uuid)'::regprocedure);
  a text := $a$from ent_modulos m where not m.borrado and (v_rol = 'admin' or (m.activo and 'asesor' = any(m.roles)))
        and (m.padre_id is null or exists (select 1 from ent_modulos mp where mp.id = m.padre_id and not mp.borrado
                                            and (v_rol = 'admin' or (mp.activo and 'asesor' = any(mp.roles)))))$a$;
  n text := $n$from ent_modulos m where m.id in (select t.id from ent_arbol(v_rol = 'admin') t)$n$;
begin
  if position('ent_arbol' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise exception 'ent_datos: el ancla de los modulos no aparece una sola vez';
  end if;
  execute replace(d, a, n);
end $$;

-- ent_borrar: con un módulo se va todo lo que lleva dentro, a cualquier nivel (marcado, no borrado).
do $$
declare
  d text := pg_get_functiondef('public.ent_borrar(uuid,text,uuid)'::regprocedure);
  a text := $a$update ent_lecciones set borrada = true where modulo_id = p_id;
    update ent_lecciones set borrada = true where modulo_id in (select x.id from ent_modulos x where x.padre_id = p_id);
    update ent_modulos set borrado = true, actualizado_en = now() where padre_id = p_id and not borrado;$a$;
  n text := $n$with recursive x as (select p_id as id union select m.id from ent_modulos m join x on m.padre_id = x.id)
    update ent_lecciones set borrada = true where modulo_id in (select x.id from x);
    with recursive x as (select p_id as id union select m.id from ent_modulos m join x on m.padre_id = x.id)
    update ent_modulos set borrado = true, actualizado_en = now() where id in (select x.id from x) and not borrado;$n$;
begin
  if position('with recursive x' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise exception 'ent_borrar: el ancla del modulo no aparece una sola vez';
  end if;
  execute replace(d, a, n);
end $$;

-- ent_ordenar: «contenido» ordena juntas las lecciones y los submódulos de un módulo.
do $$
declare
  d text := pg_get_functiondef('public.ent_ordenar(uuid,text,uuid[])'::regprocedure);
  a text := $a$if p_que = 'modulo' then update ent_modulos set orden = i where id = p_ids[i];$a$;
  n text := $n$if p_que = 'contenido' then      -- un id es de una lección o de un submódulo, nunca de los dos
      update ent_lecciones set orden = i where id = p_ids[i];
      update ent_modulos set orden = i where id = p_ids[i];
    elsif p_que = 'modulo' then update ent_modulos set orden = i where id = p_ids[i];$n$;
begin
  if position($p$'contenido'$p$ in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise exception 'ent_ordenar: el ancla no aparece una sola vez';
  end if;
  execute replace(d, a, n);
end $$;

comment on column ent_modulos.padre_id is
  'Módulo dentro del cual va este (hasta tres niveles, ver ent_modulo_cabe). Nulo: es un módulo principal.';

-- ---------- 2. Los datos: básico, intermedio y avanzado (con la página nueva ya publicada) ----------
do $$
declare
  v_b uuid := '71fe73ff-de66-4939-b7eb-a89073270e77';      -- Entrenamiento básico
  v_i uuid := 'd70d3d64-af29-4364-b2ec-2ccb4ae1c6a0';      -- Entrenamiento intermedio (nuevo)
  v_a uuid := 'de68d235-f142-4933-a567-252e947e5590';      -- Entrenamiento avanzado (nuevo)
begin
  insert into ent_modulos (id, titulo, descripcion, orden) values
    (v_i, 'Entrenamiento intermedio', 'La cita, la presentación, el cierre y después del sí.', 2),
    (v_a, 'Entrenamiento avanzado', 'Domina los productos, cobra y haz crecer tu negocio.', 3)
  on conflict (id) do nothing;
  update ent_modulos set descripcion = 'Para arrancar: los productos, los precios y el Empiece Ya.', actualizado_en = now()
   where id = v_b and descripcion = 'Lo primero que necesita un asesor nuevo para arrancar.';

  update ent_modulos m set padre_id = x.padre, orden = x.orden, actualizado_en = now()
    from (values
      (v_b, null::uuid, 1),
      ('688dd36c-8c47-4488-81a2-efa93d05a085'::uuid, v_b, 2),      -- Conoce los productos, después de «Bienvenida»
      ('c89270f6-89b4-496b-9ea7-1cd4cd2aa147'::uuid, v_i, 1),      -- Consigue citas
      ('97a37b62-4b35-4f28-a66c-54345570fe3d'::uuid, v_i, 2),      -- Haz la presentación
      ('7136bd0e-ce4c-434c-8314-f46212070490'::uuid, v_i, 3),      -- Cierra la venta
      ('0320387a-de11-40d3-9c0a-7e3eeb870d93'::uuid, v_i, 4),      -- Después del sí
      ('729ff3a0-e0ba-435e-8d99-17ca0b1cd6a1'::uuid, v_a, 1),      -- Domina los productos (con sus seis submódulos)
      ('81971741-df7c-4943-9d56-fcd56d197098'::uuid, v_a, 2),      -- Cobra tus comisiones
      ('65f0e01d-8652-4471-9a31-67d12ee1105f'::uuid, v_a, 3),      -- Crece tu negocio
      ('358f6e47-e058-4cc3-850a-a3151472fcd3'::uuid, null::uuid, 4)      -- Guardado para después (oculto)
    ) x(id, padre, orden)
   where m.id = x.id and (m.padre_id is distinct from x.padre or m.orden is distinct from x.orden);

  update ent_lecciones l set orden = x.orden, actualizado_en = now()
    from (values ('Bienvenida', 1), ('Listas de precios y promociones', 3), ('Programa Empiece Ya', 4), ('Autocompra y comisiones', 5)) x(titulo, orden)
   where l.modulo_id = v_b and not l.borrada and l.titulo = x.titulo and l.orden is distinct from x.orden;

  if (select count(*) from ent_arbol(false)) <> 17 or (select count(*) from ent_arbol(false) t where t.nivel = 1) <> 3
     or (select max(t.nivel) from ent_arbol(true) t) <> 3 then
    raise exception 'Los modulos no quedaron como se esperaba: 3 principales y 14 dentro, en tres niveles';
  end if;
end $$;

-- ---------- 3. El chat: la herramienta de lecciones sigue el mismo árbol ----------
update chat_herramientas set actualizado_en = now(), sql = $sql$
select a.ruta as modulo, l.titulo as leccion, l.descripcion,
       string_agg(r.tipo || case when r.url is not null then ' (enlace)' else '' end, ', ' order by r.orden) filter (where r.id is not null) as materiales,
       (select count(*) from ent_progreso p where p.leccion_id = l.id and p.completado_en is not null) as completaron
from ent_arbol(false) a
join ent_lecciones l on l.modulo_id = a.id and not l.borrada and l.activo
left join ent_recursos r on r.leccion_id = l.id and not r.borrado and r.activo
where (coalesce($1->>'q', '') = '' or unaccent_safe(a.ruta || ' ' || l.titulo || ' ' || coalesce(l.descripcion, '')) ilike '%' || unaccent_safe($1->>'q') || '%')
group by a.id, a.ruta, a.lugar, l.id
order by a.lugar || l.orden, l.titulo
   $sql$
 where proyecto = 'renaware' and nombre = 'entrenamientos_lecciones';

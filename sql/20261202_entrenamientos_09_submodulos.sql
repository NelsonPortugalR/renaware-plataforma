-- Entrenamientos: submódulos, y los ocho módulos en el orden de Nelson.
-- Nelson vio la sección del archivo 08 (un título con los seis módulos de producto debajo) y pidió otra cosa
-- (2/12/2026): que sea UN módulo y que al entrar se vean los productos como submódulos, cada uno con sus
-- lecciones; y el orden: Empieza bien, Conoce los productos, Consigue citas, Haz la presentación,
-- Cierra la venta, Cobra tus comisiones, Crece tu negocio y Desarrolla tu liderazgo.
-- Un módulo puede ir dentro de otro (ent_modulos.padre_id), un solo nivel. La sección del 08 queda sin uso.
-- La herramienta del chat que lista las lecciones pasa a seguir ese árbol (parte 4).
-- Correrlo dos veces seguidas no duplica nada. Más adelante no conviene repetir la parte 3: repondría este
-- orden y fallaría a propósito si para entonces hay otro número de módulos.

-- ---------- 1. La estructura ----------
alter table ent_modulos add column if not exists padre_id uuid references ent_modulos(id);
comment on column ent_modulos.padre_id is
  'Módulo dentro del cual va este (un solo nivel). Nulo: es un módulo principal.';
comment on column ent_modulos.seccion is
  'Sin uso desde el 2/12/2026: los módulos van dentro de otro con padre_id. Pendiente de borrar.';
create index if not exists ent_modulos_padre_idx on ent_modulos (padre_id) where padre_id is not null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'ent_modulos_padre_distinto') then
    alter table ent_modulos add constraint ent_modulos_padre_distinto check (padre_id is null or padre_id <> id);
  end if;
end $$;

-- ---------- 2. Las funciones ----------
-- ent_modulo_guardar: acepta «padre_id» (vacío = módulo principal) y lo devuelve. El de arriba tiene que ser
-- un módulo principal, y un módulo que ya tiene otros dentro no puede ir dentro de otro. Al cambiar de lugar,
-- va al final de donde llega. Ya no toca la sección.
create or replace function public.ent_modulo_guardar(p_token uuid, p_id uuid, p_datos jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r ent_modulos; v_padre uuid; v_cambia boolean := false;
begin
  if not public.es_admin(p_token) then raise exception 'Sesion invalida'; end if;
  if p_datos is null or jsonb_typeof(p_datos) <> 'object' then raise exception 'Datos no validos'; end if;
  if p_datos ? 'padre_id' then
    v_cambia := true;
    v_padre := nullif(btrim(coalesce(p_datos->>'padre_id', '')), '')::uuid;
    if v_padre is not null then
      if v_padre = p_id then raise exception 'Elige otro modulo: este no puede ir dentro del mismo'; end if;
      if not exists (select 1 from ent_modulos where id = v_padre and not borrado and padre_id is null) then
        raise exception 'El modulo donde va no existe o ya va dentro de otro';
      end if;
      if p_id is not null and exists (select 1 from ent_modulos where padre_id = p_id and not borrado) then
        raise exception 'Este modulo tiene otros dentro: no puede ir dentro de otro';
      end if;
    end if;
  end if;
  if p_id is null then
    if coalesce(btrim(p_datos->>'titulo'), '') = '' then raise exception 'Falta el titulo del modulo'; end if;
    insert into ent_modulos (titulo, descripcion, padre_id, orden, activo)
    values (left(btrim(p_datos->>'titulo'), 120), nullif(btrim(coalesce(p_datos->>'descripcion', '')), ''), v_padre,
            coalesce((p_datos->>'orden')::int,
                     (select coalesce(max(x.orden), 0) + 1 from ent_modulos x where not x.borrado and x.padre_id is not distinct from v_padre)),
            coalesce((p_datos->>'activo')::boolean, true))
    returning * into r;
  else
    update ent_modulos m set
      titulo = case when p_datos ? 'titulo' then left(btrim(p_datos->>'titulo'), 120) else m.titulo end,
      descripcion = case when p_datos ? 'descripcion' then nullif(btrim(coalesce(p_datos->>'descripcion', '')), '') else m.descripcion end,
      padre_id = case when v_cambia then v_padre else m.padre_id end,
      orden = case when p_datos ? 'orden' then (p_datos->>'orden')::int
                   when v_cambia and v_padre is distinct from m.padre_id then
                     (select coalesce(max(x.orden), 0) + 1 from ent_modulos x where not x.borrado and x.id <> m.id and x.padre_id is not distinct from v_padre)
                   else m.orden end,
      activo = case when p_datos ? 'activo' then (p_datos->>'activo')::boolean else m.activo end,
      actualizado_en = now()
    where m.id = p_id and not m.borrado returning * into r;
    if not found then raise exception 'El modulo no existe'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'titulo', r.titulo, 'descripcion', r.descripcion, 'padre_id', r.padre_id, 'orden', r.orden, 'activo', r.activo);
end $function$;

-- ent_datos: cada módulo lleva su «padre_id» (ya no la sección) y a la asesora no le llega un submódulo cuyo
-- módulo está oculto. Se parcha la definición viva; si las anclas no aparecen una sola vez, falla sin cambiar nada.
do $$
declare
  d text := pg_get_functiondef('public.ent_datos(uuid)'::regprocedure);
  a1 text := $a$'descripcion', m.descripcion, 'orden', m.orden, 'activo', m.activo,$a$;
  n1 text := $n$'descripcion', m.descripcion, 'padre_id', m.padre_id, 'orden', m.orden, 'activo', m.activo,$n$;
  a2 text := $a$from ent_modulos m where not m.borrado and (v_rol = 'admin' or (m.activo and 'asesor' = any(m.roles)))$a$;
  n2 text := $n$from ent_modulos m where not m.borrado and (v_rol = 'admin' or (m.activo and 'asesor' = any(m.roles)))
        and (m.padre_id is null or exists (select 1 from ent_modulos mp where mp.id = m.padre_id and not mp.borrado
                                            and (v_rol = 'admin' or (mp.activo and 'asesor' = any(mp.roles)))))$n$;
begin
  if position($p$'padre_id', m.padre_id$p$ in d) > 0 then return; end if;
  d := replace(d, $s$'seccion', m.seccion, $s$, '');
  if (length(d) - length(replace(d, a1, ''))) / length(a1) <> 1 or (length(d) - length(replace(d, a2, ''))) / length(a2) <> 1 then
    raise exception 'ent_datos: las anclas del modulo no aparecen una sola vez';
  end if;
  execute replace(replace(d, a1, n1), a2, n2);
end $$;

-- ent_borrar: al borrar un módulo se van también sus submódulos y las lecciones de ellos (marcados, no borrados).
do $$
declare
  d text := pg_get_functiondef('public.ent_borrar(uuid,text,uuid)'::regprocedure);
  a text := $a$update ent_lecciones set borrada = true where modulo_id = p_id;$a$;
  n text := $n$update ent_lecciones set borrada = true where modulo_id = p_id;
    update ent_lecciones set borrada = true where modulo_id in (select x.id from ent_modulos x where x.padre_id = p_id);
    update ent_modulos set borrado = true, actualizado_en = now() where padre_id = p_id and not borrado;$n$;
begin
  if position('where padre_id = p_id and not borrado' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then
    raise exception 'ent_borrar: el ancla del modulo no aparece una sola vez';
  end if;
  execute replace(d, a, n);
end $$;

-- ---------- 3. Los datos: «Conoce los productos» con sus seis submódulos, y los ocho en su orden ----------
do $$
declare v_padre uuid;
begin
  select id into v_padre from ent_modulos where not borrado and padre_id is null and titulo = 'Conoce los productos';
  if v_padre is null then
    insert into ent_modulos (titulo, descripcion, orden)
    values ('Conoce los productos', 'Uso, cuidados, repuestos y reparaciones de cada producto.', 2) returning id into v_padre;
  end if;

  update ent_modulos m set padre_id = v_padre, actualizado_en = now(),
         orden = case m.titulo when 'Ollas y sartenes' then 1 when 'Filtros de agua' then 2 when 'Cocina de inducción' then 3
                               when 'Extractor' then 4 when 'Olla a presión' then 5 when 'Purificador de aire' then 6 end
   where not m.borrado and m.padre_id is null and m.id <> v_padre
     and m.titulo in ('Ollas y sartenes', 'Filtros de agua', 'Cocina de inducción', 'Extractor', 'Olla a presión', 'Purificador de aire');

  update ent_modulos set titulo = 'Haz la presentación', actualizado_en = now() where not borrado and padre_id is null and titulo = 'La presentación';
  update ent_modulos set titulo = 'Cobra tus comisiones', actualizado_en = now() where not borrado and padre_id is null and titulo = 'Cómo cobrar';
  update ent_modulos set titulo = 'Crece tu negocio', descripcion = 'Formas de generar ingresos, estrategias de afiliación y cómo formar tu equipo.',
         actualizado_en = now() where not borrado and padre_id is null and titulo = 'Crece en el negocio';
  update ent_modulos set titulo = 'Desarrolla tu liderazgo', actualizado_en = now() where not borrado and padre_id is null and titulo = 'Trabaja en ti';

  update ent_modulos m set orden = x.orden, actualizado_en = now()
    from (values ('Empieza bien', 1), ('Conoce los productos', 2), ('Consigue citas', 3), ('Haz la presentación', 4),
                 ('Cierra la venta', 5), ('Cobra tus comisiones', 6), ('Crece tu negocio', 7), ('Desarrolla tu liderazgo', 8)) as x(titulo, orden)
   where not m.borrado and m.padre_id is null and m.titulo = x.titulo and m.orden is distinct from x.orden;

  update ent_modulos set seccion = null where seccion is not null;

  if (select count(*) from ent_modulos where not borrado and padre_id is null) <> 8
     or (select count(*) from ent_modulos where not borrado and padre_id = v_padre) <> 6
     or (select count(distinct orden) from ent_modulos where not borrado and padre_id is null and orden between 1 and 8) <> 8 then
    raise exception 'Los modulos no quedaron como se esperaba: 8 principales en orden y 6 dentro de Conoce los productos';
  end if;
end $$;

-- ---------- 4. El chat: la herramienta de lecciones conoce el árbol ----------
-- Antes ordenaba por el orden del módulo y de la lección. Con submódulos ese orden se repite (cada nivel numera
-- desde el 1) y las lecciones de dos módulos salían intercaladas. Ahora van por el módulo principal y, dentro,
-- por submódulo; el módulo se nombra con su ruta («Conoce los productos › Ollas y sartenes»), se busca también
-- por el nombre del de arriba, y un submódulo de un módulo oculto no sale.
update chat_herramientas set actualizado_en = now(), sql = $sql$
select case when mp.id is not null then mp.titulo || ' › ' else '' end || m.titulo as modulo, l.titulo as leccion, l.descripcion,
       string_agg(r.tipo || case when r.url is not null then ' (enlace)' else '' end, ', ' order by r.orden) filter (where r.id is not null) as materiales,
       (select count(*) from ent_progreso p where p.leccion_id = l.id and p.completado_en is not null) as completaron
from ent_modulos m
left join ent_modulos mp on mp.id = m.padre_id
join ent_lecciones l on l.modulo_id = m.id and not l.borrada and l.activo
left join ent_recursos r on r.leccion_id = l.id and not r.borrado and r.activo
where not m.borrado and m.activo
  and (m.padre_id is null or (not mp.borrado and mp.activo))
  and (coalesce($1->>'q', '') = '' or unaccent_safe(coalesce(mp.titulo || ' ', '') || m.titulo || ' ' || l.titulo || ' ' || coalesce(l.descripcion, '')) ilike '%' || unaccent_safe($1->>'q') || '%')
group by m.id, mp.id, l.id
order by coalesce(mp.orden, m.orden), coalesce(mp.id, m.id), (m.padre_id is not null), m.orden, m.id, l.orden
   $sql$
 where proyecto = 'renaware' and nombre = 'entrenamientos_lecciones';

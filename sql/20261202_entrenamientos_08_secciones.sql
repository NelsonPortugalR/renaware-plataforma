-- Entrenamientos: secciones.
-- Un módulo puede llevar el título de su sección (ent_modulos.seccion). La página junta los módulos de una
-- misma sección bajo ese título; los que no tienen sección van primero y sin título.
-- Pedido de Nelson (2/12/2026): «Domina los productos» como segunda sección, con un módulo por producto
-- (los crea 20261202_entrenamientos_07_domina_los_productos.sql).
-- Se puede volver a correr: no duplica ni pisa nada.

alter table ent_modulos add column if not exists seccion text;
comment on column ent_modulos.seccion is
  'Título de la sección de Entrenamientos donde sale el módulo. Nulo: va con los primeros, sin título.';

update ent_modulos set seccion = 'Domina los productos', actualizado_en = now()
 where not borrado and seccion is null
   and titulo in ('Ollas y sartenes', 'Filtros de agua', 'Cocina de inducción', 'Extractor', 'Olla a presión', 'Purificador de aire');

-- ent_modulo_guardar: acepta «seccion» al crear y al editar (vacío = sin sección) y la devuelve.
create or replace function public.ent_modulo_guardar(p_token uuid, p_id uuid, p_datos jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare r ent_modulos;
begin
  if not public.es_admin(p_token) then raise exception 'Sesion invalida'; end if;
  if p_datos is null or jsonb_typeof(p_datos) <> 'object' then raise exception 'Datos no validos'; end if;
  if p_id is null then
    if coalesce(btrim(p_datos->>'titulo'), '') = '' then raise exception 'Falta el titulo del modulo'; end if;
    insert into ent_modulos (titulo, descripcion, seccion, orden, activo)
    values (left(btrim(p_datos->>'titulo'), 120), nullif(btrim(coalesce(p_datos->>'descripcion', '')), ''),
            nullif(left(btrim(coalesce(p_datos->>'seccion', '')), 80), ''),
            coalesce((p_datos->>'orden')::int, (select coalesce(max(orden), 0) + 1 from ent_modulos where not borrado)),
            coalesce((p_datos->>'activo')::boolean, true))
    returning * into r;
  else
    update ent_modulos m set
      titulo = case when p_datos ? 'titulo' then left(btrim(p_datos->>'titulo'), 120) else m.titulo end,
      descripcion = case when p_datos ? 'descripcion' then nullif(btrim(coalesce(p_datos->>'descripcion', '')), '') else m.descripcion end,
      seccion = case when p_datos ? 'seccion' then nullif(left(btrim(coalesce(p_datos->>'seccion', '')), 80), '') else m.seccion end,
      orden = case when p_datos ? 'orden' then (p_datos->>'orden')::int else m.orden end,
      activo = case when p_datos ? 'activo' then (p_datos->>'activo')::boolean else m.activo end,
      actualizado_en = now()
    where m.id = p_id and not m.borrado returning * into r;
    if not found then raise exception 'El modulo no existe'; end if;
  end if;
  return jsonb_build_object('id', r.id, 'titulo', r.titulo, 'descripcion', r.descripcion, 'seccion', r.seccion, 'orden', r.orden, 'activo', r.activo);
end $function$;

-- ent_datos: cada módulo lleva su «seccion». La función es grande y la tocan varios chats: se parcha la
-- definición viva en vez de pisarla. Si el ancla no aparece una sola vez, falla sin cambiar nada.
do $$
declare
  d text := pg_get_functiondef('public.ent_datos(uuid)'::regprocedure);
  ancla text := $a$'descripcion', m.descripcion, 'orden', m.orden, 'activo', m.activo,$a$;
  nuevo text := $n$'descripcion', m.descripcion, 'seccion', m.seccion, 'orden', m.orden, 'activo', m.activo,$n$;
begin
  if position(nuevo in d) > 0 then return; end if;
  if (length(d) - length(replace(d, ancla, ''))) / length(ancla) <> 1 then
    raise exception 'ent_datos: el ancla del modulo no aparece una sola vez';
  end if;
  execute replace(d, ancla, nuevo);
end $$;

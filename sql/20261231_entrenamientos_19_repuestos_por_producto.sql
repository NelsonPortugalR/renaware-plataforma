-- Entrenamientos, 31/12/2026 (Nelson, 0:30):
--   · «si en el día ya pasó la hora, que no aparezca»: ent_estados dice qué hora es en Lima, para que la página quite las que ya
--     pasaron sin fiarse del reloj del teléfono.
--   · «lo de reuniones, estructura, sacar el módulo»: sale «La oficina: estructura de reuniones» de «Crece tu negocio».
--   · «agregar módulo repuestos; podría ser en Domina los productos, dentro de cada uno: asas y perillas en ollas, cartuchos en
--     filtro, repuestos de olla a presión, etc.; mira la mejor forma de organizarlo»: cada producto termina en su lección de
--     repuestos, siempre la última, y lo que muestra sale del catálogo de Precios y promociones (ent_catalogo).
-- Se puede volver a correr. El paso 4 va después de publicar la página.

-- 1) La hora de Lima en el calendario de estados.
create or replace function public.ent_estados(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare q jsonb; v_admin boolean; v_hoy date := hoy_lima();
begin
  q := ent_quien(p_token);
  v_admin := q->>'rol' = 'admin';
  return jsonb_build_object(
    'hoy', v_hoy,
    'ahora', to_char(now() at time zone 'America/Lima', 'HH24:MI'),
    'adelante', 3,                              -- hasta cuántos días después de hoy se puede descargar
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', x.fecha, 'piezas', x.piezas) order by x.fecha)
        from (select d.fecha,
                     jsonb_agg(jsonb_build_object('n', d.orden, 'hora', to_char(d.hora, 'HH24:MI'), 'id', p.id, 'etiqueta', p.etiqueta,
                       'formato', p.formato, 'titulo', p.titulo, 'texto', p.texto, 'ruta', p.ruta, 'mini', p.mini,
                       'content_type', p.content_type, 'bytes', p.bytes, 'segundos', p.segundos) order by d.orden) as piezas
                from ent_estados_dias d join ent_estados_piezas p on p.id = d.pieza_id
               where d.activo and (v_admin or d.fecha between v_hoy - 30 and v_hoy + 3)
               group by d.fecha) x), '[]'::jsonb));
end $function$;

-- 2) Una parte del catálogo de Precios y promociones, para la lección de repuestos de cada producto. Lee lo mismo que el portal
--    (productos, cot_grupos, cot_servicios y las fotos de site_config) y manda solo el precio al cliente.
--    p_lista 'repuestos': p_secciones son familias del catálogo («Filtros de agua») o grupos sin familia («Asas y perillas»).
--    p_lista 'servicios': p_secciones son secciones («Soldadura», «Cocina de inducción»). Pulido va en una sola fila, con su rango.
--    Devuelve {aviso, grupos}: el aviso es el que el catálogo pone arriba (al contado, sin puntos; el pedido lo ingresa la oficina).
create or replace function public.ent_catalogo(p_token uuid, p_lista text, p_secciones text[])
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare v_fotos text := 'https://renaware-peru.nelson1614.workers.dev/promociones/'; v_img jsonb;
begin
  perform ent_quien(p_token);
  if p_lista = 'repuestos' then
    select coalesce(c.data->'imagenes', '{}'::jsonb) into v_img from site_config c where c.id = 'rena-ware';
    return jsonb_build_object('aviso', (select l.aviso from listas_precios l where l.id = 'repuestos'), 'grupos', coalesce((
      select jsonb_agg(jsonb_build_object('grupo', g.grupo, 'nota', g.nota, 'filas', coalesce(f.filas, '[]'::jsonb),
               'equipos', coalesce((select jsonb_agg(jsonb_build_object('foto', v_fotos || (e.v->>'foto') || '.webp', 'nombre', e.v->>'nombre') order by e.n)
                                      from jsonb_array_elements(coalesce(g.equipo, '[]'::jsonb)) with ordinality e(v, n)), '[]'::jsonb)) order by g.orden)
        from cot_grupos g
        cross join lateral (
          select jsonb_agg(jsonb_build_object('codigo', x.codigo, 'nombre', x.nombre, 'sub', x.sub, 'precio', x.precio,
                                              'foto', coalesce(v_img->>x.codigo, v_fotos || x.codigo || '.webp')) order by x.de, x.n) as filas
            from (select 1 as de, t.n, p.codigo, p.nombre, t.v->>'subgrupo' as sub, p.precio          -- los de otra lista que van ahí (cartuchos)
                    from jsonb_array_elements(coalesce(g.tambien, '[]'::jsonb)) with ordinality t(v, n)
                    join productos p on p.lista_id = t.v->>'lista' and p.codigo = t.v->>'codigo' and p.activo
                  union all
                  select 2, p.orden, p.codigo, coalesce(p.nombre_catalogo, p.nombre), p.subgrupo, p.precio
                    from productos p where p.lista_id = 'repuestos' and p.grupo = g.grupo and p.activo) x) f
       where g.lista_id = 'repuestos' and coalesce(g.familia, g.grupo) = any (p_secciones)), '[]'::jsonb));
  elsif p_lista = 'servicios' then
    return jsonb_build_object('aviso', (select g.nota from cot_grupos g where g.lista_id = 'servicios' and g.grupo = '*'), 'grupos', coalesce((
      select jsonb_agg(jsonb_build_object('grupo', g.grupo, 'nota', g.nota, 'filas', coalesce(f.filas, '[]'::jsonb),
               'equipos', coalesce((select jsonb_agg(jsonb_build_object('foto', v_fotos || (e.v->>'foto') || '.webp', 'nombre', e.v->>'nombre', 'nota', e.v->>'nota') order by e.n)
                                      from jsonb_array_elements(coalesce(g.fotos, '[]'::jsonb)) with ordinality e(v, n)), '[]'::jsonb)) order by g.orden)
        from cot_grupos g
        cross join lateral (
          select case when g.grupo = 'Pulido'
                      then (select jsonb_build_array(jsonb_build_object('nombre', 'Pulido de olla, sartén o tetera', 'foto', v_fotos || 'sv-pul-chef1.webp',
                                     'detalle', 'Según el tamaño y la serie: Tradicional (asas negras) o Zylstra',
                                     'texto', 'S/ ' || min(s.precio)::int || ' a ' || max(s.precio)::int))
                              from cot_servicios s where s.categoria like 'Pulido · %' and s.activo and s.precio is not null)
                      else (select jsonb_agg(jsonb_build_object('nombre', s.nombre, 'detalle', s.detalle, 'precio', s.precio, 'texto', case when s.precio is null then s.precio_texto end,
                                     'foto', case when g.fotos is null then v_fotos || s.foto || '.webp' end) order by s.orden)
                              from cot_servicios s where s.categoria = g.grupo and s.activo) end as filas) f
       where g.lista_id = 'servicios' and g.grupo <> '*' and g.grupo = any (p_secciones)), '[]'::jsonb));
  end if;
  raise exception 'Esa parte del catalogo no existe';
end $function$;
revoke all on function public.ent_catalogo(uuid, text, text[]) from public;
grant execute on function public.ent_catalogo(uuid, text, text[]) to anon, authenticated;

-- 3) Las lecciones.
update ent_lecciones set borrada = true, actualizado_en = now()
 where id = '5beda78d-ce82-4a95-a713-041f0ed4c322' and not borrada;                      -- La oficina: estructura de reuniones
update ent_modulos set titulo = 'Ollas', actualizado_en = now()                          -- «ya no pongas sartenes» (30/12)
 where id = 'f61332fb-1a41-4e68-a4ca-1256084b7de3' and titulo = 'Ollas y sartenes';
update ent_modulos set descripcion = 'Uso, cuidados y repuestos de cada producto.', actualizado_en = now()
 where id = '729ff3a0-e0ba-435e-8d99-17ca0b1cd6a1';
update ent_lecciones l set titulo = x.titulo, descripcion = x.descripcion, orden = x.orden, actualizado_en = now()
  from (values
    ('8c43a97e-18e5-4214-9d38-9d5493a5d719'::uuid, 'Repuestos: asas y perillas', 'Cuál le toca a cada olla, con su foto y su precio.', 4),
    ('112fae6a-361f-4bcc-8069-3f939a55511c', 'Botella filtrante: uso y cuidados', 'Cómo se usa y se cuida la botella filtrante.', 3),
    ('a8a30e1f-aa99-4076-a00f-a801f5d29746', 'Filtro portátil RWF-228: uso y cuidados', 'Cómo se usa y se cuida el filtro portátil.', 4),
    ('316143a7-7493-4063-83f6-36f748390041', 'Repuestos: cartuchos y piezas', 'De cada filtro de agua y de la botella filtrante.', 5),
    ('bce9cd00-e394-423f-83ad-48d2c34c3675', 'Reparaciones: revisión, mantenimiento y piezas', 'Qué hacer cuando la cocina falla.', 3),
    ('4012f258-4536-4f58-88db-e41dd7e567f6', 'Repuestos: piezas de cada modelo', 'Las piezas de un modelo no sirven para el otro.', 4),
    ('7ef3c423-7d7a-4857-a14e-aba732e92603', 'Repuestos: válvulas, empaques y mangos', 'Las piezas de cada modelo, con su foto y su precio.', 3),
    ('cd10b1cb-9fba-4763-8c83-232aacfce455', 'Repuestos: cartuchos', 'El cartucho que le toca a cada modelo.', 2)
  ) x(id, titulo, descripcion, orden)
 where l.id = x.id and (l.titulo, coalesce(l.descripcion, ''), l.orden) is distinct from (x.titulo, x.descripcion, x.orden);
insert into ent_lecciones (modulo_id, titulo, descripcion, orden, activo)
select 'f61332fb-1a41-4e68-a4ca-1256084b7de3', 'Reparaciones: soldadura, pulido y limpieza', 'Para dejar como nueva una olla que el cliente ya tiene.', 5, true
 where not exists (select 1 from ent_lecciones where modulo_id = 'f61332fb-1a41-4e68-a4ca-1256084b7de3' and titulo = 'Reparaciones: soldadura, pulido y limpieza' and not borrada);

-- 4) Lo que muestra cada una (después de publicar la página): un enlace a esa parte del catálogo, que se dibuja en la misma lección.
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select l.id, 'enlace', case when x.parte like 'repuestos=%' then 'Repuestos con foto y precio' else 'Reparaciones con su precio' end,
       'https://renaware-plataforma.nelson1614.workers.dev/asesores/#' || x.parte, 1, true
  from (values
    ('f61332fb-1a41-4e68-a4ca-1256084b7de3'::uuid, 'Repuestos: asas y perillas', 'repuestos=Asas%20y%20perillas'),
    ('f61332fb-1a41-4e68-a4ca-1256084b7de3', 'Reparaciones: soldadura, pulido y limpieza', 'servicios=Soldadura,Pulido,Limpieza'),
    ('a38c2071-6296-4dc9-b39c-ce97b363a6de', 'Repuestos: cartuchos y piezas', 'repuestos=Filtros%20de%20agua'),
    ('0574b20d-a7a9-4b4b-ac8e-c3a614794f36', 'Reparaciones: revisión, mantenimiento y piezas', 'servicios=Cocina%20de%20inducci%C3%B3n'),
    ('06ee8f6d-9acf-4d16-8d17-71c6ec551aee', 'Repuestos: piezas de cada modelo', 'repuestos=Extractores%20de%20jugo'),
    ('0fd7d83e-dd11-4810-b3d2-84070f592357', 'Repuestos: válvulas, empaques y mangos', 'repuestos=Ollas%20a%20presi%C3%B3n'),
    ('91222315-4cf0-4ac7-9021-ae8e50a7b23a', 'Repuestos: cartuchos', 'repuestos=Purificador%20de%20aire')
  ) x(modulo_id, titulo, parte)
  join ent_lecciones l on l.modulo_id = x.modulo_id and l.titulo = x.titulo and not l.borrada
 where not exists (select 1 from ent_recursos r where r.leccion_id = l.id and not r.borrado and r.url like '%/asesores/#' || replace(x.parte, '%', '\%'));

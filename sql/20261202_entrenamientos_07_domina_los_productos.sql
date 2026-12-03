-- Entrenamientos: la sección «Domina los productos» (módulos 8 a 13, 21 lecciones).
-- Pedido de Nelson (2/12/2026): la parte técnica por producto (uso, cuidados, repuestos y reparaciones),
-- con un mismo molde: primer uso → uso diario y cuidados → recetas (donde se cocina) → repuestos y reparaciones.
-- Aprobó la propuesta tal cual. Solo agrega filas; si alguno de los módulos ya existe, no crea nada.
-- La sección (ent_modulos.seccion) se les pone en 20261202_entrenamientos_08_secciones.sql.
do $$
declare m uuid;
begin
  if exists (select 1 from ent_modulos where not borrado and titulo in
      ('Ollas y sartenes', 'Filtros de agua', 'Cocina de inducción', 'Extractor', 'Olla a presión', 'Purificador de aire')) then
    raise exception 'Alguno de estos modulos ya existe: no se crea nada';
  end if;
  if (select coalesce(max(orden), 0) from ent_modulos where not borrado) <> 7 then
    raise exception 'Los modulos ya no terminan en el 7: revisar el orden antes de crear';
  end if;

  insert into ent_modulos (titulo, descripcion, orden) values
    ('Ollas y sartenes', 'Del primer lavado al repuesto: uso, cuidados y reparaciones.', 8) returning id into m;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden) values
    (m, 'Lavado inicial', 'Lo que se hace antes de usar una olla o sartén nueva por primera vez.', 1),
    (m, 'Uso diario y recomendaciones', 'Cómo cocinar en las ollas con el Nutri Sensor y con qué fuego, para que nada se pegue ni se queme.', 2),
    (m, 'Manchas y cuidados', 'Qué mancha es cada una y cómo se quita de la olla, y cómo devolverle el brillo con Rena Lite.', 3),
    (m, 'Repuestos y reparaciones', 'Asas, perillas, soldadura, pulido y limpieza de ollas: reconocer la pieza, ver primero la garantía y cómo se pide.', 4);

  insert into ent_modulos (titulo, descripcion, orden) values
    ('Filtros de agua', 'Aqua Nano, botella filtrante y filtro portátil: conexión, uso y repuestos.', 9) returning id into m;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden) values
    (m, 'Aqua Nano: conexión inicial', 'Cómo se conecta el filtro por primera vez y qué revisar antes de usarlo.', 1),
    (m, 'Aqua Nano: uso y mantenimiento', 'El uso de todos los días y los cuidados para que el filtro dure.', 2),
    (m, 'Aqua Nano: cambio de repuestos', 'Pre-filtro y filtro principal: cada cuánto se cambian, cómo reconocer el modelo y cómo se hace el cambio.', 3),
    (m, 'Botella filtrante: uso, cuidados y repuestos', 'Cómo se usa y se cuida la botella, y qué cartucho y bandas lleva cada generación.', 4),
    (m, 'Filtro portátil RWF-228: uso y repuesto', 'Cómo se usa el filtro portátil y cuándo se cambia su repuesto.', 5);

  insert into ent_modulos (titulo, descripcion, orden) values
    ('Cocina de inducción', 'Cómo usarla, qué cocinar en ella y qué hacer cuando falla.', 10) returning id into m;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden) values
    (m, 'Uso y cuidados', 'Recomendaciones para usar bien la cocina de inducción y cuidarla.', 1),
    (m, 'Recetas y tiempos', 'Ejemplos de recetas en la cocina de inducción, con sus tiempos.', 2),
    (m, 'Reparaciones', 'Cuando la cocina de inducción falla: reconocer el modelo, la revisión y el diagnóstico, y los trabajos que se hacen.', 3);

  insert into ent_modulos (titulo, descripcion, orden) values
    ('Extractor', 'Armado, uso, recetas y repuestos del extractor de jugo.', 11) returning id into m;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden) values
    (m, 'Armado y desarmado', 'Cómo se arma y se desarma el extractor, pieza por pieza.', 1),
    (m, 'Uso y cuidados', 'Cómo usar el extractor y lavarlo para que dure.', 2),
    (m, 'Recetas', 'Jugos y preparaciones con el extractor para mostrar al cliente.', 3),
    (m, 'Repuestos', 'Reconocer el modelo del extractor antes de pedir: entre modelos las piezas no son intercambiables.', 4);

  insert into ent_modulos (titulo, descripcion, orden) values
    ('Olla a presión', 'Uso seguro, recetas y repuestos de la olla a presión.', 12) returning id into m;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden) values
    (m, 'Uso y cuidados', 'Cómo se usa la olla a presión con seguridad y cómo se cuida.', 1),
    (m, 'Recetas y tiempos', 'Ejemplos de recetas en olla a presión, con sus tiempos de cocción.', 2),
    (m, 'Repuestos y mantenimiento', 'Reconocer el modelo de la olla a presión, el nuevo y los Nutrex Cooker anteriores, y qué piezas se cambian.', 3);

  insert into ent_modulos (titulo, descripcion, orden) values
    ('Purificador de aire', 'Puesta en marcha, uso diario y cambio de cartucho.', 13) returning id into m;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden) values
    (m, 'Uso inicial y recomendaciones', 'Cómo se pone en marcha el purificador de aire, dónde ubicarlo y cómo usarlo a diario.', 1),
    (m, 'Cambio de cartucho', 'Cada cuánto se cambia el cartucho del purificador y cuál lleva cada generación.', 2);
end $$;

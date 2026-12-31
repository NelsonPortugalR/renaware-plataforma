-- Entrenamientos › el calendario de «Redes sociales» y los materiales de las dos lecciones nuevas (30/12/2026).

-- 1) El calendario del equipo, del 29 de diciembre de 2026 al 31 de enero de 2027: 85 piezas en 99 turnos (8:00, 13:00 y
--    19:30; el 1 de enero va solo el saludo, en la versión del equipo, sin la firma de Nelson). No va copiado aquí porque este
--    repositorio es público: lo escribe herramientas/estados/cargar.py a partir del paquete del equipo, después de subir y
--    comprobar los archivos, y llena ent_estados_piezas y ent_estados_dias. Ver README, «Redes sociales».

-- 2) «Redes sociales» muestra el calendario: es un enlace a …/asesores/#estados, que la página reconoce y dibuja en la misma
--    lección (después de publicar la página).
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select '1bd06de3-835c-4c0e-b308-96d47049fc8f', 'enlace', 'Fotos y videos del día', 'https://renaware-plataforma.nelson1614.workers.dev/asesores/#estados', 1, true
 where not exists (select 1 from ent_recursos r where r.leccion_id = '1bd06de3-835c-4c0e-b308-96d47049fc8f' and not r.borrado and r.url like '%/asesores/#estados');

-- 3) «Listas de precios y promociones» lleva a donde están: el portal de precios (entra con la sesión de la asesora) y «Listas y fotos».
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select l.id, 'enlace', x.titulo, x.url, x.orden, true
  from ent_lecciones l,
       (values (1, 'Precios y promociones', 'https://renaware-peru.nelson1614.workers.dev'),
               (2, 'Listas y fotos', 'https://renaware-plataforma.nelson1614.workers.dev/asesores/#listas')) x(orden, titulo, url)
 where l.modulo_id = '71fe73ff-de66-4939-b7eb-a89073270e77' and l.titulo = 'Listas de precios y promociones' and not l.borrada
   and not exists (select 1 from ent_recursos r where r.leccion_id = l.id and not r.borrado and r.url = x.url);

-- Entrenamientos: la primera lección en tarjetas, «Círculo de influencia» (módulo «Consigue citas»).
-- Nelson probó la lección como artefacto (1 al 5/12/2026), dio su feedback y el 6/12 pidió subirla: «sí, está bien,
-- sube la lección». La página está en public/lecciones/circulo-de-influencia/ y se publicó antes de correr esto.
-- Va como material «enlace» de su lección: /asesores/ reconoce las direcciones /lecciones/<clave>/ y las muestra
-- arriba, como el botón «Empezar la lección» (chip «Con práctica» en la lista), y las abre en la misma pestaña.
-- La página lleva el id de la lección para marcarla vista y completada y para buscar su video.
-- Se puede volver a correr: no duplica.
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select l.id, 'enlace', 'Empezar la lección', 'https://renaware-plataforma.nelson1614.workers.dev/lecciones/circulo-de-influencia/', 1, true
  from ent_lecciones l
 where l.id = '1073598c-ba3f-4ced-a397-8a99ee4e4680' and not l.borrada
   and not exists (select 1 from ent_recursos r
                    where r.leccion_id = l.id and not r.borrado and r.url like '%/lecciones/circulo-de-influencia/%');

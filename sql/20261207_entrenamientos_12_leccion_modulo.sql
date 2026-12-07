-- Entrenamientos: la tercera lección en tarjetas, «El módulo» (módulo «Consigue citas»), hecha con el libro de Nelson
-- «El Módulo» (guía práctica de entrenamiento, versión final, que adjuntó el 7/12/2026) y lo que agregó ese día: el
-- módulo también va en ferias (hablar con los organizadores; preguntar en cualquier stand «¿con quién coordino para
-- estar aquí?» para tener el contacto de quienes hacen ferias en plazas o instituciones; medio stand para compartir el
-- pago: un stand cuesta S/ 300 a 600 por una o dos semanas, se pagaría S/ 150 a 300) y en una tienda con puerta a la
-- calle (que la dueña dé un espacio a cambio de un regalo, una parte de la comisión si salen ventas, o S/ 10 a 20 al
-- día). Los precios son referenciales.
-- La lección ya existía y está visible (sin materiales: «Material en preparación»). Su página queda como material
-- OCULTO (activo = false) hasta que Nelson la revise: la oficina la ve; a las asesoras no les llega. Para mostrarla:
--   update ent_recursos set activo = true
--    where leccion_id = '685dfe96-8da0-48ee-ace5-5e3cdbd57ccc' and not borrado and url like '%/lecciones/el-modulo/%';
-- La página está en public/lecciones/el-modulo/ y se publicó antes de correr esto. Se puede volver a correr: no duplica.

-- 1) La descripción, con las palabras de Nelson (es también el subtítulo del libro).
update ent_lecciones set descripcion = 'Cómo convertir desconocidos en prospectos.', actualizado_en = now()
 where id = '685dfe96-8da0-48ee-ace5-5e3cdbd57ccc' and not borrada
   and descripcion is distinct from 'Cómo convertir desconocidos en prospectos.';

-- 2) La página de la lección como su material «Empezar la lección», oculto por ahora.
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select l.id, 'enlace', 'Empezar la lección', 'https://renaware-plataforma.nelson1614.workers.dev/lecciones/el-modulo/', 1, false
  from ent_lecciones l
 where l.id = '685dfe96-8da0-48ee-ace5-5e3cdbd57ccc' and not l.borrada
   and not exists (select 1 from ent_recursos r
                    where r.leccion_id = l.id and not r.borrado and r.url like '%/lecciones/el-modulo/%');

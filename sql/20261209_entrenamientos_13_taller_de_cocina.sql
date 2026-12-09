-- Entrenamientos: la cuarta lección en tarjetas, «Taller de cocina» (módulo «Haz la presentación»), justo debajo de
-- «La presentación». Nelson la pidió el 9/12/2026 con sus notas de la pizarra: cómo hacer la presentación de los
-- productos en grupo; el objetivo es conseguir clientes y afiliados y, sobre todo, practicar la presentación.
-- La lección queda OCULTA (activo = false) hasta que Nelson la revise: la oficina la ve y la puede abrir; a las
-- asesoras no les llega. Para mostrarla: el ojo de la lección en el modo edición de Entrenamientos, o
--   update ent_lecciones set activo = true, actualizado_en = now() where id = '821cd176-028c-483b-9b97-1b520e9406d6';
-- La página está en public/lecciones/taller-de-cocina/ y se publica antes del paso 2. Se puede volver a correr: no
-- duplica.

-- 1) La lección, justo debajo de «La presentación» (las que venían después bajan un lugar).
do $$
declare
  v_mod uuid := '97a37b62-4b35-4f28-a66c-54345570fe3d';   -- «Haz la presentación»
  v_pres int;
  v_id uuid;
begin
  select id into v_id from ent_lecciones where modulo_id = v_mod and not borrada and titulo = 'Taller de cocina';
  if v_id is not null then return; end if;
  select orden into v_pres from ent_lecciones where id = '5d6830d2-a4ae-4ec0-b28b-a3ad7aa195ed' and not borrada;
  if v_pres is null then raise exception 'No encuentro La presentacion'; end if;
  update ent_lecciones set orden = orden + 1, actualizado_en = now()
   where modulo_id = v_mod and not borrada and orden > v_pres;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden, activo)
  values (v_mod, 'Taller de cocina', 'Cómo hacer la presentación en grupo.', v_pres + 1, false);
end $$;
-- Quedó con el id 821cd176-028c-483b-9b97-1b520e9406d6 (la página lo lleva en su código).

-- 2) La página de la lección como su material «Empezar la lección» (después de publicarla).
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select l.id, 'enlace', 'Empezar la lección', 'https://renaware-plataforma.nelson1614.workers.dev/lecciones/taller-de-cocina/', 1, true
  from ent_lecciones l
 where l.modulo_id = '97a37b62-4b35-4f28-a66c-54345570fe3d' and l.titulo = 'Taller de cocina' and not l.borrada
   and not exists (select 1 from ent_recursos r
                    where r.leccion_id = l.id and not r.borrado and r.url like '%/lecciones/taller-de-cocina/%');

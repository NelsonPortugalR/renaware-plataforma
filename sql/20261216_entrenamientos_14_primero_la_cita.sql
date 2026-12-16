-- Entrenamientos: la quinta lección en tarjetas, «Primero, la cita», la primera de «Consigue citas» (antes de
-- «Círculo de influencia»). Nelson la dictó el 16/12/2026: la explicación inicial de cómo se consiguen clientes en
-- Rena Ware (las cuatro formas, los tres pasos —la cita, la presentación y el cierre—, por qué no se vende sin
-- presentación, presentar y no vender, la meta de presentaciones y dónde sacar la cita).
-- La lección queda OCULTA (activo = false) hasta que Nelson la revise: la oficina la ve y la puede abrir; a las
-- asesoras no les llega. Para mostrarla: el ojo de la lección en el modo edición de Entrenamientos, o
--   update ent_lecciones set activo = true, actualizado_en = now() where id = 'bb8d52fd-2367-446c-ab63-7e8709fb71a5';
-- La página está en public/lecciones/primero-la-cita/ y se publica antes del paso 2. Se puede volver a correr: no
-- duplica.

-- 1) La lección, la primera de «Consigue citas» (las demás bajan un lugar).
do $$
declare
  v_mod uuid := 'c89270f6-89b4-496b-9ea7-1cd4cd2aa147';   -- «Consigue citas»
  v_id uuid;
begin
  select id into v_id from ent_lecciones where modulo_id = v_mod and not borrada and titulo = 'Primero, la cita';
  if v_id is not null then return; end if;
  update ent_lecciones set orden = orden + 1, actualizado_en = now() where modulo_id = v_mod and not borrada;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden, activo)
  values (v_mod, 'Primero, la cita', 'Cómo se consiguen clientes en Rena Ware: la cita, la presentación y el cierre.', 1, false);
end $$;
-- Quedó con el id bb8d52fd-2367-446c-ab63-7e8709fb71a5 (la página lo lleva en su código).

-- 2) La página de la lección como su material «Empezar la lección» (después de publicarla).
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select l.id, 'enlace', 'Empezar la lección', 'https://renaware-plataforma.nelson1614.workers.dev/lecciones/primero-la-cita/', 1, true
  from ent_lecciones l
 where l.modulo_id = 'c89270f6-89b4-496b-9ea7-1cd4cd2aa147' and l.titulo = 'Primero, la cita' and not l.borrada
   and not exists (select 1 from ent_recursos r
                    where r.leccion_id = l.id and not r.borrado and r.url like '%/lecciones/primero-la-cita/%');

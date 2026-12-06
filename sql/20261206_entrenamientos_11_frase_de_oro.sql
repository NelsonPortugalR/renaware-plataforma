-- Entrenamientos: la segunda lección en tarjetas, «La frase de oro» (módulo «Consigue citas»), debajo de
-- «Círculo de influencia». Nelson la pidió el 6/12/2026: «cómo conseguir clientes en el día a día»; el círculo de
-- influencia es sentarse a llamar, la frase de oro se dice donde vayas («Estoy trabajando en Rena Ware, ¿has
-- escuchado de Rena Ware?»), con las 4 respuestas (ya tengo, son caras, se me quema todo, no he escuchado) y el
-- énfasis en cuántas veces se dice al día.
-- La lección queda OCULTA (activo = false) hasta que Nelson la revise: la oficina la ve y la puede abrir; a las
-- asesoras no les llega. Para mostrarla: el ojo de la lección en el modo edición de Entrenamientos, o
--   update ent_lecciones set activo = true, actualizado_en = now() where id = 'bc7ed0d0-4975-4e6f-bffe-7bd237a29e7e';
-- La página está en public/lecciones/frase-de-oro/ y se publicó antes del paso 2. Se puede volver a correr: no duplica.

-- 1) La lección, justo debajo de «Círculo de influencia» (las que venían después bajan un lugar).
do $$
declare
  v_mod uuid := 'c89270f6-89b4-496b-9ea7-1cd4cd2aa147';   -- «Consigue citas»
  v_circulo int;
  v_id uuid;
begin
  select id into v_id from ent_lecciones where modulo_id = v_mod and not borrada and titulo = 'La frase de oro';
  if v_id is not null then return; end if;
  select orden into v_circulo from ent_lecciones where id = '1073598c-ba3f-4ced-a397-8a99ee4e4680' and not borrada;
  if v_circulo is null then raise exception 'No encuentro Circulo de influencia'; end if;
  update ent_lecciones set orden = orden + 1, actualizado_en = now()
   where modulo_id = v_mod and not borrada and orden > v_circulo;
  insert into ent_lecciones (modulo_id, titulo, descripcion, orden, activo)
  values (v_mod, 'La frase de oro', 'Cómo conseguir clientes en el día a día.', v_circulo + 1, false);
end $$;
-- Quedó con el id bc7ed0d0-4975-4e6f-bffe-7bd237a29e7e (la página lo lleva en su código).

-- 2) La página de la lección como su material «Empezar la lección».
insert into ent_recursos (leccion_id, tipo, titulo, url, orden, activo)
select l.id, 'enlace', 'Empezar la lección', 'https://renaware-plataforma.nelson1614.workers.dev/lecciones/frase-de-oro/', 1, true
  from ent_lecciones l
 where l.id = 'bc7ed0d0-4975-4e6f-bffe-7bd237a29e7e' and not l.borrada
   and not exists (select 1 from ent_recursos r
                    where r.leccion_id = l.id and not r.borrado and r.url like '%/lecciones/frase-de-oro/%');

-- Entrenamientos con el orden que dictó Nelson el 30/12/2026:
--   1. «Empieza bien» se llama «Entrenamiento básico»: Bienvenida, Listas de precios y promociones (nueva), Programa
--      Empiece Ya y Autocompra y comisiones. «La regla de oro» ya no va ahí.
--   2. «Conoce los productos»: una sola lección por producto, sin submódulos. Los seis submódulos de antes (uso, cuidados,
--      repuestos y reparaciones) pasan a un módulo nuevo, «Domina los productos».
--   3. «El Facebook» se llama «Redes sociales» (las fotos y los videos del día van en el SQL _17_).
--   4. «Haz la presentación»: en casa y el taller de cocina. Salen la de la oficina, el service y los guiones de venta
--      (los guiones irán en cada producto de «Conoce los productos»).
--   5. «Después del sí»: contratos, observaciones, despacho y entrega, y cómo paga su cuota.
--   6. «Crece tu negocio»: tu ascenso (antes «Plan de compensación»), estrategias de afiliación, forma tu equipo y
--      fortalece tu liderazgo. «Enseña a otros» ya no va: su primera lección pasó a ser «Fortalece tu liderazgo».
--   7. «Royal Prestige vs. Rena Ware» queda oculta «por algún lugar para después»: en el módulo oculto «Guardado para
--      después», que solo ve la oficina, junto con «La regla de oro».
-- Nada se borra: lo que sale queda marcado (no tenía materiales ni avance). Puso Claude: las descripciones, el lugar de
-- «Domina los productos» (al final) y el nombre «Guardado para después». Se puede volver a correr.
do $$
declare
  v_basico uuid := '71fe73ff-de66-4939-b7eb-a89073270e77';   -- «Entrenamiento básico» (antes «Empieza bien»)
  v_conoce uuid := '688dd36c-8c47-4488-81a2-efa93d05a085';   -- «Conoce los productos»
  v_pres   uuid := '97a37b62-4b35-4f28-a66c-54345570fe3d';   -- «Haz la presentación»
  v_si     uuid := '0320387a-de11-40d3-9c0a-7e3eeb870d93';   -- «Después del sí»
  v_crece  uuid := '65f0e01d-8652-4471-9a31-67d12ee1105f';   -- «Crece tu negocio»
  v_ensena uuid := '115cbb6c-6bc2-4a04-b027-0ecdd6c2462b';   -- «Enseña a otros» (sale)
  v_domina uuid; v_guarda uuid; x record;
begin
  -- 1) Entrenamiento básico
  update ent_modulos set titulo = 'Entrenamiento básico', actualizado_en = now() where id = v_basico;
  update ent_lecciones set titulo = 'Bienvenida', orden = 1, actualizado_en = now() where id = '94721783-6ba6-4ca6-b22f-827e6eb47fbb';
  if not exists (select 1 from ent_lecciones where modulo_id = v_basico and not borrada and titulo = 'Listas de precios y promociones') then
    insert into ent_lecciones (modulo_id, titulo, descripcion, orden)
    values (v_basico, 'Listas de precios y promociones', 'Dónde ver los precios y las promociones vigentes: las del cliente y las de tu autocompra.', 2);
  end if;
  update ent_lecciones set orden = 3, actualizado_en = now() where id = 'e6d19fe7-e43b-44cd-91b0-92ca84bdc09c';   -- Programa Empiece Ya
  update ent_lecciones set orden = 4, actualizado_en = now() where id = '82449592-5a40-4fb3-a56d-c2ecc232ab45';   -- Autocompra y comisiones

  -- 2) Domina los productos: los submódulos de antes, con sus lecciones
  select id into v_domina from ent_modulos where padre_id is null and not borrado and titulo = 'Domina los productos';
  if v_domina is null then
    insert into ent_modulos (titulo, descripcion, orden)
    values ('Domina los productos', 'Uso, cuidados, repuestos y reparaciones de cada producto.', 9) returning id into v_domina;
  end if;
  update ent_modulos set padre_id = v_domina, actualizado_en = now() where padre_id = v_conoce and not borrado;

  --    Conoce los productos: una lección por producto
  update ent_modulos set descripcion = 'Una lección por producto: qué es, sus beneficios y cómo ofrecerlo.', actualizado_en = now() where id = v_conoce;
  for x in select * from (values
      (1, 'Cocina de inducción', 'Qué es, sus beneficios y cómo ofrecerla.'),
      (2, 'Extractor', 'Qué es, sus beneficios y cómo ofrecerlo.'),
      (3, 'Filtro de agua', 'Qué es, sus beneficios y cómo ofrecerlo.'),
      (4, 'Ollas', 'Qué las hace diferentes, sus beneficios y cómo ofrecerlas.'),
      (5, 'Purificador de aire', 'Qué es, sus beneficios y cómo ofrecerlo.'),
      (6, 'Productos complementarios', 'Los demás productos de la lista: qué son y cómo ofrecerlos.')) as t(n, titulo, descripcion)
  loop
    if not exists (select 1 from ent_lecciones where modulo_id = v_conoce and not borrada and titulo = x.titulo) then
      insert into ent_lecciones (modulo_id, titulo, descripcion, orden) values (v_conoce, x.titulo, x.descripcion, x.n);
    end if;
  end loop;

  -- 3) Consigue citas: «El Facebook» → «Redes sociales»
  update ent_lecciones set titulo = 'Redes sociales', descripcion = 'Fotos y videos listos para tus estados de WhatsApp y tu Facebook: tres por día.',
         actualizado_en = now()
   where id = '1bd06de3-835c-4c0e-b308-96d47049fc8f';

  -- 4) Haz la presentación: en casa y el taller de cocina
  update ent_modulos set descripcion = 'Cómo hacer la presentación: en casa y en grupo, con el taller de cocina.', actualizado_en = now() where id = v_pres;
  update ent_lecciones set orden = 1, actualizado_en = now() where id = '5d6830d2-a4ae-4ec0-b28b-a3ad7aa195ed';   -- La presentación en casa
  update ent_lecciones set orden = 2, actualizado_en = now() where id = '821cd176-028c-483b-9b97-1b520e9406d6';   -- La presentación grupal (taller de cocina), sigue oculta
  update ent_lecciones set borrada = true, actualizado_en = now()
   where not borrada and id in ('af728251-aef5-43d1-8288-ec95c28085f0',    -- La presentación en la oficina
                                '89c70bda-8a99-4662-ac9b-7ffe5407d8a6',    -- El service (taller de cocina)
                                '62b5c0f7-a5a1-4793-88d2-9f011ff4b17e');   -- Guiones de venta de productos

  -- 5) Después del sí
  update ent_modulos set descripcion = 'Cuando el cliente dice que sí: el contrato, las observaciones, la entrega y el pago de su cuota.', actualizado_en = now() where id = v_si;
  update ent_lecciones set orden = 1, actualizado_en = now() where id = 'bd9c58d9-e782-49c0-9e04-461d4600c0ed';   -- Contratos: contado y crédito
  if not exists (select 1 from ent_lecciones where modulo_id = v_si and not borrada and titulo = 'Observaciones y cómo resolverlas') then
    insert into ent_lecciones (modulo_id, titulo, descripcion, orden)
    values (v_si, 'Observaciones y cómo resolverlas', 'Qué hacer cuando Rena Ware observa un pedido: por qué pasa y cómo se resuelve.', 2);
  end if;
  if not exists (select 1 from ent_lecciones where modulo_id = v_si and not borrada and titulo = 'Despacho y entrega') then
    insert into ent_lecciones (modulo_id, titulo, descripcion, orden)
    values (v_si, 'Despacho y entrega', 'Cuándo sale el pedido, cuándo llega, quién lo recibe y qué hacer si algo pasa.', 3);
  end if;
  update ent_lecciones set orden = 4, actualizado_en = now() where id = '9fc5299c-abeb-4f19-b56f-135357509f33';   -- Cómo paga su cuota el cliente

  -- 6) Crece tu negocio
  update ent_modulos set descripcion = 'Tu ascenso, la afiliación, tu equipo y tu liderazgo.', actualizado_en = now() where id = v_crece;
  update ent_lecciones set titulo = 'Tu ascenso', orden = 1, actualizado_en = now() where id = '528d9b77-530e-4fad-9644-3beedea09d37';   -- antes «Plan de compensación»
  update ent_lecciones set descripcion = 'Cómo invitar y afiliar a nuevas personas.', orden = 2, actualizado_en = now() where id = 'f3cff5cc-51f8-4b46-969f-40d1328d04ce';
  if not exists (select 1 from ent_lecciones where modulo_id = v_crece and not borrada and titulo = 'Forma tu equipo') then
    insert into ent_lecciones (modulo_id, titulo, descripcion, orden)
    values (v_crece, 'Forma tu equipo', 'Cómo acompañar a tus afiliados y enseñarles a sacar citas, presentar y cerrar.', 3);
  end if;
  update ent_lecciones set modulo_id = v_crece, titulo = 'Fortalece tu liderazgo',
         descripcion = 'Liderazgo personal, rutinas y gestión del tiempo, y cómo trabajar los miedos que frenan.', orden = 4, actualizado_en = now()
   where id = 'b0c2cf94-0524-423f-b184-a63d4b893b5c';                       -- antes «Liderazgo personal (Cambiae)»
  update ent_lecciones set orden = 5, actualizado_en = now() where id = '5beda78d-ce82-4a95-a713-041f0ed4c322';   -- La oficina: estructura de reuniones (Nelson no la nombró: queda al final)
  update ent_lecciones set borrada = true, actualizado_en = now() where modulo_id = v_ensena and not borrada;      -- Rutinas y gestión del tiempo · Los miedos: van dentro de «Fortalece tu liderazgo»
  update ent_modulos set borrado = true, actualizado_en = now() where id = v_ensena and not borrado;

  -- 7) Guardado para después: oculto, solo lo ve la oficina
  select id into v_guarda from ent_modulos where padre_id is null and not borrado and titulo = 'Guardado para después';
  if v_guarda is null then
    insert into ent_modulos (titulo, descripcion, orden, activo)
    values ('Guardado para después', 'Lecciones que por ahora no van en ningún módulo. Solo las ve la oficina.', 10, false) returning id into v_guarda;
  end if;
  update ent_lecciones set modulo_id = v_guarda, orden = 1, activo = false, actualizado_en = now() where id = 'bfcb64bb-bae5-4a5c-996c-4f7cb162fed4';   -- Royal Prestige vs. Rena Ware
  update ent_lecciones set modulo_id = v_guarda, orden = 2, activo = false, actualizado_en = now() where id = '29e06302-27b8-4a85-a56c-4f5377397d65';   -- La regla de oro
end $$;

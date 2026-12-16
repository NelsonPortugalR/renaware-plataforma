-- Entrenamientos ordenado por las cuatro actividades clave que dictó Nelson el 16/12/2026: la venta es sacar citas,
-- presentar y cerrar; el liderazgo, enseñar a otros a hacer lo mismo. Lo que decidió ese día:
--   · La presentación: en casa, en la oficina y la grupal (el taller de cocina, que ya existe); «El service (taller de
--     cocina)» también va en la presentación.
--   · El cierre de ventas, en tres partes: cómo dar el precio, manejo de objeciones y la escalera de los seis «no».
--     «El pre-cierre es cómo dar los precios»: se junta con «Cómo dar el precio» (Pre-cierre queda marcada como borrada;
--     no tenía materiales ni avance).
--   · Los contratos van «después del sí», en un módulo nuevo, después de «Cierra la venta» (el nombre lo puso Claude).
--     Reemplaza lo del 13/11/2026, cuando el contrato y el crédito quedaron dentro de «Cierra la venta».
--   · «Desarrolla tu liderazgo» pasa a llamarse «Enseña a otros», con sus tres lecciones.
--   · «Conoce los productos» sigue como está (módulo 2).
-- «Guion para dar el precio» pasa a «Cierra la venta» como «Cómo dar el precio». Las lecciones nuevas no tienen material
-- («Material en preparación»). Se puede volver a correr.
do $$
declare
  v_pres uuid := '97a37b62-4b35-4f28-a66c-54345570fe3d';     -- «Haz la presentación»
  v_cierre uuid := '7136bd0e-ce4c-434c-8314-f46212070490';   -- «Cierra la venta»
  v_lider uuid := '115cbb6c-6bc2-4a04-b027-0ecdd6c2462b';    -- «Enseña a otros» (antes «Desarrolla tu liderazgo»)
  v_si uuid;                                                 -- «Después del sí» (nuevo)
begin
  -- 1) Haz la presentación: en casa, en la oficina, en grupo y el service; después, los productos y la competencia.
  update ent_lecciones set titulo = 'La presentación en casa', descripcion = 'Cómo hacer la presentación en la casa del cliente, paso a paso.',
         orden = 1, actualizado_en = now()
   where id = '5d6830d2-a4ae-4ec0-b28b-a3ad7aa195ed';                       -- antes «La presentación»
  if not exists (select 1 from ent_lecciones where modulo_id = v_pres and not borrada and titulo = 'La presentación en la oficina') then
    insert into ent_lecciones (modulo_id, titulo, descripcion, orden, activo)
    values (v_pres, 'La presentación en la oficina', 'Cómo hacer la presentación cuando el cliente viene a la oficina.', 2, true);
  end if;
  update ent_lecciones set titulo = 'La presentación grupal (taller de cocina)', orden = 3, actualizado_en = now()
   where id = '821cd176-028c-483b-9b97-1b520e9406d6';                       -- antes «Taller de cocina» (sigue oculta)
  update ent_lecciones set modulo_id = v_pres, orden = 4, actualizado_en = now()
   where id = '89c70bda-8a99-4662-ac9b-7ffe5407d8a6';                       -- El service (taller de cocina), antes en el cierre
  update ent_lecciones set orden = 5, actualizado_en = now() where id = '62b5c0f7-a5a1-4793-88d2-9f011ff4b17e';   -- Guiones de venta de productos
  update ent_lecciones set orden = 6, actualizado_en = now() where id = 'bfcb64bb-bae5-4a5c-996c-4f7cb162fed4';   -- Royal Prestige vs. Rena Ware
  update ent_modulos set descripcion = 'Cómo hacer la presentación: en casa, en la oficina y en grupo.', actualizado_en = now() where id = v_pres;

  -- 2) Cierra la venta: sus tres partes.
  update ent_lecciones set modulo_id = v_cierre, titulo = 'Cómo dar el precio',
         descripcion = 'El pre-cierre: la lista de precio regular y la promoción, en el orden para responder cuánto cuesta.',
         orden = 1, actualizado_en = now()
   where id = 'eced8866-831d-4eac-9314-b5e3464c5ae6';                       -- antes «Guion para dar el precio», en la presentación
  update ent_lecciones set borrada = true, actualizado_en = now()
   where id = '324fc369-d06a-4842-ad5d-c9f6c06023b5' and not borrada;      -- Pre-cierre: es lo mismo que «Cómo dar el precio»
  update ent_lecciones set orden = 2, actualizado_en = now() where id = 'a1d74ecc-6079-4499-9f83-72f7ad5bfd1c';   -- Manejo de objeciones
  if not exists (select 1 from ent_lecciones where modulo_id = v_cierre and not borrada and titulo = 'La escalera de los seis «no»') then
    insert into ent_lecciones (modulo_id, titulo, descripcion, orden, activo)
    values (v_cierre, 'La escalera de los seis «no»', 'Cómo seguir después de cada «no» del cliente para cerrar la venta.', 3, true);
  end if;
  update ent_modulos set descripcion = 'Las tres partes del cierre: cómo dar el precio, manejo de objeciones y la escalera de los seis «no».',
         actualizado_en = now() where id = v_cierre;

  -- 3) Después del sí: el módulo nuevo, justo después de «Cierra la venta» (los que siguen bajan un lugar).
  select id into v_si from ent_modulos where padre_id is null and not borrado and titulo = 'Después del sí';
  if v_si is null then
    update ent_modulos set orden = orden + 1, actualizado_en = now() where padre_id is null and not borrado and orden >= 6;
    insert into ent_modulos (titulo, descripcion, orden)
    values ('Después del sí', 'Cuando el cliente dice que sí: el contrato al contado o al crédito.', 6) returning id into v_si;
  end if;
  update ent_lecciones set modulo_id = v_si, orden = 1, actualizado_en = now()
   where id = 'bd9c58d9-e782-49c0-9e04-461d4600c0ed';                       -- Contratos: contado y crédito, antes en el cierre

  -- 4) Enseña a otros: el liderazgo es enseñar a otros a hacer lo mismo.
  update ent_modulos set titulo = 'Enseña a otros', descripcion = 'El liderazgo: enseñar a otros a hacer lo mismo, empezando por ti.',
         actualizado_en = now()
   where id = v_lider;
end $$;

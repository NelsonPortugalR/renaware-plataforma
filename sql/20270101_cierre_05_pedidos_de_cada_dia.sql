-- Cierre del período (/cierre/)
-- 05 · Los pedidos del período abierto entran cada día (ci__preparar, public/cierre/lector.js y ci__cargar, en el 03).
-- Por eso, lo que suma puntos en otras partes de la plataforma cuenta solo lo que ya salió: despachado o entregado.
-- Regla de Nelson, 1/1/2027: lo aprobado todavía no suma, y lo rehusado, observado o rechazado no suma.

do $parche$
declare d text; a text; f text;
begin
  -- a los asesores solo se les suman los pedidos que ya salieron
  foreach f in array array['asesor_inicio', 'asesor_panel_de'] loop
    select pg_get_functiondef(p.oid) into d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f;
    a := 'coalesce(estatus, '''') !~* ''^(RECHAZ|CANCEL)''';
    if position(a in d) > 0 then execute replace(d, a, 'coalesce(estatus, '''') ~* ''^\s*(ENTREG|DESPACH|ENVIAD)'''); end if;
  end loop;
  -- la vista de pedidos: cuenta en puntos lo despachado o entregado
  d := pg_get_viewdef('public.rw_pedidos'::regclass, true);
  a := 'COALESCE(estatus, ''''::text) !~* ''^\s*(RECHAZ|CANCEL)''::text AS cuenta_puntos';
  if position(a in d) > 0 then
    execute 'create or replace view public.rw_pedidos with (security_invoker = on) as ' || replace(d, a, 'COALESCE(estatus, ''''::text) ~* ''^\s*(ENTREG|DESPACH|ENVIAD)''::text AS cuenta_puntos');
  end if;
end $parche$;

-- El chat contesta por una persona (solo para el administrador) y sabe qué pedidos suman
insert into chat_herramientas (nombre, proyecto, tipo, roles, orden, activo, descripcion, parametros, sql, nota)
select 'ficha_persona', proyecto, 'sql', array['admin'], 23, true,
  'Ficha de una persona de la red para contestarle al momento: puntos de este período y de los anteriores, qué le falta y hasta cuándo para su Empiece Ya (o si ya lo ganó y cuándo), qué le falta para ascender o calificar, premios del período, hasta cuándo está activo su código, sus pedidos y cuántos activos tiene en su equipo. Úsala para «¿cuántos puntos tiene…?», «¿qué le falta a…?», «¿ya ganó su Empiece Ya…?», «¿hasta cuándo tiene código…?».',
  '{"type":"object","required":["persona"],"properties":{"persona":{"type":"string","description":"Nombre o parte del nombre."}}}'::jsonb,
  E'\nselect ci__ficha($1->>\'persona\') as ficha\n', 'Módulo cierre, 01/01/2027'
  from chat_herramientas where nombre = 'cierre_periodo' and not exists (select 1 from chat_herramientas where nombre = 'ficha_persona');
update chat_herramientas set actualizado_en = now(), descripcion = 'Puntos por vendedor en un período, según los pedidos de Rena Ware (se leen del back office cada mañana): cuentan los despachados y entregados; los aprobados, observados, rehusados y rechazados no. Trae puntos, pedidos, entregados, despachados, rechazados y soles. Sin pb/anio usa el período actual. Para lo que le falta a una persona usa ficha_persona.'
 where nombre = 'puntos_periodo';
update plataforma_fuentes set actualizado_en = now(), accion = 'Se lee solo cada mañana desde el back office (módulo Cierre). Si falló, pídele a Claude «lee el back office» o sube el reporte de órdenes en «Subir reporte de Rena Ware».',
       nota = 'Desde el 01/01/2027 entran también los pedidos del período abierto. Lo avisa el bloque «Datos oficiales» (reporte-rw).'
 where id = 'reporte-pedidos';

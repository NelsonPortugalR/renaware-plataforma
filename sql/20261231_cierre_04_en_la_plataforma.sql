-- Cierre del período (/cierre/)
-- 04 · El módulo dentro de la plataforma: su aviso en Hoy, su respuesta en el chat, su lugar en el menú y qué hay que cargar en cada período.

-- Un solo aviso en Hoy, y solo para el administrador: cuánto falta y los puntos que siguen por confirmar.
-- Entre el miércoles del cierre y el corte real (viernes, 11:00 a. m.) habla del período que todavía puede sumar.
-- Se puede correr de nuevo: si el bloque ya está, lo cambia por este.
do $parche$
declare d text; i int; f int; b text;
  ini text := '  -- ---- Cierre del período (solo admin): cuánto falta y los puntos que siguen por confirmar ----';
  fin text := '  select coalesce(jsonb_agg(t.x order by case t.x->>''nivel'' when ''alto'' then 0';
begin
  d := pg_get_functiondef('public.hoy_items_v2(text)'::regprocedure);
  f := position(fin in d); if f = 0 then raise exception 'sin ancla'; end if;
  i := position(ini in d); if i = 0 then i := f; end if;
  b := ini || $b$
  -- Entre el miércoles del cierre y el corte real (viernes, 11:00 a. m.) habla del período que todavía puede sumar.
  if p_rol = 'admin' then
    begin
      v_c := ci__vivo(); v_d := periodo_inicio(v_c) + 13 - v_hoy;
      select count(*) filter (where q.estado in ('observado','rebotado')), count(*), coalesce(sum(q.puntos), 0)
        into v_a, v_n, v_pts from ci__pedidos(v_c, v_c) q where q.cuenta = 'pendiente';
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'id','cierre','modulo','Cierre del período',
        'nivel', case when v_a > 0 or (v_n > 0 and v_d <= 3) then 'alto' when v_n > 0 or v_d <= 3 then 'medio' else 'info' end,
        'titulo', case when v_d < 0 then 'Hasta el viernes a las 11:00 a. m. todavía cuenta el P' when v_d = 0 then 'Hoy cierra el P' when v_d = 1 then 'Mañana cierra el P' else 'Quedan ' || v_d || ' días para cerrar el P' end || periodo_numero(v_c)
                  || case when v_n > 0 then ': ' || to_char(v_pts, 'FM999,999') || ' puntos por confirmar' else '' end,
        'detalle', case when v_a > 0 then v_a || case when v_a = 1 then ' pedido observado. ' else ' pedidos observados. ' end else '' end
                  || 'Ahí ves quién está por ganar, por ascender o por perder algo.',
        'enlace','cierre'));
    exception when others then null;
    end;
  end if;

$b$;
  execute left(d, i - 1) || b || substr(d, f);
end $parche$;

-- El chat de la plataforma también lo sabe (regla 11). Solo para el administrador.
insert into chat_herramientas (proyecto, nombre, descripcion, parametros, tipo, sql, roles, orden, activo, nota)
select 'renaware', 'cierre_periodo',
 'El tablero del cierre del período (módulo /cierre/): dónde actuar ahora. Una fila por persona y meta: quién está por terminar su Empiece Ya y hasta cuándo, por ganar un premio, por ascender, en período de gracia, por perder el cargo o por desactivarse, pedidos observados o sin entregar y afiliaciones sin código. Trae lo que tiene, lo que le falta, lo que le faltaría si se confirma lo pendiente, lo que gana, a quién decírselo y cuándo se le escribió por última vez. Úsala para «quién está por…», «qué le falta a…» y para preparar mensajes.',
 '{"type":"object","properties":{"persona":{"type":"string","description":"Filtra por nombre."},"tema":{"type":"string","description":"ey, ey_cero, ascenso, lider, gracia, cargo, desactivar, premio, viaje, pedido o codigo."}}}'::jsonb,
 'sql', $q$
select orden, bloque, persona, tema, vence, tiene, falta, con_lo_pendiente, gana, detalle, se_le_dice_a, trato, ultimo_mensaje
from ci__brecha(null, coalesce($1->>'persona', ''), coalesce($1->>'tema', ''))
$q$, '{admin}', 24, true, 'Módulo cierre, 31/12/2026'
 where not exists (select 1 from chat_herramientas where proyecto = 'renaware' and nombre = 'cierre_periodo');

-- El menú: primero en «Equipo», solo para el administrador.
insert into plataforma_modulos (id, nombre, descripcion, url, roles, orden, activo, acceso, grupo)
values ('cierre', 'Cierre del período', 'Quién está por ganar, ascender o perder algo.', '/cierre/', '{admin}', 19, true, 'hub', 'Equipo')
on conflict (id) do update set nombre = excluded.nombre, descripcion = excluded.descripcion, url = excluded.url, roles = excluded.roles,
  orden = excluded.orden, activo = excluded.activo, acceso = excluded.acceso, grupo = excluded.grupo;

-- Vigencia de los datos: lo que el tablero no puede saber solo.
insert into plataforma_fuentes (id, nombre, accion, modulo, roles, cadencia, dia, aviso_dias, ultima_sql, vence_sql, en_hoy, activo, orden, nota) values
('cierre-oficial', 'Cierre oficial para el tablero del período', 'Pídele a Claude: «carga el cierre en el tablero». Lee del back office puntos finales, afiliados, títulos y por desactivarse.',
 'cierre', '{admin}', 'periodo', 3, 1, 'select periodo_inicio(max(ind)) from ci_oficial', null, true, true, 21, 'El back office tiene la data final el viernes después del cierre.'),
('cierre-concursos', 'Concursos del período en el tablero', 'Pídele a Claude que pase a reglas los concursos del boletín nuevo.',
 'cierre', '{admin}', 'vigencia', 0, 0, 'select max(desde) from ci_concursos where activo', 'select max(hasta) from ci_concursos where activo', true, true, 22, 'Sin ellos el tablero sigue con puntos, Empiece Ya y ascensos, pero no con premios.')
on conflict (id) do update set nombre = excluded.nombre, accion = excluded.accion, modulo = excluded.modulo, roles = excluded.roles, cadencia = excluded.cadencia, dia = excluded.dia,
  aviso_dias = excluded.aviso_dias, ultima_sql = excluded.ultima_sql, vence_sql = excluded.vence_sql, en_hoy = excluded.en_hoy, activo = excluded.activo, orden = excluded.orden, nota = excluded.nota;

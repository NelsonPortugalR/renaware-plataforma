-- Motor de equipo: salida a campo (miércoles en la mañana) y módulos (viernes). Nelson los dice semana a semana (1/1/2027).
-- La Bandeja le pregunta desde el domingo; con la hora y el lugar quedan en el horario de Entrenamientos, como cualquier otra actividad,
-- y de ahí salen solos en las invitaciones de cada persona, en la asistencia y en el aviso al grupo. Solo agrega: una función.
create or replace function me_evento_agregar(p_que text, p_fecha date, p_hora text, p_lugar text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare r hor_eventos; v_hora time; v_titulo text := case p_que when 'campo' then 'Salida a campo' when 'modulos' then 'Módulos' end;
begin
  if not tiene_rol('admin') then raise exception 'Solo el administrador puede agregar actividades.'; end if;
  if v_titulo is null then raise exception 'Aquí solo se agregan campo y módulos. Lo demás, en el horario.'; end if;
  begin v_hora := date_trunc('minute', nullif(btrim(p_hora), '')::time); exception when others then raise exception 'Revisa la hora.'; end;
  if v_hora is null then raise exception 'Falta la hora.'; end if;
  if p_fecha is null or p_fecha > hoy_lima() + 20 or p_fecha + v_hora <= now() at time zone 'America/Lima' then raise exception 'Esa fecha ya pasó o está muy lejos.'; end if;
  if exists (select 1 from hor_eventos e where e.fecha = p_fecha and e.activo and e.titulo ~* case p_que when 'campo' then 'campo' else 'm[oó]dulo' end) then raise exception 'Ya está en el horario de ese día.'; end if;
  insert into hor_eventos (fecha, hora, titulo, lugar, modo, tipo, asistencia, publico, activo, editado, web)
    values (p_fecha, v_hora, v_titulo, left(nullif(btrim(regexp_replace(coalesce(p_lugar, ''), '\s+', ' ', 'g')), ''), 160), 'presencial', 'evento', true, true, true, true, false) returning * into r;
  return jsonb_build_object('id', r.id, 'f', r.fecha, 'h', to_char(r.hora, 'HH24:MI'), 't', r.titulo, 'modo', r.modo, 'tipo', r.tipo, 'lugar', r.lugar, 'quien', null, 'enlace', null, 'nota', null, 'det', null,
    'asis', true, 'activo', true, 'fijo', false, 'n', 0, 'tomada', false);
end $function$;
revoke all on function me_evento_agregar(text, date, text, text) from public, anon;
grant execute on function me_evento_agregar(text, date, text, text) to authenticated;

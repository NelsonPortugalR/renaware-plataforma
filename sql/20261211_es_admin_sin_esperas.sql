-- es_admin: la sesión de clave sigue valiendo 30 días desde su último uso, pero la hora de uso se anota
-- como mucho cada 5 minutos, nunca dentro de una consulta de solo lectura y sin esperar si otra llamada
-- de la misma sesión ya la está anotando (for update skip locked).
--
-- Por qué (11/12/2026): desde el 10/12 cada llamada actualizaba la fila de admin_sesion. Las páginas que
-- cargan varias cosas a la vez con la misma sesión se hacían cola (la segunda esperaba a que terminara la
-- primera) y pasaban los 3 s que tiene anon; y las funciones stable que validan sesión (wa_auto_datos,
-- wa_auto_sesion) fallaban siempre con «cannot execute UPDATE in a read-only transaction».
-- Aplicado como migración es_admin_sin_esperas; el comentario de la función se agregó aparte.

create or replace function public.es_admin(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_token is null then return false; end if;
  perform 1 from admin_sesion
   where token = p_token and not revocada and ultimo_uso > now() - interval '30 days';
  if not found then return false; end if;
  if current_setting('transaction_read_only', true) is distinct from 'on' then
    update admin_sesion s set ultimo_uso = now()
      from (select a.token from admin_sesion a
             where a.token = p_token and not a.revocada and a.ultimo_uso < now() - interval '5 minutes'
             for update skip locked) x
     where s.token = x.token;
  end if;
  return true;
end $function$;

comment on function public.es_admin(uuid) is 'Valida la sesión de clave (admin_sesion): vale 30 días desde su último uso. El uso se anota como mucho cada 5 minutos, con skip locked y nunca en solo lectura: así las cargas en paralelo de una página no se hacen cola y las funciones stable pueden llamarla (11/12/2026).';

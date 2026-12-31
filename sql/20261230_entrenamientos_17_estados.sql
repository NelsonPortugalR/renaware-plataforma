-- Entrenamientos › Consigue citas › «Redes sociales»: las fotos y los videos de cada día para publicar en los estados de
-- WhatsApp y en Facebook (Nelson, 30/12/2026). Reglas suyas:
--   · tres por día, listos para publicar o descargar;
--   · se pueden descargar los de hoy y los de los próximos 3 días, «no más»;
--   · los días anteriores salen solo para verlos.
-- A la asesora la función le manda los últimos 30 días, hoy y los próximos 3; lo que viene después no sale de la base. La
-- oficina recibe el calendario entero.
-- Los archivos viven en el bucket «entrenamientos», una carpeta por carga, como los materiales de las lecciones. El
-- calendario de cada mes se carga con herramientas/estados/ (ver README). Se puede volver a correr.

create table if not exists public.ent_estados_piezas (
  id text primary key,                          -- la clave del banco de piezas: prod-000125, tip-huevo…
  etiqueta text not null,                       -- Tip, Producto, Receta, «Promoción · Especial 2»…
  formato text not null check (formato in ('foto', 'video')),
  titulo text not null,
  texto text,                                   -- lo que se escribe al subirla (algunas van sin texto)
  ruta text not null,                           -- dentro del bucket «entrenamientos»
  mini text not null,                           -- la miniatura
  content_type text not null,
  bytes bigint,
  segundos numeric,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create table if not exists public.ent_estados_dias (
  fecha date not null,
  orden smallint not null check (orden between 1 and 9),
  hora time not null,
  pieza_id text not null references public.ent_estados_piezas (id),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  primary key (fecha, orden)
);
create index if not exists ent_estados_dias_pieza on public.ent_estados_dias (pieza_id);
alter table public.ent_estados_piezas enable row level security;
alter table public.ent_estados_dias enable row level security;
revoke all on public.ent_estados_piezas, public.ent_estados_dias from anon, authenticated;
comment on table public.ent_estados_piezas is 'Fotos y videos para los estados del equipo (Entrenamientos, Redes sociales). Se leen con ent_estados(token).';
comment on table public.ent_estados_dias is 'Qué pieza va cada día y a qué hora (Entrenamientos, Redes sociales). Se lee con ent_estados(token).';

create or replace function public.ent_estados(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare q jsonb; v_admin boolean; v_hoy date := hoy_lima();
begin
  q := ent_quien(p_token);
  v_admin := q->>'rol' = 'admin';
  return jsonb_build_object(
    'hoy', v_hoy,
    'adelante', 3,                              -- hasta cuántos días después de hoy se puede descargar
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object('fecha', x.fecha, 'piezas', x.piezas) order by x.fecha)
        from (select d.fecha,
                     jsonb_agg(jsonb_build_object('n', d.orden, 'hora', to_char(d.hora, 'HH24:MI'), 'id', p.id, 'etiqueta', p.etiqueta,
                       'formato', p.formato, 'titulo', p.titulo, 'texto', p.texto, 'ruta', p.ruta, 'mini', p.mini,
                       'content_type', p.content_type, 'bytes', p.bytes, 'segundos', p.segundos) order by d.orden) as piezas
                from ent_estados_dias d join ent_estados_piezas p on p.id = d.pieza_id
               where d.activo and (v_admin or d.fecha between v_hoy - 30 and v_hoy + 3)
               group by d.fecha) x), '[]'::jsonb));
end $function$;
revoke all on function public.ent_estados(uuid) from public;
grant execute on function public.ent_estados(uuid) to anon, authenticated;

-- Vigencia: avisa en Hoy una semana antes de que se acabe el calendario cargado.
insert into public.plataforma_fuentes (id, nombre, accion, modulo, roles, cadencia, dia, aviso_dias, ultima_sql, vence_sql, orden, nota)
values ('estados-equipo', 'Fotos y videos para los estados del equipo',
        'Pídele a Claude el calendario del mes que sigue (tres por día) y que lo cargue en Entrenamientos, en la lección Redes sociales.',
        'entrenamientos', array['admin'], 'vigencia', 0, 7,
        'select (max(creado_en) at time zone ''America/Lima'')::date from ent_estados_dias',
        'select max(fecha) from ent_estados_dias where activo', 82,
        'Cuando se acaba, la lección dice que las próximas vienen en camino.')
on conflict (id) do nothing;

-- Cierre del período (/cierre/), módulo con prefijo ci_
-- 01 · Tablas. Todo es aditivo. Ninguna guarda copias de personas, clientes ni pedidos: enlaza eq_personas,
-- crm_pedidos y registros. RLS activo y sin políticas: el navegador solo entra por las funciones de 03.
-- Este repositorio es público: aquí va la estructura, nunca nombres ni celulares. Esos datos se cargan en la base.

-- Cómo se le habla a cada persona y qué se hace con lo suyo (la ficha de trato de los mensajes por persona).
create table if not exists ci_personas (
  persona_id     uuid primary key references eq_personas(id),
  misma_que      uuid references eq_personas(id),          -- fila repetida de la misma persona: sus pedidos y afiliados cuentan para esta otra
  celular        text,                                     -- solo si eq_personas no lo tiene
  llaman         text,                                     -- cómo la llama Nelson: «Sra. Carmen»
  nombrar        text,                                     -- cómo se la nombra ante otra persona: «la Sra. Carmen»
  trato          text check (trato in ('tú','usted')),
  genero         text check (genero in ('f','m')),
  saludo         text,
  despedida      text,
  mensaje        boolean not null default true,            -- false: a ella no se le escribe, lo suyo va a avisar_a
  avisar_a       uuid references eq_personas(id),
  mueve_equipo   boolean,                                  -- true: se le cuenta también lo de más abajo; false: no se le habla de mover a su equipo
  nota           text,
  actualizado_en timestamptz not null default now(),
  perdio_codigo  int                                       -- período en que perdió su código, si fue antes de la primera lista oficial (P26/2026)
);
alter table ci_personas add column if not exists perdio_codigo int;

-- Historia de títulos: una fila cada vez que cambia. 0 Asesor, 1 Desarrollador de Equipo, 2 Líder, 3 Líder Senior,
-- 4 Líder Ejecutivo, 5 Silver, 6 Gold, 7 Platinum. gracia: períodos en los que califica con el GPV de gracia.
create table if not exists ci_titulos (
  persona_id  uuid not null references eq_personas(id),
  desde_ind   int  not null,
  titulo      int  not null check (titulo between 0 and 7),
  gracia      int[] not null default '{}',
  fuente      text,
  nota        text,
  creado_en   timestamptz not null default now(),
  primary key (persona_id, desde_ind)
);

-- Ingresos y reingresos oficiales (Reclutas ingresados del back office). Un período con filas aquí manda sobre eq_personas.ingreso_fecha.
create table if not exists ci_ingresos (
  persona_id      uuid not null references eq_personas(id),
  ind             int  not null,
  fecha           date,
  patrocinador_id uuid references eq_personas(id),
  fuente          text,
  creado_en       timestamptz not null default now(),
  primary key (persona_id, ind)
);

-- Órdenes del período abierto, tal como se ven en el back office en cada lectura. Cuando el período entra a crm_pedidos, manda crm_pedidos.
create table if not exists ci_ordenes (
  n_orden      bigint primary key,
  id_vendedor  bigint,
  vendedor     text,                                       -- tal como sale en la lista: en una autocompra sale el patrocinador, y los puntos son de quien compra (se cruza con registros)
  puntos       int,                                        -- los «Puntos» del detalle, con el puntaje adicional; el PV de la lista es la base
  estado       text,                                       -- el texto del back office, sin cambiarlo
  fecha_orden  date,
  cliente      text,
  leido_en     timestamptz not null default now(),
  despachado_el date,
  entregado_el  date,
  nota          text,                                      -- lo que escribió Créditos en el pedido
  suma          boolean                                    -- false: ya figura despachado, pero el volumen del back office todavía no lo cuenta
);

-- Lo que Nelson marca a mano sobre un pedido mientras no llega el dato oficial. Nada se borra: vale la última sin anular.
create table if not exists ci_marcas (
  id         bigint generated always as identity primary key,
  clave      text not null,                                -- 'O' + número de orden, o 'R' + código del registro
  estado     text not null check (estado in ('registrado','evaluacion','observado','aprobado','despachado','entregado','rechazado','cancelado')),
  nota       text,
  por        uuid,
  creado_en  timestamptz not null default now(),
  anulado_en timestamptz
);
create index if not exists ci_marcas_clave on ci_marcas (clave, creado_en desc);

-- Concursos pasados a números. computo: por_periodo (se gana en cada período), cada_periodo (hay que repetirlo en todos),
-- acumulado (se suma toda la vigencia), viaje (ascender, calificar y ganadores de Empiece Ya).
create table if not exists ci_concursos (
  id            text primary key,
  programa      text not null,
  categoria     text,
  nivel         text,
  premio        text not null,
  premio_corto  text,
  regla         text,
  desde         date not null,
  hasta         date not null,
  computo       text not null check (computo in ('por_periodo','cada_periodo','acumulado','viaje')),
  requisitos    jsonb not null default '{}',               -- ppv, gpv, afiliados, ganadores_ey, asciende_a[], califica{n,gpv}, ganadoras{concursos[],n}
  titulo_desde  int,
  titulo_hasta  int,
  titulo_al     int,                                       -- período (índice) al cierre del cual se mira el título
  excluye_ey    boolean not null default false,            -- no participa quien corre su propio Empiece Ya
  excluye_nivel3 boolean not null default false,
  excluidos     uuid[] not null default '{}',
  duplica_ey    int,                                       -- con estos Empiece Ya personales en el período, el bono se duplica
  grupo         text,                                      -- en un mismo grupo se gana solo el de mayor orden
  orden         int not null default 0,
  valor         int not null default 0,                    -- valor aproximado en soles, para ordenar
  fuente        text,
  nota          text,
  activo        boolean not null default true,
  creado_en     timestamptz not null default now()
);

-- Reglas numéricas: ascenso, cargo, ediciones del Empiece Ya, puntaje extra, topes para los avisos.
create table if not exists ci_reglas (
  id             text primary key,
  valor          jsonb not null,
  nota           text,
  actualizado_en timestamptz not null default now()
);

-- Lista oficial de por desactivarse de cada período (Actividad reciente del back office).
create table if not exists ci_desactivar (
  ind         int not null,
  persona_id  uuid not null references eq_personas(id),
  ultimo_gpv  int,                                         -- último período con puntos de grupo
  gano_ey     boolean,
  nota        text,
  creado_en   timestamptz not null default now(),
  se_mantuvo  boolean not null default false,              -- al cierre llegó a los 250 puntos: conservó el código
  primary key (ind, persona_id)
);

-- Qué se le dijo a cada quien en el período. Nada se borra.
create table if not exists ci_avisos (
  id          bigint generated always as identity primary key,
  ind         int not null,
  persona_id  uuid not null references eq_personas(id),
  tema        text not null default 'mensaje',
  texto       text,
  canal       text not null default 'whatsapp',
  momento     timestamptz not null default now(),
  por         uuid,
  anulado_en  timestamptz
);
create index if not exists ci_avisos_persona on ci_avisos (persona_id, ind, momento desc);

-- Cifras de la raíz en el back office al cierre: contra ellas se comprueba que el tablero cuadra.
create table if not exists ci_oficial (
  ind        int primary key,
  tov        int,
  gpv        int,
  nuevos     int,
  pagado     int,                                          -- título con el que pagó Rena Ware
  leido_en   timestamptz,
  nota       text
);

-- Volumen oficial de cada persona al cierre (Volumen del back office): contra él se comprueba, y su título pagado manda en los períodos cerrados.
create table if not exists ci_volumen_oficial (
  persona_id uuid not null references eq_personas(id),
  ind        int  not null,
  ppv        int,
  gpv        int,
  tov        int,
  titulo     int,
  pagado     int,
  leido_en   timestamptz,
  primary key (persona_id, ind)
);

-- Cuándo se leyó cada cosa del back office.
create table if not exists ci_lecturas (
  id        bigint generated always as identity primary key,
  que       text not null check (que in ('pedidos','afiliados','titulos','desactivarse','volumen')),
  ind       int not null,
  leido_en  timestamptz not null default now(),
  nota      text,
  ppv       int,                                           -- las cifras de la raíz en esa lectura, para comprobar que el tablero cuadra con el período abierto
  gpv       int,
  tov       int,
  nuevos    int
);

do $$
declare t text;
begin
  foreach t in array array['ci_personas','ci_titulos','ci_ingresos','ci_ordenes','ci_marcas','ci_concursos','ci_reglas','ci_desactivar','ci_avisos','ci_oficial','ci_volumen_oficial','ci_lecturas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

comment on table ci_personas   is 'Cierre del período: trato y destino de los mensajes de cada persona.';
comment on table ci_titulos    is 'Cierre del período: historia de títulos (0 Asesor … 7 Platinum).';
comment on table ci_ingresos   is 'Cierre del período: ingresos y reingresos oficiales por período.';
comment on table ci_ordenes    is 'Cierre del período: órdenes del período abierto vistas en el back office.';
comment on table ci_marcas     is 'Cierre del período: estado de un pedido marcado a mano mientras no llega el oficial.';
comment on table ci_concursos  is 'Cierre del período: concursos pasados a números.';
comment on table ci_reglas     is 'Cierre del período: reglas numéricas.';
comment on table ci_desactivar is 'Cierre del período: por desactivarse, lista oficial de cada período.';
comment on table ci_avisos     is 'Cierre del período: a quién ya se le escribió.';
comment on table ci_oficial    is 'Cierre del período: cifras de la raíz en el back office.';
comment on table ci_volumen_oficial is 'Cierre del período: volumen oficial por persona al cierre.';
comment on table ci_lecturas   is 'Cierre del período: cuándo se leyó cada cosa.';

-- Filas que se pasan unas funciones a otras
do $$
begin
  if to_regtype('ci_t_vol') is null then
    create type ci_t_vol as (persona_id uuid, ind int, ppv int, gpv int, tov int, gpv_sin_de int, rango int, rango_antes int, gracia boolean, califica boolean, grupos int);
  end if;
  if to_regtype('ci_t_ey') is null then
    create type ci_t_ey as (persona_id uuid, pat uuid, cohorte int, fin int, edicion text, oficial boolean, con_codigo boolean, fecha date, ppv int, gpv int, afiliados uuid[],
      asciende boolean, nivel int, nivel_antes int, primero_en int, nivel_en int, gano_antes boolean, sin_bases boolean);
  end if;
  if to_regtype('ci_t_con') is null then
    create type ci_t_con as (concurso text, persona_id uuid, cumple boolean, motivo text, parte numeric, cerca boolean, ppv int, gpv int, afiliados int, ganadores int, ganadoras int,
      f_ppv int, f_gpv int, f_afiliados int, f_ganadores int, f_ganadoras int, veces int, periodos int, dobla boolean, detalle jsonb);
  end if;
end $$;

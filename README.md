# Plataforma · Equipo Arequipa

Un solo acceso para todo. El equipo de oficina entra con correo y contraseña;
los asesores, con su DNI. Desde aquí se abre cada módulo ya con sesión.

**Los asesores entran con su DNI desde el 12/11/2026** (antes, con su celular; lo decidió Nelson: el
celular de un asesor lo tiene cualquier cliente). `asesor_login` recibe el DNI en su parámetro de
siempre y deja entrar a la persona activa de `eq_personas` que tiene ahí su DNI (el celular no hace
falta), o al invitado de `asesores` con DNI. La sesión guarda en `asesor_sesion.celular` la llave de
la persona: su celular o, si no tiene uno en la base, su DNI de 8 dígitos; `asesor_panel_de` la
reconoce por cualquiera de los dos. SQL: `renaware-peru/sql/20261112_06_ingreso_con_dni.sql` y
`20261112_07_basta_el_dni.sql`.

## Archivos

- `public/index.html` — el hub de la oficina: acceso único (a la asesora la manda a `/asesores/`), caja **Pregúntale** (abre `/chat/`
  con la pregunta), pantalla **Hoy** (lo que hay que atender, ordenado por
  urgencia; a la vista lo urgente y como mínimo 3, el resto con un toque),
  **Herramientas** por grupo con el globo de pendientes de cada una, carga del
  reporte de pedidos (`#importar`), conciliación con Rena Ware (`#conciliar`) y
  **Vigencia de los datos** (`#vigencia`: qué toca volver a subir y cuándo vence).
- `public/test/index.html` — el **Test del Nivel 0** (`/test/`): el asesor lo
  rinde y la oficina ve resultados, prueba el test, apaga preguntas y ajusta
  (`/test/#oficina`). Ver más abajo.
- `public/chat/index.html` — **Pregúntale** (`/chat/`): el chat en lenguaje
  natural sobre toda la base. Usa la misma sesión del hub. Ver más abajo.
- `public/cierre/index.html` — el **Motor de equipo** (`/cierre/`, solo administrador). En **Período** está el cierre:
  dónde actuar, la meta de Nelson, los pedidos, los Empiece Ya, los premios, los ascensos, los códigos por vencer, los
  rankings, la ficha que contesta por cada persona, y los reportes de cierre y parcial con el mensaje de cada una. Ver más abajo.
- `public/cierre/motor.js` — las otras cinco secciones: **Tablero**, **Enviar**, **Bandeja**, **Asistencia** y **Equipo**. Ver más abajo.
- `public/cierre/facturas.js` — las comisiones por facturar y las declaraciones del equipo, dentro del motor. Ver más abajo.
- `public/cierre/grupo.js` — lo que va al grupo de WhatsApp del equipo, dentro de la Bandeja, y `public/cierre/laminas.js`, que dibuja sus imágenes
  (invitaciones, TOP 10, ganadores) con las tipografías de `public/cierre/fuentes/`. Ver más abajo.
- `public/cierre/bienvenida.js` — copia de `supabase/functions/wa-auto/reglas.js` del repositorio `renaware-bienvenida`: los
  textos de la bienvenida. No se edita aquí: si cambian allá, se vuelve a copiar.
- `public/cierre/lector.js` — lee el back office de Rena Ware desde un navegador que corre scripts. Solo lee. Ver más abajo.
- `public/asesores/index.html` — la **plataforma de asesores** (`/asesores/`): el inicio de la
  asesora con lo suyo, el buscador, precios, zonas de crédito, premios, Nivel Cero y puntos
  («¿ya ganó Empiece Ya?» está hecho pero apagado para las asesoras); y dentro, **Entrenamientos**, **Listas** (`#listas`) y **Horario**
  (`#horario`), que la oficina edita ahí mismo. Asesor con su DNI; oficina con la sesión
  de la plataforma o la clave. Ver más abajo.
- `public/entrenamientos/index.html` — solo redirige a `/asesores/` (enlaces viejos).
- `public/lecciones/<clave>/index.html` — las **lecciones en tarjetas** de Entrenamientos
  (`circulo-de-influencia/` y `frase-de-oro/`, 6/12/2026; `el-modulo/`, 7/12/2026; `taller-de-cocina/`, 9/12/2026;
  `primero-la-cita/`, 16/12/2026),
  con sus letras en `public/lecciones/fuentes/`
  (Montserrat y Source Sans 3, licencia SIL OFL al lado). Ver Entrenamientos más abajo.
- `pruebas/prueba_leccion.js`, `pruebas/prueba_leccion_frase.js`, `pruebas/prueba_leccion_modulo.js`,
  `pruebas/prueba_leccion_taller.js` y `pruebas/prueba_leccion_primero.js` —
  pruebas de cada lección en tarjetas en un celular con Chromium y un Supabase simulado (lo común en
  `pruebas/leccion_comun.js`): `node pruebas/prueba_leccion.js [carpeta_capturas]`, necesita playwright;
  si está instalado global: `NODE_PATH=$(npm root -g) node pruebas/prueba_leccion.js` (111 comprobaciones;
  la de la frase de oro, 128; la del módulo, 144; la del taller de cocina, 121; la de «Primero, la cita», 119).
- `pruebas/prueba_asesores.py` — pruebas de la plataforma de asesores y del modo oficina en un
  Chromium real con un Supabase simulado (`python3 pruebas/prueba_asesores.py [carpeta_capturas]`).
- `herramientas/estados/cargar.py` — sube las fotos y los videos de un mes para «Redes sociales» y escribe el SQL
  del calendario. Ver Entrenamientos más abajo.
- `pruebas/prueba_cierre.js` — pruebas del cierre del período en un celular con Chromium y un Supabase simulado, con
  gente inventada (`NODE_PATH=$(npm root -g) node pruebas/prueba_cierre.js [carpeta_capturas]`; 242 comprobaciones).
- `pruebas/prueba_lector.js` — pruebas del lector del back office contra uno de mentira (19 comprobaciones).
- `pruebas/prueba_respaldo.py` — la descarga del respaldo en un Chromium real.
- `supabase/functions/chat/` — la Edge Function del chat (el ciclo con la API de Claude).
- `pruebas/prueba_chat.js` — pruebas del chat (`node pruebas/prueba_chat.js`).
- `public/_headers`, `public/404.html` — configuración.
- `wrangler.toml` — dice que el sitio son los archivos de `public/`.
- `sql/` — copia de las migraciones de la base aplicadas desde este chat (las demás están en el historial de Supabase).
- `supabase/functions/traspaso/` — la Edge Function que canjea los códigos de traspaso.
- `pruebas/prueba.js` — pruebas del hub con un Supabase simulado (`node pruebas/prueba.js`, necesita `npm install jsdom@24`: las versiones nuevas cambiaron la consola virtual).
- `pruebas/prueba_test.js` — pruebas del test (`node pruebas/prueba_test.js`), con
  `pruebas/simulador_test.js` (el Supabase simulado del test). `pruebas/capturas_test.js
  <carpeta>` saca capturas en un celular con Chromium (necesita playwright).
- `sql/pruebas/test_nivel0_simulacion.sql` — simulación completa en la base real:
  inscrito de prueba con 5 clases, rinde con 5 errores (aprueba igual), premio, sincronías (también
  al deshacer entregas), entrada solo con el Nivel Cero, doble inicio, anulación y
  bloqueado, todo con DNI. Termina con un error a propósito para que todo se deshaga.

## Cómo se publica

Sitio estático, sin build. Cloudflare está conectado a este repositorio:
**cada push a `main` publica**. En Cloudflare el proyecto es un Worker con
assets (como `renaware-registro`): *Build command* vacío, *Deploy command*
`npx wrangler deploy`.

## Cómo está armado el menú

De arriba abajo, en el celular:

1. **Hola + período**: el reloj de Rena Ware (día x de 14, cuándo cierra) y el
   último reporte oficial.
2. **Pregúntale**: una caja como buscador. Lo que se escriba se abre en `/chat/`
   ya preguntado. Es la entrada transversal: sirve cuando uno no sabe en qué
   herramienta está el dato.
3. **Hoy**: lo que hay que atender, ordenado por urgencia. A la vista lo urgente y
   como mínimo 3 cosas; «Ver los otros N pendientes» abre el resto, para que las
   herramientas no queden lejos.
4. **Herramientas**, agrupadas por lo que la persona está haciendo, no por el
   sistema: **Vender** (precios, zonas de crédito, registrar), **Pedidos**
   (revisar registros, pedidos y clientes, subir reporte, conciliar), **Equipo**
   (premios, Empiece Ya, Nivel Cero, test, bienvenida, local), **Oficina**
   (reparaciones, facturación). Cada tarjeta lleva un globo con cuántos
   pendientes de Hoy le tocan y de qué urgencia: el menú también es un tablero.
   Las asesoras ven solo lo suyo (precios y zonas; test si están en el Nivel
   Cero; local si son socias) y, con un solo grupo, sin encabezados.

Todo eso sale de `plataforma_modulos` + `plataforma_menu()` + `hoy()`; el hub no
tiene escrito ningún nombre de módulo salvo `chat` (la caja) y los dos internos
(`#importar`, `#conciliar`).

## Vigencia de los datos (`#vigencia`)

La plataforma se alimenta de cosas que alguien tiene que volver a subir: las
listas de precios cuando vencen, el reporte de pedidos al cerrar el período, el
reporte Aurora (montos y pendientes por facturar), las declaraciones del mes,
los resultados de premios y de Empiece Ya, el catálogo de premios, la lista de
zonas de crédito, el horario del local, las clases del Nivel Cero, las fichas
del chat, los premios por recibir. Todo eso está en un catálogo:

- `plataforma_fuentes` — una fila por fuente: `nombre`, `accion` (qué hacer y
  dónde), `modulo` (a dónde lleva), `roles`, `cadencia` (`vigencia`, `periodo`,
  `mensual`, `semanal`, `evento`), `dia` (días después del cierre / día del mes
  / tolerancia / espera máxima), `aviso_dias`, y tres `SELECT` de solo lectura:
  `ultima_sql` (última vez que se alimentó; en `periodo`, una fecha dentro del
  último período cubierto), `vence_sql` (hasta cuándo sirve lo cargado) y
  `pendientes_sql` (cuántos elementos esperan). Un disparador los valida con el
  mismo validador del chat (`chat_sql_valida`). `en_hoy = false` cuando el
  módulo ya avisa eso en Hoy por su cuenta (reporte de pedidos, FPD, Empiece
  Ya, premios por recibir): así no salen dos tarjetas.
- `plataforma_fuentes_estado(rol)` — evalúa cada fuente y devuelve `estado`
  (`al_dia`, `por_vencer`, `vencido`, `error`), `vence`, `dias`, `detalle`,
  `cadencia_texto`, `ultima_texto`. Un SQL roto sale como `error`, no se
  esconde.
- Hoy agrega una tarjeta **Vigencia** por cada fuente vencida o por vencer
  («Vencido: …», «Vence en 7 días: …»), que abre el módulo donde se sube.
- `#vigencia` muestra todas, por estado, con su cadencia y la última vez.

Agregar una fuente nueva es una fila. SQL en `sql/20261103_vigencia_de_los_datos.sql`.

## Respaldo (`#respaldo`, solo administrador)

El plan gratuito de Supabase no hace backups, así que la base se copia a sí misma:

- **Cada madrugada** (2:40 a. m., tarea `respaldo_diario`) `respaldo.correr()` guarda todas las tablas
  y el SQL para rehacer la estructura en el esquema `respaldo`, que no se expone por la API.
  Hay siete casilleros diarios (`dia-1`..`dia-7`, se pisan cada semana), tres mensuales
  (`mes-0`..`mes-2`) y uno `manual`. Una copia pesa unos 4 MB.
- **`respaldo.cambios`** guarda la historia de cada función, tabla, vista, política, disparador
  (también los de eventos propios, como la guardia de las vistas), índice y tarea: una fila cada
  vez que cambia su definición. Sirve para ver qué cambió y cuándo, y para recuperar la versión
  anterior de una función. Así se supo, el 13/11, que una vista cerrada se había vuelto a abrir.
- **La pantalla** (`pantallaRespaldo`) dice si la copia corrió, la descarga a este dispositivo
  (`respaldo-plataforma-AAAA-MM-DD.json.gz`: datos y estructura en un solo archivo) y baja los
  archivos de Storage por carpeta en `.zip`. Esa descarga es la única copia **fuera** de Supabase;
  Vigencia la pide una vez al mes (`respaldo-copia-fuera`) y avisa si la copia diaria deja de
  correr (`respaldo-diario`).
- **Recuperar un dato**: `select o from respaldo.objetos('dia-2', 'public.registros') o where …`
  devuelve las filas tal como estaban ese día. `respaldo.verificar('dia-3')` reconstruye cada tabla
  desde la copia y la compara con la viva (la prueba de restauración).

Todo el SQL está en `sql/20261111_respaldo.sql`. Pruebas: `node pruebas/prueba.js` (pantalla, archivo,
`.zip` validado con Python) y `python3 pruebas/prueba_respaldo.py` (la descarga comprimida en un
Chromium real).

## Seguridad de la base

- **`plataforma_salud()`** revisa la base, y lo que encuentra sale en Hoy para el administrador: tablas sin
  reglas, lo que se puede leer o escribir sin sesión, funciones públicas que escriben o leen personas sin pedir
  sesión, vistas que leen con el permiso de su dueño, archivos que cualquiera puede subir, módulos sin grupo o
  sin bloque en Hoy.
- **Las vistas quedan seguras solas.** La guardia `plataforma_vistas_seguras` (un disparador de eventos) le pone
  `security_invoker` a toda vista que se crea o se vuelve a crear en `public`. Nació el 13/11/2026: `fact_listos`
  (RUC, cuentas, CCI) se había cerrado el 10/11, se volvió a crear desde otra conversación y quedó abierta de
  nuevo; lo avisó la historia de cambios del respaldo. Regla: lo que haya que mostrar sin sesión se hace con una
  función, no con una vista.
- **Cerrar sin borrar.** Una política que sobra no se quita (eso pide una confirmación que desde un chat nadie
  alcanza a responder): se deja sin efecto con `alter policy … using (false) with check (false)`, se crea la de
  lectura si hace falta y se quitan los permisos de escritura. `plataforma_salud()` no cuenta las políticas sin
  efecto. Así se cerró el 13/11 la escritura directa del Local del equipo.
- SQL en `sql/20261110_seguridad_01_cierres.sql`, `sql/20261113_seguridad_02_vistas_seguras.sql` y
  `sql/20261113_seguridad_03_salud_politicas_sin_efecto.sql`. Lo que sigue abierto (el formulario de registro y
  las carpetas de archivos sin boleto) está en el documento del proyecto `claude/revision-plataforma-2026-11.md`.

## Cómo funciona el traspaso

1. El hub entra una sola vez (Supabase Auth para el equipo; `asesor_login` para asesores).
2. Al abrir un módulo externo, llama a `traspaso_crear(modulo)` (o
   `traspaso_crear_asesor(token, modulo)`) y recibe un código de un solo uso que vence en 3 minutos.
3. Navega a `https://modulo/...#traspaso=<código>`.
4. El módulo, al cargar, ve `#traspaso`, llama a la Edge Function `traspaso`
   (`POST /functions/v1/traspaso` con `{codigo}`) y recibe lo que necesita:
   - módulos con `acceso = 'supabase'` (pedidos, facturación, premios, admin de
     registros): `sesion`, una sesión de Supabase propia del módulo;
   - módulos con `acceso = 'admin_sesion'` o `'asesor'` (Nivel Cero, bienvenida,
     reparaciones, precios): `admin_token`, un token de `admin_sesion`;
   - asesores (solo precios): su `token` de `asesor_sesion`.
   La columna `plataforma_modulos.acceso` decide el camino.
5. Guarda la credencial en su propio almacenamiento, limpia el enlace y arranca.

Los módulos siguen aceptando su acceso directo de siempre; el traspaso es un
atajo, no una dependencia.

## Datos (Supabase `kiexpdaaoegbtesqmaff`)

Las reglas viven en la base, no en la página:

- `hoy()` / `hoy_items_v2(rol)` — pendientes por rol (admin, asistente, gestor),
  alimentados por registros, cargas pendientes, conciliación, clientes recién
  atendidos, bienvenida, premios, reparaciones, Nivel Cero y facturación
  (declaraciones, fraccionamientos, comisiones por facturar, reporte FPD).
- `asesor_inicio(token)` — inicio del asesor; solo sus propios datos.
- `perfiles` — quién es quién en el equipo de oficina y su rol.
- `plataforma_modulos` — el menú: qué ve cada rol, con qué `acceso` entra, bajo
  qué `grupo` se muestra (Vender, Pedidos, Equipo, Oficina) y, si hace falta,
  `visible_fn`: una función `(p_token uuid) returns boolean` que decide si se le
  muestra a esa asesora (`ts_visible`: solo en el Nivel Cero; `loc_visible`: solo
  socias del local). **El hub no lee la tabla: llama a `plataforma_menu()`**
  (equipo, con su sesión) o `plataforma_menu(p_token)` (asesora) y pinta lo que
  vuelve, en el orden de `orden`. Registrar una herramienta nueva es una fila;
  sin `grupo` cae en «Otros» y `plataforma_salud()` lo avisa en Hoy.
  `chat` es la única fila que el hub pinta distinto: como la caja Pregúntale.
- `traspasos`, `traspaso_crear`, `traspaso_crear_asesor`, `traspaso_consumir`, `traspaso_canjear`, `traspaso_canjear_auth` — el traspaso.
- `importar_pedidos_rw(filas)`, `rw_pedidos`, `rw_importaciones` — carga del reporte oficial.
- `conciliacion_candidatos()`, `conciliar_confirmar`, `conciliar_seguras`, `conciliar_descartar` — conciliación.

El motor de concursos de agosto quedó apagado (sus disparadores están
deshabilitados; migración `archivar_motor_agosto_sin_drop`). Premios (`pr_*`) lo reemplaza.

## Test del Nivel 0 (`/test/`)

Quien completa sus **5 clases** del Nivel Cero tiene **15 días** (desde su 5.ª
clase) para hacer un test. **Por ahora aprueba todo el que lo termina** y su nota
queda registrada (`ts_config.exigir_nota = false`; prendido, pide `nota_minima`,
p. ej. el promedio que muestra la oficina). Al aprobar, su **botella de acero**
entra a Premios (`pr_premios`, programa «Nivel Cero», nivel «Nivel 0») como
recibida y por entregar. Pasado el plazo, el test ya no se puede rendir.

- **Mecánica** (la del quiz anterior): una pregunta por pantalla, 5 opciones; si
  falla, se le explica dónde encontrar la respuesta (sin decírsela) y sale otra
  del mismo tema hasta acertar. Nota = preguntas ÷ respuestas × 100. Intentos
  ilimitados dentro del plazo; si cierra la página, sigue donde quedó. Un solo
  intento abierto a la vez (índice `ts_intentos_uno_abierto`); si una pregunta no
  se puede armar con la data del día, ese paso sale del intento (`ts_generar_seguro`).
- **Que la correcta no se note**: en los montos (`ts_opc_soles`) la correcta cae en
  cualquier lugar de menor a mayor; en los textos no es la más larga ni la más
  corta; las de «marca todas» muestran una mezcla distinta en cada reintento.
- **Contenido**: 33 pasos en 7 bloques (`ts_pasos`): productos y precios,
  inicial/saldo/cuotas, crédito y zonas, cuentas y pagos, Empiece Ya, comisiones
  y autocompra, frase de oro y objeciones. Precios, promociones (con su foto y
  regalo), cuotas, zonas y Empiece Ya se arman en vivo (`ts_generar`) con la lista
  vigente, `reglas_credito`/`factores_credito`, `zc_*` y el Empiece Ya de Premios
  (`pr_catalogo`) que le toca por su fecha de ingreso. Las de texto viven en
  `ts_banco`, con variantes. La de cuentas sale cuando se cargan en Ajustes.
- **Entrar**: un solo enlace para todos (`/test/`), que la oficina copia desde
  Resultados o manda por WhatsApp desde la ficha de cada uno. El asesor pone su
  **DNI** una sola vez (también vale su celular): `ts_entrar` le da una sesión
  solo para el test (`ts_sesiones`, guardada como `rw_test_token`; no sirve para
  la plataforma) y su celular lo recuerda. Si llega desde la plataforma, entra
  con esa sesión. Cada respuesta se guarda al momento; el botón «atrás» del
  celular, dentro del test, vuelve a su estado sin perder nada. La oficina llega
  desde la plataforma (traspaso) o con la clave de admin.
- **Sin premios repetidos**: si su Empiece Ya (que trae botella) ya se entregó, la
  botella del Nivel 0 se cierra sola («Se entregó junto con su Empiece Ya»); si la
  del Nivel 0 se entregó primero, su Empiece Ya pendiente queda con la nota
  «Entregar sin botella» (también el que se carga después, al instante). Si se
  deshace una entrega, el cruce se deshace. Solo cuenta el Empiece Ya de su
  ingreso. Lo que se marque entregado en Premios se ve en Nivel Cero y al revés
  (disparadores `trg_ts_premios` y `trg_ts_n0_estado`). Cron diario
  `ts_sync_diario` (06:07 de Lima) como respaldo.
- **Datos**: `ts_config` (nota, días, premio, desde cuándo aplica, cuentas,
  enlaces de consulta), `ts_pasos`, `ts_banco`, `ts_personas` (plazo corregido o
  fuera del test), `ts_intentos`, `ts_sesiones`. Funciones web: `ts_entrar`, `ts_estado`,
  `ts_iniciar`, `ts_responder` (asesor) y `ts_admin_*` (oficina). El estado del
  test de cada inscrito viaja en `n0_inscritos_json` (llave `test`), que leen
  Nivel Cero y Bienvenida. En «Hoy» aparece quien tiene el test por vencer.
- SQL en `sql/20261027_test_*.sql` (el `10_revision` trae los ajustes tras la
  revisión independiente y reemplaza las versiones anteriores de esas funciones).

## Pregúntale (`/chat/`)

Un chat que responde preguntas en lenguaje natural con lo que hay en la base:
precios y promociones, repuestos, zonas de crédito, períodos, puntos oficiales,
registro interno, pedidos, clientes, premios, Empiece Ya, Nivel Cero,
reparaciones, pendientes de Hoy, seguimientos, facturación, turnos del local.
Responde solo con datos de las herramientas y dice de dónde salió cada dato;
cuando no puede, lo marca (`sin_respuesta`) para que esa pregunta se vuelva
una herramienta o una ficha.

- **El catálogo vive en la base, no en el código.** `chat_herramientas`: una
  fila por herramienta (nombre, descripción para el modelo, parámetros en JSON
  Schema, el `SELECT` que la resuelve, roles). Agregar o cambiar una
  herramienta es editar una fila; apagarla, `activo = false`. En el SQL,
  `$1` son los argumentos (jsonb) y `$2` quién pregunta (jsonb con `rol`,
  `nombre`, `user_id`). Tipos integrados: `esquema` (tablas y columnas vivas),
  `sql_libre` (`sql_lectura`: solo SELECT, con validación) y `fichas`.
- **`chat_fichas`**: lo que no es tabla (reglas, programas, servicios,
  horarios), con búsqueda de texto en español; `vigente_hasta` apaga una ficha
  sola. Lo que cambia con el tiempo no va en fichas: lo dan las herramientas.
- **`chat_proyectos`**: un contexto por proyecto (prompt del sistema, modelo,
  pasos máximos). Hoy `renaware`; otro proyecto es otra fila con sus
  herramientas y fichas. El motor completo es una migración + una Edge
  Function: se instala igual en otra base.
- **Seguridad.** Misma identidad del hub (correo → `perfiles`). Cada
  herramienta corre en `chat_ejecutar`, `security definer`, que valida la
  sesión, el rol y pone la transacción en **solo lectura** con tiempo máximo:
  ni el modelo ni un SQL mal armado pueden escribir. `sql_lectura` además
  rechaza todo lo que no sea un SELECT y las tablas de credenciales y sesiones.
  Sin políticas RLS en las tablas `chat_*`: todo pasa por RPC.
- **Edge Function `chat`** (`POST /functions/v1/chat`, Bearer = sesión del
  hub): pide el catálogo (`chat_catalogo`), corre el ciclo pregunta →
  herramienta → respuesta con la API de Claude y guarda todo en
  `chat_conversaciones` / `chat_mensajes` (quién, qué consultó, tokens, tiempo).
  Secreto: `ANTHROPIC_API_KEY` en Supabase → Edge Functions → Secrets.
- SQL en `sql/20261031_chat_01..04_*.sql` (base, herramientas, fichas, módulo).

## Motor de equipo (`/cierre/`)

Pedido de Nelson (01/01/2027): que la página del cierre sea para su equipo lo que el motor comercial es para los prospectos.
La conversión se mide por actividad (vino a la oficina) y por resultados (vendió o afilió). SQL en `sql/20270101_equipo_01_motor.sql`,
prefijo `me_`; la página es `motor.js`, que usa las piezas de `index.html` y se carga antes que ella.

- **Nada se duplica.** Las clases, el test y la botella son de Nivel Cero (`n0_*`, `ts_*`); las fechas y horas, del horario de
  Entrenamientos (`hor_*`), que aquí solo se mira: se completan «qué haremos» y el enlace del Zoom; los textos de la bienvenida y
  la marca ✓ / ✗, de Bienvenida (`wa_*`); el puntaje y los reportes, del cierre (`ci_*`).
- **Quién va** (`me_personas`): dentro, fuera o en pausa; sin fila, está por decidir. Solo a quien va le salen mensajes. Entra quien
  hace el negocio; sale quien lo pide. Una mala experiencia lo deja en pausa con fecha para volver a preguntar, y mientras tanto
  tampoco se lo nombra en el mensaje de otros. Si vuelve, ya no recibe la bienvenida. `me_estado` mueve también la marca de Bienvenida.
- **El plan** (`plan()`, se calcula en la página cada vez): un mensaje por persona al día y ninguno en domingo. Por semana, una
  invitación a la oficina, el día antes, al horario en que más viene (últimos 120 días) o al que eligió Nelson, y rotando para quien
  no tiene historial; una al Zoom del jueves; y su reporte, el de cierre o el parcial. Fuera de la provincia de Arequipa, solo el Zoom.
  En los primeros 30 días: los 5 mensajes de bienvenida, uno al día y sin nada más encima, y después sus clases, el test, la botella
  y su Empiece Ya. Campo, módulos y lanzamientos entran solos si están en el horario. Si se apaga una actividad, avisa a los invitados.
- **Enviar.** Cada texto es un borrador en la voz de Nelson, en tú o en usted. «Ya se lo envié» lo anota (`me_enviar`) en los avisos
  del cierre y, si corresponde, en Nivel Cero y Bienvenida; si lo cambió, queda guardado cómo estaba (`me_borrador`) para aprender.
  Nada sale solo. Un mensaje por persona y clave («oficina:2027-01-04» es la invitación de esa semana).
- **El enlace del Zoom** es de cada fecha (`hor_eventos.enlace`): puede cambiar de una semana a otra, así que el de la vez pasada solo se
  propone («Usar el mismo»). Con un dato por completar, «[falta el enlace]» o «[código]», no se abre WhatsApp.
- **Compartir un archivo** (`compartir` en `motor.js`): en Android va con su texto; en iPhone va solo y el texto queda copiado, porque
  juntos WhatsApp deja fuera uno de los dos.
- **Bandeja.** Lo que se calcula (afiliados nuevos, asistencias sin tomar, enlace del Zoom, qué haremos en la semana, de dónde es y
  cómo se le habla, códigos perdidos, pausas por revisar, la bienvenida con datos vencidos) y lo que se anota (`me_bandeja`). Las
  respuestas a lo que más preguntan (`me_respuestas`) viven en la base, no en este repositorio.
- **Asistencia.** La de un nuevo en la oficina se guarda en `n0_asistencias`; la de los demás y la del Zoom, en `me_asistencias`.
- Las reglas (desde cuándo, qué Zoom, cuántos días) están en `ci_reglas`, fila `motor`.

### Lo que va al grupo, dentro de la Bandeja

Pedido de Nelson (01/01/2027): que en la Bandeja salga cada mensaje al grupo cuando toca enviarlo. SQL en `sql/20270102_equipo_04_grupo.sql`; la
página es `grupo.js` (se carga después de `motor.js`; si falla, el motor sigue igual sin esta parte).

- **Cuándo toca lo decide la base** (`me__grupo`), y lo usan la página (`me_grupo_datos`) y «Hoy» de la plataforma (`me__pendientes`). Cada actividad del
  horario se avisa la tarde anterior; si es un Zoom de la tarde o de la noche, esa misma mañana; si es lunes, desde el domingo. Sigue a la vista hasta que
  empieza, y el texto pasa solo de «mañana» a «hoy». Campo y módulos entran igual, si están en el horario. El último día del puntaje adicional sale de
  `ci_reglas`, fila `puntos_extra`: el miércoles de la primera semana de cada período. El ranking y los ganadores, desde que existe el reporte de cierre y
  por cinco días.
- **Los textos** van en la voz de Nelson para el grupo, con dos o tres versiones por actividad que se turnan cada semana. Saludan una vez por la mañana, una
  por la tarde y una por la noche. Si adelanta uno, está escrito para el momento en que sale.
- **Las imágenes** se dibujan en el teléfono (`laminas.js`), con el estilo de las piezas que aprobó para sus estados. Si en Entrenamientos hay un volante de esa
  actividad (documento `flyer-AAAA-MM-DD-HHMM`), va ese. En el ranking, quienes empatan llevan el mismo puesto; él no sale ni en el ranking ni entre los ganadores.
  Los nombres del back office vienen sin tildes: `CON_TILDE`, en `index.html`, pone las de los apellidos más comunes.
- «Ya lo envié» y «No va esta vez» quedan en `me_grupo`, con el texto que se mandó y cómo estaba antes de que lo cambiara. Nada sale solo.

- **Campo (miércoles) y módulos (viernes)** no son fijos. La Bandeja los pregunta desde el domingo, cada uno hasta la víspera: con la hora y el lugar,
  `me_evento_agregar` los pone en `hor_eventos` y entran solos a las invitaciones, a la asistencia y al aviso del grupo. «Esta semana no» deja de
  preguntar. SQL en `sql/20270102_equipo_05_campo_y_modulos.sql`. Solo «oficina» o «Cayma 628» en el lugar se dice «en la oficina»; sin lugar, no se dice.

### Facturas y declaraciones, dentro del motor

Pedido de Nelson (01/01/2027). La página es `facturas.js` (se carga después de `motor.js` y usa sus piezas por `Motor.util`) y el SQL,
`sql/20270101_equipo_02_facturacion.sql`. Si `me_facturas()` falla, el motor sigue igual sin esta parte.

- **Nada se duplica.** Lo pendiente, lo emitido y lo declarado son de Facturación (`fact_*`). `me_facturacion` solo guarda cómo se trata
  a cada persona: quién hace su factura, a quién se le avisa, si se le ofrece ayuda, desde cuándo tiene RUC, si lo dio de baja, si se le
  escribe aunque no esté en el motor. De qué factura habló cada mensaje queda en `me_envios.datos`.
- **Comisiones pendientes.** Quien nunca ha facturado recibe el monto y el video del RUC, sin la descripción. Cuando avisa que ya lo tiene, el
  segundo mensaje con todo para facturar. Quien ya facturó, la descripción de cada semana. Si no factura, un recordatorio por semana
  (`factura:<lunes>`), repartido en tres días y dicho de dos maneras. Lo de una persona puede ir en el mensaje de otra (`avisar_a`).
- **Salen con el PDF de la semana.** Rena Ware lo manda los viernes en la tarde o, si es feriado, el siguiente día útil. Desde ese viernes
  todos los mensajes de comisiones pendientes esperan al nuevo, para no hablar de lo que ya se facturó: salen al día siguiente del que le
  toca llegar (`cuadro.sale`, `cuadro.llega` en `me_facturas`, con los feriados de `oficina`) o el día en que se carga, si llega después, y
  a más tardar el jueves. Mientras tanto Enviar dice a cuántas personas les falta y desde cuándo salen. Si pasa el día y no está, la Bandeja
  lo avisa y «Que salgan igual» se salta la espera. Ni el segundo mensaje, ni «ya la facturamos», ni las declaraciones esperan.
- **El PDF se carga solo** (`sql/20270102_equipo_03_pdf_semanal.sql`). Una tarea programada de Claude lo busca en el correo los viernes, sábados y lunes en
  la noche (`fact__fpd_toca()` dice si falta), lo lee con `herramientas/leer_fpd.py` y corre la consulta que deja ese programa. `fact__cargar_fpd` comprueba
  la huella del texto, compara con el PDF anterior, da por facturadas las que ya no salen, agrega las nuevas y devuelve qué cambió. Se detiene sin guardar nada si
  cambió un monto, si desaparecen más de 20 de una vez o más de 8 de hace tres meses: al empezar el año Rena Ware puede retirar las del anterior.
- **Las que emitimos nosotros** salen primero en la Bandeja y, con lo que hay que copiar, en Bandeja › Facturas. «Ya la emití» pone la misma
  marca que Facturación (`me_factura_emitida`) y recién ahí sale su mensaje, con los días en que le pagan según el día de emisión
  (`deposito` en la regla). Después de ese plazo ya no sale.
- **Emitidas y sin pagar.** Si una factura emitida hace más de una semana sigue en el último PDF de Rena Ware, la Bandeja lo avisa con el
  correo listo para preguntar: puede que no les haya llegado el PDF. «Ya las pagaron» (`me_factura_pagada`) llena `cobrada_en`.
- **Declaraciones.** La del mes, una semana antes de su fecha y la víspera, a quien tiene RUC, también si no facturó. La anual, a todo el que
  facturó ese año, aunque no esté en el motor o haya dado de baja su RUC. La fecha sale del último dígito del RUC o, si no está
  cargado, del que le toca por su DNI (`me__ruc`). «Ya declaró» sin fecha se guarda como avisado y sin constancia: no se inventa el día.
- **A quién.** A los del motor; de los demás, a quien Nelson elige en la lista. `escribir = false` corta las comisiones y la del mes, no la anual.
- **Las reglas** (días de espera, montos mínimos, depósitos, avisos, cronogramas de la anual, videos) están en `ci_reglas`, fila `facturacion`.
  Los vencimientos mensuales de 2027 están calculados: cuando SUNAT publique los suyos se comparan y se sube `oficial_hasta`. En enero de
  cada año: los 72 vencimientos del año, y `anual.anio` con sus dos cronogramas.

## Cierre del período (`/cierre/#actuar`)

Pedido de Nelson (31/12/2026): ver en una pantalla todo lo que decide el cierre, alimentado por el estado de los
pedidos, y tener claro dónde actuar. Solo entra el administrador, con la misma sesión del hub.

- **De dónde sale cada número.** Los puntos salen de los pedidos: primero el reporte oficial (`crm_pedidos`), después
  la última lectura del back office (`ci_ordenes`) y, si todavía no está en ninguno, la venta registrada en la
  plataforma (`registros`), con los puntos estimados por lista (salen con `*`). Encima va la marca a mano
  (`ci_marcas`), que vale hasta que llega una lectura más nueva. Los afiliados salen de la lista oficial
  (`ci_ingresos`) y, en el período abierto, también de las fichas guardadas.
- **El estado manda.** Entregado y en camino suman; registrado, en evaluación, aprobado, observado y rehusado («ACH
  rehusó») quedan «por confirmar»; rechazado y cancelado se quitan. La misma regla vale para los puntos que ve cada
  asesor y para la vista `rw_pedidos`. Por eso cada meta se calcula tres veces: con lo entregado, con lo que
  ya cuenta y con todo lo pendiente («asciende si se confirma el pedido de…»).
- **A qué período va un pedido.** Al de su fecha de orden. Rena Ware le cambia la fecha al pedido observado cuando lo
  resuelve: cuenta en el período en que se resolvió. El período cierra el miércoles, pero lo pendiente todavía puede
  contar hasta el corte real, el viernes a las 11:00 a. m. (`cierre_real`): hasta esa hora la página abre en el que
  acaba de cerrar (`ci__vivo`).
- **Su meta.** Arriba de Actuar va la meta del período (`ci_reglas`, fila `meta`): producción total, grupos calificados,
  Empiece Ya ganados en su grupo y venta personal, en el período o promediando con el anterior. También los afiliados
  nuevos: suyos, de su grupo y en total. «Su grupo» (`ci__mios`) llega hasta quien ya tenía título al empezar.
- **Leer el back office cada mañana.** Lo hace una tarea programada de Claude desde su navegador en la nube, que no corre
  scripts: abre las páginas una por una, solo las mira, y guarda todo con una consulta. `select ci__preparar()` dice qué
  mirar (períodos, pedidos que siguen en camino, pedidos que ya terminaron, afiliados que ya están y quiénes no tienen su código) y `select
  ci__guardar('<json>')` revisa que no falte nada, lo deja en `crm_bo_staging` y llama a `ci__cargar('<lote>')`, que lo
  pasa a `crm_pedidos` (que alimenta post venta), a `ci_ordenes` y a `ci_lecturas`, y devuelve qué cambió, si el tablero
  cuadra y cómo va la meta (`ci__resumen()`). De un pedido que ya estaba solo cambia estado, fechas, guía, puntos y
  período. Un pedido despachado que el volumen todavía no cuenta (`suma = false`) queda por confirmar. Si el precio es de
  asesor, los puntos van a quien compró; si quien compró no está en la red, al vendedor del back office.
  Con `codigos` guarda también el de cada afiliado nuevo en su ficha (`ci__poner_codigos`, sobre `eq_personas.codigo_asesor`), que es de donde
  lo toman la bienvenida y lo demás. Solo completa a quien no lo tiene; si ya había otro o es de otra persona, no lo cambia y lo devuelve en `por_ver`.
  `public/cierre/lector.js` hace lo mismo en un navegador que sí corre scripts, con la sesión ya abierta. Para pasar una
  lectura hecha a mano está `ci__leer(json)`.
- **Puntaje adicional y horario de oficina.** `puntos_extra` acepta `{"semana":1,"pct":15}` (la primera semana de cada
  período) y avisos con fechas. `oficina` tiene el horario y los feriados en que Rena Ware aprueba afiliaciones, ventas por
  correo y abonos: con eso la página dice si hay que esperar o si ya conviene preguntar. Los feriados se cargan cada año.
- **Códigos.** Quién se desactiva en este período y en los que vienen (`ci__codigos`): menos de 250 puntos en ventas
  personales en 13 períodos, sin contar el de ingreso. En el período en curso manda la lista oficial (`ci_desactivar`).
  A quien siguió activo aunque por sus pedidos ya habría vencido, lo marca para revisar. `ci__control` compara con el back
  office cuántos códigos activos hay y cuántas personas tienen sus 250 puntos.
- **La línea sube.** Cuando alguien pierde su código, su gente pasa a quien está arriba (`ci__gente`), igual que en el back
  office. Quién lo perdió sale de la lista oficial de cada cierre (`ci__bajas`) y, si fue antes de P26/2026, de
  `ci_personas.perdio_codigo`. Un afiliado cuenta siempre para quien lo afilió (`ci__ingresos`).
- **La ficha contesta.** Buscar encuentra a cualquiera de la red, también a quien ya no tiene código, y su ficha trae las
  respuestas a lo que más preguntan (puntos, Empiece Ya, ascenso, premio, código, pedido), en su trato y para copiar.
- **Actuar** ordena todo en tres bloques: lo que se puede perder, lo que se cierra este período y lo que sigue abierto.
  Dentro de cada uno, de lo que necesita menos a lo que necesita más. **Empiece Ya**, **Premios**, **Ascensos** y
  **Pedidos** y **Códigos** son las listas completas. En un período cerrado muestra el resultado, quién ganó y qué quedó por entregar.
- **Los concursos son filas** (`ci_concursos`): requisitos en JSON (`ppv`, `gpv`, `afiliados`, `ganadores_ey`,
  `ganadoras`, `asciende_a`, `califica`), desde, hasta y `computo`: `por_periodo` (se gana en cada uno), `acumulado`
  (suma 2, 3 o los que dure), `cada_periodo` (hay que repetirlo) y `viaje`. Un concurso nuevo es una fila, sin tocar
  la página. Las demás reglas (rutas del ascenso, cargo, grupos, bases del Empiece Ya por fecha de ingreso, plazo de
  entrega, puntaje adicional, puntos por venta) están en `ci_reglas`.
- **Mensajes.** Cada persona trae su borrador con las reglas de Nelson del 28/12/2026 (qué se le dice a quién, en qué
  orden y con qué trato). Se edita, se copia o se abre en WhatsApp, y «Ya se lo envié» lo anota en `ci_avisos`. La
  página no envía nada.
- **Ranking.** Ventas personales (PPV), puntos de grupo (GPV) y afiliados, de este período o con el anterior, y el texto
  listo para el grupo. En los empates va primero quien está más arriba en la línea.
- **Premios declarados.** Lo que se ganó dice en qué va según Premios (`ci__premios` lee `pr_premios`): falta declarar,
  declarado, confirmado, en oficina o entregado. Cuando el período ya cerró se puede declarar desde aquí
  (`ci_declarar`): muestra el premio exacto del catálogo, pide confirmar y lo guarda igual que la página de Premios.
  Deshacerlo se hace en Premios.
- **Reportes** (`ci_reportes`). El de **cierre** sale el viernes después del corte y el **parcial**, el jueves en que
  termina la primera semana. Cada uno guarda el tablero como estaba ese día (`ci__reporte_crear`) y la página arma las
  secciones, lo que va al grupo y el mensaje de cada persona: con qué abre (lo que logró o lo que ya lleva), su meta, lo de
  su gente y con qué cierra. Se edita, se copia o se abre en WhatsApp; «Ya se lo envié» lo anota y «No va» lo aparta.
  `ci__toca()` dice qué reporte toca hoy y `ci__reporte_corto(id)` lo cuenta en pocas líneas. «Actualizar» lo hace otra vez
  con lo último. El cierre oficial se carga con `ci__cerrar(json)`: no guarda nada si los puntos
  de cada quien no suman el total, si se leyó antes del corte o si alguien con título dejó de salir y no se volvió a mirar.
- **Para Claude y para el chat:** `ci__tablero(período)` da todo en un JSON y `ci__brecha(período, persona, tema)` una
  fila por persona y meta. El chat la usa con la herramienta `cierre_periodo`, y `ficha_persona` (`ci__ficha(nombre)`)
  para contestar por una persona.
- **Qué hay que cargar en cada período:** el cierre oficial (`ci_oficial`, `ci_volumen_oficial`, `ci_ingresos`,
  `ci_titulos`, `ci_desactivar`) y los concursos del boletín. Si falta algo, la página lo dice arriba, y Vigencia
  avisa en Hoy.
- **Seguridad.** Las tablas `ci_*` tienen RLS sin políticas; las funciones `ci__*` no se pueden llamar desde el
  navegador, y las de la página (`ci_tablero`, `ci_marcar_pedido`, `ci_avisar`, `ci_aviso_anular`, `ci_declarar`,
  `ci_reportes`, `ci_reporte_crear`) piden sesión de administrador.
- SQL en `sql/20261231_cierre_01..04_*.sql` (tablas, reglas y concursos, funciones, lugar en la plataforma) y
  `sql/20270101_cierre_05_pedidos_de_cada_dia.sql` y `sql/20270101_cierre_06_reportes.sql`.

## Plataforma de asesores (`/asesores/`)

La página de la asesora: entra con su DNI y tiene **todo en un solo sitio**. Está pensada para
quien no es de tecnología: letra grande, botones grandes, una cosa por pantalla, un botón
«Volver» arriba y el «atrás» del teléfono que siempre regresa un paso.

- **Inicio**: saluda por su nombre, dice el día y cuándo cierra el período, y muestra solo lo
  que le toca a ella: *premios por recoger*, *su Nivel Cero* (clases, plazo y próxima clase;
  con las 5 clases, el botón de su test) y *lo que sigue en el horario*. Debajo, los botones
  en tres grupos: **Para vender** (Precios y promociones, Zonas de crédito, Listas y fotos, Números de cuenta),
  **Para aprender** (Entrenamientos, Horario) y **Lo tuyo** (Mi Nivel Cero, Mis premios, Mis
  puntos, y lo que `plataforma_menu` le sume, como el Local).
- **Buscador** (arriba del inicio): una sola caja busca secciones, listas, guías y distritos.
  Escribir «cayma» responde ahí mismo si hay crédito.
- **Precios y promociones**: sale al portal `renaware-peru` con su sesión (traspaso); con
  «atrás» vuelve.
- **Números de cuenta** (`#cuentas`, desde el 19/11/2026): las cuentas de Rena Ware para que el cliente deposite (BCP,
  Interbank y BBVA, a nombre de Rena Ware del Perú S.A.): la imagen oficial para «Enviar» por WhatsApp y cada cuenta y CCI con
  su botón «Copiar» (copia solo los dígitos, así lo acepta cualquier app de banco). Es la categoría `cuentas` de Listas; el
  botón y la entrada del buscador («bcp», «cci», «cuenta», «depositar»…) solo salen si tiene algo cargado.
- **Zonas de crédito**: la lista oficial (`zc_lista`, la misma del buscador de zonas). Abre con
  los distritos de Arequipa; al escribir busca distritos y zonas restringidas de todo el país.
  Cada distrito dice con palabras «Sí hay crédito», «Sí, con excepciones» o «No hay crédito»,
  cómo se entrega y sus zonas sin crédito por motivo. La lista se guarda 12 horas en el
  teléfono (`rw_zonas_v1`) y sirve sin señal.
- **¿Ya ganó Empiece Ya?** — **apagado para las asesoras desde el 13/11/2026** (Nelson: «por
  ahora no, le voy a complicar a una persona con esa información»; la oficina lo tiene en el
  hub, en «Ganadores Empiece Ya» → Buscar persona). Está hecho: un nombre (o un código) y dice
  si esa persona ya ganó, cuándo, en qué división y con qué premios, y hasta qué cierre llega
  la lista (`eya_buscar`). Es un interruptor en la base, sin tocar la página:
  `update plataforma_modulos set activo = true where id = 'eya-buscar';`. Con eso
  `plataforma_menu` se lo manda a la asesora y aparecen el botón (el grupo vuelve a llamarse
  «Para vender y afiliar»), la pantalla `#empiece` y la entrada del buscador; apagado, la
  dirección `#empiece` vuelve al inicio y `eya_buscar` no le responde a una sesión de asesor.
- **Mis premios** (`pr_premios` por su código): para recoger en la oficina, ganados que todavía
  no llegan (sin prometer de más: dice si es oficial, preliminar o anotado por la oficina) y
  entregados. **Mi Nivel Cero**: clases a las que fue, las próximas que cuentan y su test.
  **Mis puntos**: sus tres últimos períodos según Rena Ware.
- **Entrenamientos, Listas y Horario**: lo de abajo, sin pestañas (cada uno es una pantalla).

Lo personal llega en una sola llamada, `asesor_panel(p_token)`; si falla, el inicio lo dice y lo
demás sigue funcionando. El hub (`/`) ya no le arma un inicio a la asesora: la manda aquí, con la
misma sesión (`rw_asesor_token`, mismo dominio). La dirección vieja `/entrenamientos/` redirige
conservando la pantalla y el traspaso. SQL en `sql/20261111_asesores.sql` y
`sql/20261113_asesores_02_empiece_ya_apagado.sql`. Pruebas:
`python3 pruebas/prueba_asesores.py [carpeta_capturas]` (Chromium real, 333 comprobaciones; el
simulador responde por defecto como está la base, sin Empiece Ya, y un escenario aparte lo prende).

### Entrenamientos, Listas y Horario (dentro de `/asesores/`; la oficina los edita ahí mismo)

Para la oficina es la misma página con tres pestañas y el **modo edición** (entra por el hub
con traspaso, o con `#oficina` y la clave).

- **Entrenamientos**: **tres niveles**, como los dictó Nelson el **31/12/2026** (sobre los nueve módulos del día
  anterior, que siguen sus **cuatro actividades clave**: sacar citas, presentar, cerrar y enseñar a otros). Adentro de
  cada nivel van módulos y lecciones, y en cada lección, sus materiales:
  1. **Entrenamiento básico**: Bienvenida, **Conoce los productos**, Listas de precios y promociones, Programa Empiece
     Ya, Autocompra y comisiones. «Conoce los productos» es un módulo que va entre las lecciones, justo después de la
     bienvenida: una sola lección por producto (Cocina de inducción, Extractor, Filtro de agua, Ollas, Purificador de
     aire y Productos complementarios). Ahí irá también el guion de venta de cada uno.
  2. **Entrenamiento intermedio** (la venta):
     - **Consigue citas**: Primero, la cita; Círculo de influencia; La frase de oro; El módulo; **Redes sociales**
       (antes «El Facebook», más abajo).
     - **Haz la presentación**: en casa y la grupal (taller de cocina).
     - **Cierra la venta**: cómo dar el precio (el pre-cierre), manejo de objeciones y la escalera de los seis «no».
     - **Después del sí**: contratos, observaciones y cómo resolverlas, despacho y entrega, y cómo paga su cuota el
       cliente.
  3. **Entrenamiento avanzado**:
     - **Domina los productos**: uno por producto (Ollas, Filtros de agua, Cocina de inducción, Extractor, Olla a
       presión y Purificador de aire; 22 lecciones). Cada uno termina en su lección de **repuestos** o reparaciones
       (más abajo).
     - **Cobra tus comisiones**: abrir cuentas, facturar, cuida tu comisión y declarar.
     - **Crece tu negocio**: tu ascenso (antes «Plan de compensación»), estrategias de afiliación, forma tu equipo y
       fortalece tu liderazgo.

  Un cuarto, **«Guardado para después»**, está oculto: Royal Prestige vs. Rena Ware y La regla de oro. El 30/12 salieron
  la presentación en la oficina, el service, los guiones de venta y el módulo «Enseña a otros» (marcados como borrados;
  no se perdió ninguna fila), y el 31/12, la estructura de reuniones de la oficina.
  Un módulo puede ir **dentro de otro** (`ent_modulos.padre_id`), hasta **tres niveles**: Entrenamiento avanzado ›
  Domina los productos › Ollas. Dentro de un módulo, sus lecciones y sus submódulos comparten **un solo orden**
  (`contenidoDe` en la página; en la base, `ent_orden_siguiente` y `ent_ordenar` con «contenido»). La lista de entrada
  muestra solo los principales; el avance de un módulo cuenta las lecciones de todo lo que lleva dentro, «Volver» sube un
  nivel cada vez y, si uno está oculto, a la asesora no le llega nada de lo que lleva dentro (`ent_arbol`). La asesora no
  ve la palabra «submódulo». En el buscador del inicio salen los módulos y las lecciones. En modo edición: «+ Nuevo
  submódulo» dentro del módulo, o el campo «Va dentro de» al editar cualquiera, que ofrece solo los lugares donde cabe
  (`ent_modulo_cabe` valida lo mismo); «Ordenar» mueve juntos lecciones y submódulos, y borrar un módulo se lleva todo lo
  que tiene dentro. Las portadas de las lecciones en tarjetas dicen el nombre de su módulo, sin número: así no hay que
  tocarlas cuando cambia el orden. La **sección** (`ent_modulos.seccion`), que duró unas horas del 2/12, quedó sin uso: su
  borrado espera en `sql/20261202_PENDIENTE_borrar_seccion.sql`.
  Cada lección muestra solo lo que tiene: **guía** (PDF), **video** (archivo o
  YouTube), **libro** (PDF o enlace), **enlace**. El asesor marca cada lección
  como completada; abrir un material la deja como vista.
  Una **lección en tarjetas** es una página propia en `public/lecciones/<clave>/` (tarjetas que se
  pasan de lado, con práctica) guardada como material «enlace» de su lección, con la dirección
  completa (`https://renaware-plataforma.nelson1614.workers.dev/lecciones/<clave>/`). La página de
  asesores la reconoce por esa ruta (`leccionEnTarjetas`): la pone arriba como el botón
  **«Empezar la lección»**, en la lista de lecciones dice «Con práctica» en vez de «Enlace», y la
  abre en la misma pestaña, así comparte la sesión y «atrás» vuelve a la lección (al volver de la
  página guardada del teléfono, `pageshow`, pide los datos de nuevo). La lección lleva en su código
  el id de su lección (`LECCION`): con la sesión de asesora la marca vista al abrirla y completada
  con «Terminé la lección» (`ent_progreso_marcar`), y si la plataforma ya la tiene completada lo
  muestra; con cualquier sesión busca en `ent_datos` el primer **video** visible de su lección y lo
  pone en el reto (archivo o YouTube ahí mismo; otro enlace, con «Ver el video»): para cambiar el
  video, la oficina sube o quita el video de esa lección en el modo edición. Con los mismos datos, al
  final dice cuál es la siguiente lección de su módulo (en el orden de la plataforma, sin las ocultas). La flecha de arriba y
  «Volver a Entrenamientos» regresan con «atrás» si llegó de la plataforma, y si no la abren en esa
  lección. Sin sesión o sin internet funciona igual, sin avisar ni video; lo que la asesora escribe
  (sus 10 nombres, las llamadas marcadas) queda solo en su teléfono. La primera es «Círculo de
  influencia» (Consigue citas), con el contenido que dictó Nelson (5/12/2026): la estrella de cinco
  puntas, la lista de 10, el cierre, cinco respuestas, dos prácticas, «Mantén el contacto», el reto
  de las 10 llamadas y la ayuda memoria. La segunda, «La frase de oro» (6/12/2026, debajo del
  círculo, **oculta hasta que Nelson la revise**), es para el día a día: la frase («Estoy trabajando
  en Rena Ware. ¿Has escuchado de Rena Ware?»), dónde decirla, cómo llegar a ella conversando
  («Primero conversa», 18/12/2026: desde lo que estás haciendo, preguntando primero o con los folletos a
  la vista, los mismos tres caminos del video de la lección), por qué funciona (60 años y más de 3
  millones de clientes), las 4 respuestas, el mismo cierre, dos prácticas, el mensaje para retomar por
  WhatsApp (se copia con un toque) y el reto «Dila 10 veces hoy» con una cuenta del día que empieza de
  cero cada día (hora de Lima) y guarda el mejor día, solo en el teléfono. La tercera, «El módulo»
  (7/12/2026; la lección ya existía y su página va como material **oculto hasta que Nelson la revise**),
  sale del libro de Nelson «El Módulo» más lo que agregó ese día (ferias y tiendas con puerta a la
  calle) y sus correcciones del mismo día (27 tarjetas): dónde ponerlo (los dos tipos de mercado, ferias,
  tienda), cuánto cuesta, qué llevar (un dibujo: a la vista y guardado), el sorteo del mes (foto del
  premio, cantidad y fecha en `#sorteo-vigente`, con `data-fecha`: pasada esa fecha, hora de Lima, se
  oculta solo y pide preguntar en la oficina por el próximo; para cambiarlo, reemplazar `bowls.jpg`,
  el texto y la fecha), el sorteo en tres partes (inscribir, la transición, la cita), las reglas y la
  postura, la marca de cada tarjeta (** * ? X) al inscribir, el precio (cuatro pasos, con la respuesta a
  «¿cuántos son en casa?» para tocar, y «Solo dígame el precio»), los perfiles,
  dos prácticas, al terminar el turno (ordenar, llamar hoy, confirmar mañana), confirmar sin confirmar,
  «no contesta por ahora» (4 llamadas en la mañana, 4 en la tarde, 4 días después), el reto «Agenda tu
  módulo» y «Descarga el libro»: el botón baja el primer material visible de tipo «Libro» de la lección
  (el PDF no va en el repositorio, que es público; la oficina lo sube con + Agregar material → Libro;
  si está oculto, solo la oficina lo puede bajar desde la lección, con el aviso de que está oculto).
  La cuarta, «Taller de cocina» (9/12/2026, en «Haz la presentación»; desde el 16/12 la lección se llama
  «La presentación grupal (taller de cocina)» y va después de «La presentación en casa», la última de su módulo,
  **oculta hasta que Nelson la revise**; 28 tarjetas), es la presentación en grupo, con las notas de
  la pizarra de Nelson: para qué (clientes, afiliados y, sobre todo, practicar), la meta (2 al mes),
  dónde, cuándo (tú pones la fecha; un día fijo), a quién y cómo invitar (20 a 25, de 1 a 3 días
  antes), qué necesitas, la receta (volteado de piña), el taller en nueve pasos, los videos de la web
  del equipo, las promociones, la degustación, el cierre, dos prácticas, el reto «Pon la fecha de tu
  taller» y la ayuda memoria. Su receta sale de la plataforma: el primer **video** visible de la
  lección se ve en la tarjeta de la receta y su primera **guía** (PDF o foto) abre «Ver la receta»;
  la oficina también ve los ocultos, con el aviso. Esta lección no lleva video en el reto.
  La quinta, «Primero, la cita» (16/12/2026, la primera de «Consigue citas», antes de «Círculo de
  influencia», **oculta hasta que Nelson la revise**; 25 tarjetas), es la explicación inicial que dictó
  Nelson: las cuatro formas de conseguir clientes (mercado caliente y frío), una venta en tres pasos
  (la cita, la presentación y el cierre), las cuatro actividades clave (la venta y enseñar a otros:
  capacitación y práctica), por qué no se vende sin presentación (no es de catálogo; sin
  presentación le parece caro), la presentación dura de 30 a 60 minutos (en su casa o en la oficina),
  presentar y no vender, las cuentas (de S/ 700 a 1,000 por venta), la meta (una presentación al día;
  como mínimo, 4 a la semana), lo que deja cada presentación, citas → presentaciones → ventas, dónde
  sacar la cita (reunión familiar, combi, módulo y redes), una práctica «¿Precio o cita?» (seis casos,
  tres por vuelta), las cuatro lecciones que vienen, el reto «Tu semana de presentaciones» (una cuenta
  que empieza de cero cada lunes, hora de Lima, con la mejor semana) y la ayuda memoria. No lleva
  materiales: solo su página.
  Para hacer otra: copiar la carpeta más parecida, cambiar `LECCION`, `CLAVE` y el
  contenido, y agregar su prueba. La oficina ve cuántos
  la vieron y completaron, y abajo el progreso del equipo por asesor.
  Un **enlace a la misma plataforma** se abre ahí mismo (`enlaceDeCasa`): `…/asesores/#listas` (o `#horario`,
  `#cuentas`, `#zonas`) lleva a esa pantalla y el portal de precios entra con la sesión de la asesora, como desde
  su inicio. Así funciona «Listas de precios y promociones».
- **Redes sociales** (la quinta lección de «Consigue citas», Nelson, 30 y 31/12/2026): las fotos y los videos de
  cada día para sus estados de WhatsApp y su Facebook, tres por día (8:00, 13:00 y 19:30), con el mensaje breve de
  Nelson arriba. **Un día a la vez**, como una página que gira de lado con las flechas o con el dedo («todo hacia
  abajo confunde»): las tres salen lado a lado, y a la derecha están **los próximos 3 días**, que se descargan («no
  más»); a la izquierda, **los anteriores, solo para verlos** (sin botones, sin la opción de descargar del video).
  **De hoy salen solo las que faltan** (`paginasDeEstados`): cada una se queda media hora después de su hora y la
  última del día, hasta las 8 de la noche; a las 11 ya no está la de las 8 y a las 8 de la noche lo primero es
  mañana. La hora es la de Lima según la base (`ahora`), no la del teléfono, y con la página abierta se van solas.
  «Publicar» abre el menú del teléfono con el archivo y deja copiado su texto (Facebook no lo recibe); si el archivo
  tardó en bajar, el teléfono pide otro toque y el botón lo dice. Para bajar una sola se toca la foto. En iPhone,
  «Descargar» pasa por ese mismo menú, para que quede en Fotos; en una computadora (y en Opera de Android, que a
  WhatsApp le manda solo el texto) no hay «Publicar».
  La lección lo muestra porque tiene como material un enlace a `…/asesores/#estados` (`calendarioDeEstados`); esa
  misma dirección, mandada por WhatsApp, abre la lección. La oficina, con el modo edición, sigue girando hasta el
  último día cargado.
  **Datos**: `ent_estados_piezas` (cada foto o video, con su texto y sus rutas) y `ent_estados_dias` (qué va cada
  día y a qué hora), por `ent_estados(p_token)`: a la asesora le manda los últimos 30 días, hoy y los próximos 3;
  lo de más adelante no sale de la base. Vigencia avisa una semana antes de que se acabe (`estados-equipo`).
  **Para cargar otro mes**: con el paquete del equipo (se arma en `leads-flujo`, `motor-comercial/tools/estados/equipo`),
  una fila nueva en `ent_subidas` (vale 30 minutos) y `python3 herramientas/estados/cargar.py plan.json
  <carpeta del banco> <id de la fila> --cambiadas <piezas del equipo> --desde AAAA-MM-DD --ya <ids ya cargados>
  --subir --sql carga.sql`; después se corre `carga.sql`.
- **Los repuestos de cada producto** (Nelson, 31/12/2026): la última lección de cada submódulo de «Domina los
  productos» muestra sus piezas con foto, código y precio al cliente: asas y perillas en Ollas (y aparte, soldadura,
  pulido y limpieza), cartuchos y piezas en Filtros de agua, revisión y cambios en Cocina de inducción, y las piezas
  de cada modelo en Extractor, Olla a presión y Purificador de aire. **No se escriben aquí**: salen del catálogo de
  Precios y promociones por `ent_catalogo(p_token, p_lista, p_secciones)`, así que si allá cambia una pieza, su foto o
  su precio, cambia aquí. Va plegado por modelo, con la foto del equipo para reconocerlo (uno abierto a la vez); si es
  un solo equipo, por tipo de pieza. La lección lo muestra porque su material es un enlace a
  `…/asesores/#repuestos=<familia o grupo>` o `…/asesores/#servicios=<secciones,separadas,por comas>` (`catalogoDe`),
  con los nombres de `cot_grupos`; esa dirección también abre la lección directamente. Si además trae un video, va
  antes de la lista de piezas (1/1/2027).
- **Listas**: la base de documentos por categoría (listas de precios, repuestos
  y servicios, concursos y programas). Cada documento tiene una `clave` estable
  (p. ej. `lista-promo-cliente`) para que otros sistemas jalen el vigente, y
  **acumula versiones**: subir de nuevo crea la siguiente; la última es la
  vigente, con nota y vigencia (desde/hasta). Vista previa (primera página o
  foto, generada al subir), **Ver** (visor de PDF y fotos en la misma página),
  **Enviar** (hoja de compartir del celular: WhatsApp con el archivo) y
  **Descargar**. Lo marcado «para el cliente» es lo que se le puede mandar.
  Un PDF por concurso: la oficina crea un documento nuevo en Concursos.
  **Números que se copian**: en la descripción de un documento, cada línea con un número largo (9 dígitos o más) sale con
  su botón «Copiar»; «BCP · CCI: 002-…» agrupa por lo que va antes del «·». Así está la categoría **Números de cuenta**
  (`cuentas`, documento `cuentas-rena-ware`), que la asesora tiene también como botón en su inicio.
  **Archivos fijos del sitio**: una versión puede apuntar a un archivo de `public/archivos/` con su dirección completa
  (`https://…`); la página, `doc_vigente` y el chat la usan tal cual. Así se cargó la imagen de las cuentas, porque desde un
  chat no se puede subir a Storage; lo que la oficina suba después va a Storage como siempre.
- **Horario**: la semana con fechas reales (lunes a domingo), ‹ › para moverse,
  hoy resaltado y el jueves que inicia un período marcado («Inicia el PB24»,
  donde va el lanzamiento del concurso). La oficina apaga un evento para esa
  semana («Esta semana no hay»), lo edita, agrega uno suelto y mantiene el
  **horario habitual** (plantillas por día y hora, con «solo el día que
  inicia el período» para el lanzamiento y «solo cuando no inicia» para el
  Zoom del jueves con Juan Carlos Ezaine). «Copiar para WhatsApp» arma el
  texto de la semana. Lo presencial con asistencia se crea solo como clase en
  **Nivel Cero** (`n0_clases`, enlazada por `evento_id`); al apagarlo, la clase
  se borra si nadie fue marcado. **Por Zoom no se toma asistencia** (regla
  fija en `hor_plantilla_guardar` / `hor_evento_guardar`). El horario habitual
  de Nivel Cero (`n0_config.horarios`) también sale de aquí.

**Datos** (Supabase): `ent_modulos`, `ent_lecciones`, `ent_recursos`,
`ent_progreso` (por celular), `ent_subidas` (tickets de subida); `doc_categorias`,
`doc_documentos`, `doc_versiones`; `hor_plantillas`, `hor_eventos`. Todo por RPC
con `p_token` (sesión de admin o de asesor): `ent_datos`, `hor_semana`,
`doc_vigente`, `ent_progreso_marcar` y, para la oficina, `ent_subida_crear`,
`*_guardar`, `ent_borrar`, `ent_ordenar`, `doc_categoria_ordenar`. Las semanas se
materializan solas (`hor_materializar`: al consultar y con el cron diario
`hor_materializar_diario`). Archivos en el bucket público `entrenamientos`: subir
exige un ticket de la oficina (`ent_subida_crear`) y la ruta `<ticket>/<archivo>`
(política `ent_ruta_ok`); la vista previa va como `<ticket>/portada.jpg`.
Registrado en `plataforma_modulos` como `entrenamientos` (Equipo) y `listas`
(Vender, `#listas`), en Vigencia (`clases-nivel-cero`, `listas-digitales`) y en el
chat (`horario_semana`, `documentos_listas`, `entrenamientos_lecciones`).
SQL en `sql/20261104_entrenamientos_01_base.sql`, `_02_datos.sql`, `_03_zoom_sin_asistencia.sql`, `sql/20261106_entrenamientos_04_*.sql`, `sql/20261113_entrenamientos_05_como_cobrar.sql`, `sql/20261119_listas_06_numeros_de_cuenta.sql`, `sql/20261202_entrenamientos_07_domina_los_productos.sql` (los seis módulos de producto), `sql/20261202_entrenamientos_08_secciones.sql` (la sección de cada módulo, ya sin uso), `sql/20261202_entrenamientos_09_submodulos.sql` (submódulos, «Conoce los productos» y los ocho módulos con sus nombres y su orden) `sql/20261206_entrenamientos_10_leccion_circulo.sql` (la lección en tarjetas «Círculo de influencia» como material de su lección) `sql/20261206_entrenamientos_11_frase_de_oro.sql` (la lección «La frase de oro», oculta, y su página) `sql/20261207_entrenamientos_12_leccion_modulo.sql` (la página de «El módulo» como material oculto y su descripción) `sql/20261209_entrenamientos_13_taller_de_cocina.sql` (la lección «Taller de cocina», oculta, y su página) `sql/20261216_entrenamientos_14_primero_la_cita.sql` (la lección «Primero, la cita», oculta, primera de «Consigue citas», y su página) `sql/20261216_entrenamientos_15_cuatro_actividades.sql` (presentación y cierre ordenados por las cuatro actividades clave, el módulo «Después del sí» y «Enseña a otros») `sql/20261230_entrenamientos_16_orden_de_modulos.sql` (los módulos y lecciones como los dictó Nelson el 30/12) `sql/20261230_entrenamientos_17_estados.sql` («Redes sociales»: tablas, `ent_estados` y su aviso en Vigencia) `sql/20261230_entrenamientos_18_estados_enero.sql` (los materiales de las dos lecciones nuevas; el calendario lo carga `herramientas/estados/cargar.py`) `sql/20261231_entrenamientos_19_repuestos_por_producto.sql` (la hora en `ent_estados`, `ent_catalogo`, las lecciones de repuestos y la salida de la estructura de reuniones) y `sql/20261231_entrenamientos_20_tres_niveles.sql` (hasta tres niveles, un solo orden para lecciones y submódulos, y básico, intermedio y avanzado).

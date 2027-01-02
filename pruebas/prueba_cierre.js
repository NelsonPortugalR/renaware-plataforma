// Pruebas del «Cierre del período» (public/cierre/) en un celular: Chromium real, el sitio servido desde public/ y
// Supabase simulado. Todas las personas y cifras de aquí son inventadas.
// Recorre el tablero como Nelson: dónde actuar, Empiece Ya, premios, ascensos y pedidos; cambia el estado de un pedido,
// arma un mensaje y lo anota como enviado, mira un período cerrado, y prueba sin sesión, sin permiso y sin internet.
// También su meta, quién se desactiva en los próximos períodos, las respuestas listas de la ficha, el 15 % y el horario de oficina;
// los rankings, si cada premio ya se declaró, y los reportes de cierre y parcial con el mensaje de cada persona.
// Correr: node pruebas/prueba_cierre.js [carpeta_capturas]   (necesita playwright; si está global:
//         NODE_PATH=$(npm root -g) node pruebas/prueba_cierre.js)
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const SB = 'https://kiexpdaaoegbtesqmaff.supabase.co', RAIZ = path.join(__dirname, '..', 'public'), SALIDA = process.argv[2] || null;
if (SALIDA) fs.mkdirSync(SALIDA, {recursive: true});
let fallas = 0, total = 0;
const ok = (c, t, extra) => { total++; console.log((c ? '✔ ' : '✗ ') + t + (!c && extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); if (!c) fallas++; };

/* ---------- datos inventados, con la forma que devuelve ci_tablero ---------- */
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [YO, ROSA, ANA, LUZ, PEDRO, IRIS, BETO, NORMA1, NORMA2, NIDIA, OLGA, DORA, SOFIA] = Array.from({length: 13}, (_, i) => id(i + 1));
const cod = (v, t, u, mas) => Object.assign({v, t}, u == null ? {} : {u}, mas);
const persona = (nombre, pat, mas) => Object.assign({nombre, pat, t: 0}, mas);
const vol = (ind, ppv, gpv, todo) => Object.assign({ind, ppv, gpv, tov: gpv}, todo ? {todo} : {});
const PERSONAS = {
  [YO]: {nombre: 'Empresa de Prueba', t: 5, yo: true, eq: 11, h: {25: 749, 26: 669}, vol: [vol(26, 669, 669, {ppv: 669, gpv: 1817, tov: 1817}), vol(25, 749, 7188)]},
  [ROSA]: persona('ROSA DE PRUEBA UNO', YO, {t: 1, ing: '2026-11-20', ey: '2026-12-09', c: cod(37, 0, 25), eq: 3, h: {25: 800}, cel: '900000001', llaman: 'Rosa', nombrar: 'Rosa', trato: 'tú', gen: 'f', saludo: 'Rosa, buenos días 🙌🏻', despedida: 'Me avisas cualquier cosa Rosa 🤝'}),
  [ANA]: persona('ANA DE PRUEBA DOS', YO, {mio: true, ing: '2025-03-04', ey: '2025-04-02', c: cod(38, 0, 25), eq: 2, g: 25, h: {12: 300, 25: 1100}, cel: '900000002', llaman: 'Sra. Ana', nombrar: 'la Sra. Ana', trato: 'usted', gen: 'f', saludo: 'Estimada Sra. Ana, buenos días 🙌🏻', despedida: 'Quedo atento, cualquier duda estimada Sra. Ana 🙌🏻', vol: [vol(26, 0, 0, {ppv: 0, gpv: 1148, tov: 1148}), vol(25, 1100, 2480)]}),
  [LUZ]: persona('LUZ DE PRUEBA TRES', ANA, {mio: true, ing: '2026-12-12', c: cod(38, 0, 25), g: 25, h: {25: 698}, cel: '900000003', llaman: 'Luz', nombrar: 'Luz', trato: 'tú', gen: 'f', saludo: 'Luz, buenos días 🙌🏻', despedida: 'Me avisas cualquier cosa Luz 🤝', vol: [vol(25, 698, 698)]}),
  [PEDRO]: persona('PEDRO DE PRUEBA CUATRO', ANA, {mio: true, ing: '2026-12-20', c: cod(38, 0, null, {tt: 1148}), cel: '900000004', llaman: 'Sr. Pedro', nombrar: 'el Sr. Pedro', trato: 'usted', gen: 'm', saludo: 'Estimado Sr. Pedro, buenos días 🙌🏻', despedida: 'Quedo atento, estimado Sr. Pedro 🙌🏻', vol: [vol(26, 0, 0, {ppv: 1148, gpv: 1148, tov: 1148})]}),
  [IRIS]: persona('IRIS DE PRUEBA CINCO', ROSA, {cel: '900000005', ing: '2026-12-28', c: cod(39, 0)}),
  [BETO]: persona('BETO DE PRUEBA SEIS', ROSA, {llaman: 'Beto', nombrar: 'Beto', trato: 'tú', gen: 'm', va_a: ROSA, vol: [vol(25, 993, 993)]}),
  [NORMA1]: persona('NORMA PRIMERA SALAS INVENTO', YO, {mio: true, ing: '2025-09-01', c: cod(26, 64, 15), g: 25, eq: 4, h: {15: 64}, llaman: 'Norma', nombrar: 'Norma Salas', trato: 'tú', gen: 'f', cel: '900000006'}),
  [NORMA2]: persona('NORMA SEGUNDA VEGA INVENTO', YO, {mio: true, ing: '2025-10-01', c: cod(26, 0, 12), g: 24, llaman: 'Norma', nombrar: 'Norma Vega', trato: 'usted', gen: 'f', cel: '900000007'}),
  [NIDIA]: persona('NIDIA DE PRUEBA SIETE', ROSA, {cel: '900000008', ing: '2026-12-29', c: cod(39, 0)}),
  [OLGA]: persona('OLGA DE PRUEBA OCHO', YO, {mio: true, cel: '900000009', ing: '2026-01-12', c: cod(27, 123, 22, {r: true}), eq: 6, h: {18: 52, 22: 71}}),
  [DORA]: persona('DORA DE PRUEBA NUEVE', ANA, {cel: '900000010', ing: '2025-08-02', ey: '2025-09-10', c: cod(24, 0, 11)}),
  [SOFIA]: persona('SOFIA DE PRUEBA DIEZ', null, {ing: '2026-01-20', c: cod(26, 0)})};
const NIVELES = [{n: 1, ppv: 750, afiliados: 2}, {n: 2, ppv: 1500, afiliados: 3}, {n: 3, ppv: 750, gpv: 3500, afiliados: 4, asciende: true}];
const REGLAS = {avisos: {gpv_para_ascenso: 1250}, grupos: {2: 1, 3: 2, 4: 3}, ventas: {chica: 516, gourmet: 1074, grande: 1150, mediana: 750, chicos: [{nombre: 'una botella filtrante', puntos: 80}]},
  cargo_de: {gpv: 2000, ppv: 50, gpv_gracia: 1000}, ascenso_de: {A: {gpv: 3500, ppv: 750}, B: {gpv: 4000, ppv: 100}}, desactivacion: {ppv: 250, periodos: 13}, puntos_extra: [{pct: 15, semana: 1}], meta: {tov: 20000, grupos: 4, empiece_ya: 3, ppv: 500},
  ediciones: {una: {desde: '2026-11-26', excluye_desde: '2024-01-01', nombre: 'Edición de prueba', niveles: NIVELES, premios: {1: 'ollita de 1.5 L y 24 bisturís', 2: 'ollita de 1.5 L y multicooker', 3: 'todo'}}}};
const f1 = [{n: 1, ppv: 52, af: 2}, {n: 2, ppv: 802, af: 3}];
const PEDIDO = e => ({k: 'O1', n: 1, p: PEDRO, ind: 26, io: 25, f: '2026-12-22', pts: 1148, e, c: {observado: 'pendiente', entregado: 'segura', rechazado: 'no'}[e], cli: 'Pedro de Prueba Cuatro', cre: true, pro: true, fu: 'oficial',
  of: e === 'observado' ? 7 : undefined, sos: e === 'observado' ? [{t: 'ey', p: PEDRO, n: 1}, {t: 'ascenso', p: ANA}] : undefined, nota: {t: 'Falta la respuesta de Créditos.', en: '2026-12-30T22:00:00Z', id: 1, e}});
const HOY = {v: '2026-12-31'};
function tablero(ind, e){
  const abierto = ind === 26, pen = e === 'observado', ent = e === 'entregado';
  const concurso = (x, filas) => Object.assign({cat: 'Personal', desde: '2026-12-24', hasta: '2027-01-06', ini: 26, fin: 26, computo: 'por_periodo', orden: 1, regla: '', filas}, x);
  const fila = (p, hoy, todo) => Object.assign({p, ok: false, ok_todo: false, firme: false, hoy}, todo ? {todo} : {});
  const av = (ppv, af, f, det) => ({ppv, gpv: ppv, af, ey: 0, f, parte: .4, det: det || [{ind, ppv, gpv: ppv, af, ey: 0}]});
  const J = {ind, actual: 26, vivo: 26, hoy: HOY.v, generado: '2026-12-31T23:00:00Z', yo: YO, oficina: {abierta: false, atiende: '2027-01-04'}, lista_ey: {pb: 24, al: '2026-11-25'}, sin_recordar: [],
    afil: {24: {}, 25: {[ROSA]: [BETO, NIDIA], [ANA]: [LUZ]}, 26: {[ROSA]: [IRIS, NIDIA], [ANA]: [PEDRO], [YO]: [OLGA]}}, premios: [{p: ANA, prog: 'Concurso viejo', niv: 'Personal', premio: 'Olla de prueba', en: 24, o: 'declarado', d: '2026-12-11', r: '2026-12-30'}],
    periodo: {ind, n: ind % 26 + 1, anio: 2026 + Math.floor(ind / 26), desde: abierto ? '2026-12-24' : '2026-12-10', hasta: abierto ? '2027-01-06' : '2026-12-23', abierto, dia: abierto ? 8 : null, quedan: abierto ? 6 : null, entrega: abierto ? '2027-01-13' : '2026-12-30', corte: abierto ? '2027-01-08T11:00' : '2026-12-25T11:00', extra: false},
    periodos: [{ind: 26, n: 1, desde: '2026-12-24', hasta: '2027-01-06'}, {ind: 25, n: 26, desde: '2026-12-10', hasta: '2026-12-23'}],
    lecturas: {pedidos: {en: '2026-12-27T02:00:00Z', ind: 25}}, oficial: abierto ? null : {ind: 25, tov: 8816}, oficial_antes: {ind: ind - 1, tov: 7340, pagado: 2},
    totales: {entregado: ent ? 1148 : abierto ? 0 : 8816, camino: abierto ? 669 : 0, pendiente: pen && abierto ? 1148 : 0, n_pendiente: pen && abierto ? 1 : 0, caido: e === 'rechazado' ? 1148 : 0, antes: abierto ? 8816 : 7340, antes_igual: 4344, nuevos: 2, sin_codigo: 1, vendieron: 2, antes_nuevos: 7},
    ritmo: {hoy: [], todo: [], antes: []}, pedidos: abierto ? [PEDIDO(e), {k: 'R2', r: 'R2', p: YO, ind: 26, io: 26, f: '2026-12-26', pts: 669, est: true, e: 'despachado', c: 'camino', cli: 'cliente de prueba', cre: false}] : [],
    nuevos: abierto ? [{p: IRIS, pat: ROSA, f: '2026-12-28', ok: false, of: 2}, {p: NIDIA, pat: ROSA, f: '2026-12-29', ok: false, of: 1}, {p: PEDRO, pat: ANA, f: '2026-12-29', ok: true}, {p: OLGA, pat: YO, f: '2026-12-30', ok: true}] : [],
    empiece: [{p: BETO, pat: ROSA, coh: 24, fin: 26, hasta: '2027-01-06', ed: 'una', n: 0, firme: 0, hoy: {ppv: 993, gpv: 993, af: [], f: [{n: 1, af: 2}]}},
      {p: LUZ, pat: ANA, coh: 25, fin: 27, hasta: '2027-01-20', ed: 'una', n: 0, firme: 0, hoy: {ppv: 698, gpv: 698, af: [], f: f1}},
      {p: PEDRO, pat: ANA, coh: 25, fin: 27, hasta: '2027-01-20', ed: 'una', n: 0, firme: 0, hoy: {ppv: ent ? 1148 : 0, gpv: 0, af: [], f: [{n: 1, ppv: ent ? 0 : 750, af: 2}]}, todo: pen ? {ppv: 1148, gpv: 1148, af: [], n: 0, f: [{n: 1, af: 2}]} : undefined},
      {p: NIDIA, pat: ROSA, coh: 24, fin: 26, hasta: '2027-01-06', ed: 'una', n: 0, firme: 0, hoy: {ppv: 0, gpv: 0, af: [], f: [{n: 1, ppv: 750, af: 2}]}},
      {p: ROSA, pat: YO, coh: 23, fin: 25, hasta: '2026-12-23', ed: 'una', n: 1, n_antes: 0, en: 25, firme: 1, hoy: {ppv: 800, gpv: 800, af: [BETO, NIDIA], f: [{n: 2, ppv: 700, af: 1}]}}].filter(x => abierto ? x.p !== ROSA : x.fin >= 25),
    asegurar: [], concursos: abierto ? [
      concurso({id: 'uno', programa: 'Concurso de un período', nivel: 'Nivel I', premio: 'Bono de S/ 1,000 + IGV', corto: 'bono de S/ 1,000', pide: {ppv: 2000, afiliados: 4}, duplica: 2}, [fila(YO, av(1377, 1, {ppv: 623, af: 3})), {p: LUZ, ok: false, motivo: 'corre su propio Empiece Ya', hoy: av(698, 0, {ppv: 1302, af: 4})}]),
      concurso({id: 'dos', programa: 'Concurso de dos períodos', cat: 'Navidad', desde: '2026-12-10', ini: 25, computo: 'acumulado', premio: 'Cafetera', corto: 'cafetera', pide: {ppv: 1400, afiliados: 4}}, [fila(NORMA1, av(1100, 2, {ppv: 300, af: 2}, [{ind: 25, ppv: 600, gpv: 600, af: 1, ey: 0}, {ind: 26, ppv: 500, gpv: 500, af: 1, ey: 0}]))]),
      concurso({id: 'tres', programa: 'Concurso de tres períodos', cat: 'Ascenso', desde: '2026-11-26', ini: 24, premio: 'Joyita de 1 L edición limitada', corto: 'Joyita de 1 L', regla: 'Ascender a Desarrollador de Equipo.', pide: {asciende_a: [1, 2]}}, []),
      concurso({id: 'rep', programa: 'Concurso de dos períodos', cat: 'Afiliaciones', desde: '2026-12-24', hasta: '2027-01-20', fin: 27, computo: 'cada_periodo', premio: 'Botella de acero', corto: 'botella de acero', pide: {afiliados: 3}}, [fila(NORMA2, {ppv: 0, gpv: 0, af: 3, ey: 0, f: {}, parte: .5, det: [{ind: 26, ppv: 0, gpv: 0, af: 3, ey: 0}]})])] : [],
    ascensos: [{p: ANA, antes: {ppv: 1100, gpv: 2480}, hoy: ent ? {ppv: 1100, gpv: 3628, ruta: 'A', f: {ppv: 0, gpv: 0}} : {ppv: 1100, gpv: 2480, ruta: 'A', f: {ppv: 0, gpv: 1020}}, todo: pen ? {ppv: 1100, gpv: 3628, ruta: 'A', f: {ppv: 0, gpv: 0}} : undefined}],
    cargos: [{p: ROSA, t: 1, ok: false, ppv: 0, gpv: 0, antes: {ppv: 0, gpv: 2400}, f: {ppv: 50, gpv: 1600}, sin: 2, promedia: true}],
    grupos: [{p: YO, t: 5, a: null, pide: null, ok: 0, ok_todo: pen ? 1 : 0, lineas: [{linea: ANA, ok: false, caminos: [{p: ANA, tipo: 'ascender', f: {ppv: 0, gpv: 1020}}]}, {linea: ROSA, ok: false, caminos: [{p: ROSA, tipo: 'calificar', f: {ppv: 50, gpv: 1600}}]}]}],
    viajes: [], desactivar: {total: 3, callar: 1, avisar: [{p: NORMA1, ultimo: 25, ppv: 0, tiene: 64, falta: 186}, {p: NORMA2, ultimo: 24, ppv: 0, tiene: 0, falta: 250}]}, reafiliar: [{p: DORA, pat: ANA}], subieron: abierto ? [] : [{p: ROSA, a: 1}], por_cargar: [{t: 'patrocinador', quienes: [SOFIA]}], cobrar: [],
    avisos: {[LUZ]: {en: '2026-12-30T12:00:00Z', tema: 'Inicio del período', id: 1}}, reglas: REGLAS, personas: PERSONAS, actuar: []};
  if (abierto) J.actuar = [
    pen ? {t: 'pedido', p: PEDRO, g: 1, esf: 0, hasta: '2027-01-06', d: PEDIDO(e)} : null,
    {t: 'codigo', p: IRIS, g: 1, esf: .03, hasta: '2027-01-06', d: {pat: ROSA, desde: '2026-12-28', of: 2}}, {t: 'codigo', p: NIDIA, g: 1, esf: .03, hasta: '2027-01-06', d: {pat: ROSA, desde: '2026-12-29', of: 1}},
    {t: 'desactivar', p: NORMA1, g: 1, esf: .19, hasta: '2027-01-06', d: {f: {ppv: 186}, ultimo: 25, tiene: 64}}, {t: 'desactivar', p: NORMA2, g: 1, esf: .25, hasta: '2027-01-06', d: {f: {ppv: 250}, ultimo: 24}},
    {t: 'cargo', p: ROSA, g: 1, esf: 1.6, hasta: '2027-01-06', d: {f: {ppv: 50, gpv: 1600}, t: 1, sin: 2, antes: {ppv: 0, gpv: 2400}, promedia: true}},
    {t: 'ey', p: BETO, g: 2, esf: 1, hasta: '2027-01-06', d: {n: 1, f: {af: 2}, af: 0, ppv: 993, ed: 'una', tiene: 0}},
    {t: 'ascenso', p: ANA, g: 2, esf: 1.02, hasta: '2027-01-06', d: {f: J.ascensos[0].hoy.f, ft: pen ? {ppv: 0, gpv: 0} : undefined, gpv: J.ascensos[0].hoy.gpv, ppv: 1100, antes: {ppv: 1100, gpv: 2480}, ped: ['O1']}},
    {t: 'premio', p: YO, g: 2, esf: 2.1, hasta: '2027-01-06', d: {c: 'uno', f: {ppv: 623, af: 3}, hoy: av(1377, 1, {ppv: 623, af: 3})}},
    {t: 'ey', p: LUZ, g: 3, esf: 1.05, hasta: '2027-01-20', d: {n: 1, f: {ppv: 52, af: 2}, af: 0, ppv: 698, ed: 'una', tiene: 0}},
    {t: 'ey', p: PEDRO, g: 3, esf: 1.7, hasta: '2027-01-20', d: {n: 1, f: {ppv: ent ? 0 : 750, af: 2}, ft: pen ? {af: 2} : undefined, af: 0, ppv: ent ? 1148 : 0, ed: 'una', tiene: 0}}].filter(Boolean);
  return JSON.parse(JSON.stringify(J));
}

/* ---------- el motor de equipo, con la forma que devuelven me_datos y me_bienvenida ---------- */
const ini = (e, mas) => Object.assign({e, desde: '2026-12-01'}, mas), EV = {mar: id(101), mie: id(102), jue: id(103), vie: id(104), mar2: id(105), mie2: id(106), jue2: id(107), vie2: id(108), antes: id(109)};
const actividad = (k, f, h, t, mas) => Object.assign({id: EV[k], f, h, t, modo: 'presencial', tipo: 'capacitacion', lugar: 'Oficina · Av. de Prueba 123', quien: null, enlace: null, nota: null, det: null, asis: true, activo: true, fijo: true, n: 0, tomada: false}, mas);
/* Martes 29/12. Rosa viene los miércoles por la tarde; para Ana se eligió el viernes; Luz es de Tacna; Iris recién entra; Pedro lleva 2 clases;
   de Olga falta saber de dónde es y cómo se le habla; a Nidia falta decidirla; Norma Salas está en pausa por revisar; Beto, fuera. */
const motor = () => ({hoy: '2026-12-29', ahora: '11:00', lunes: '2026-12-28', cfg: {desde: '2026-12-28', zoom: {dia: 4, hora: '21:00'}, nuevo: 30, historial: 120, revisar: 30},
  personas: {[ROSA]: ini('dentro'), [ANA]: ini('dentro', {h: '5t'}), [LUZ]: ini('dentro'), [IRIS]: ini('dentro'), [PEDRO]: ini('dentro'), [OLGA]: ini('dentro'), [NORMA1]: ini('pausa', {m: 'mala_experiencia', det: 'Un trámite', rev: '2026-12-29'}), [BETO]: ini('fuera', {m: 'no_hace_negocio'})},
  lugar: {[LUZ]: ['zoom', 'Tacna'], [OLGA]: [null, null]},
  nuevos: {[IRIS]: {i: id(201), ini: '2026-12-28', vence: '2027-01-27', clases: 0, estado: 'en_curso', test: {}, botella: false, ey: false, pasos: {}, sec: true}, [NIDIA]: {i: id(202), ini: '2026-12-27', vence: '2027-01-26', clases: 0, estado: 'en_curso', test: {}, botella: false, ey: false, pasos: {}, sec: null},
    [PEDRO]: {i: id(203), ini: '2026-12-15', vence: '2027-01-14', clases: 2, estado: 'en_curso', test: {}, botella: false, ey: false, pasos: {bv1: '2026-12-15', bv2: '2026-12-16', bv3: '2026-12-17', bv4: '2026-12-18', bv5: '2026-12-19'}, sec: true}},
  asis: {[ROSA]: [['2026-12-23', '16:30', EV.antes, 'Taller de cocina', 'p'], ['2026-12-16', '16:30', null, 'Taller de cocina', 'p'], ['2026-12-15', '09:30', null, 'Desayuno de líderes', 'p']]},
  eventos: [actividad('antes', '2026-12-23', '16:30', 'Taller de cocina', {n: 1, tomada: true}), actividad('mar', '2026-12-29', '09:00', 'Desayuno de líderes'), actividad('mie', '2026-12-30', '16:30', 'Taller de cocina y entrenamiento en productos', {nota: 'Prepararemos un volteado de piña.'}), actividad('jue', '2026-12-31', '21:00', 'Capacitación por Zoom', {modo: 'zoom', lugar: null, quien: 'Prueba', asis: false}), actividad('vie', '2027-01-01', '16:30', 'Charla de la oportunidad'),
    actividad('mar2', '2027-01-05', '09:30', 'Desayuno de líderes'), actividad('mie2', '2027-01-06', '16:30', 'Taller de cocina y entrenamiento en productos'), actividad('jue2', '2027-01-07', '21:00', 'Capacitación por Zoom', {modo: 'zoom', lugar: null, quien: 'Prueba', asis: false}), actividad('vie2', '2027-01-08', '16:30', 'Charla de la oportunidad')],
  envios: [], temas: [[LUZ, 'Inicio del período', '2026-12-26T12:00:00Z']], bandeja: [{id: 3, p: ROSA, t: 'pregunta', txt: '¿Cuánto demora el depósito de mi comisión?', de: 'nelson', en: '2026-12-29T14:00:00Z'}], vistos: {}, bienvenida: {n: '9', precio: 5000, hasta: '2026-11-30', archivos: [{n: 'Lista de prueba', dia: 3, f: '2026-10-30'}]},
  respuestas: [{id: 1, tema: 'Comisiones', q: '¿Cuándo me depositan?', r: 'Demora unos 2 días desde que [envías|envía] la factura 🙌🏻', k: 'deposito comision demora'}, {id: 2, tema: 'Oficina', q: '¿Hasta qué hora están?', r: 'Hasta las 6pm, [toca|toque] el timbre', k: 'horario'}]});
const bienvenida = () => ({hoy: '2026-12-29', nivel0: {meta: 5, plazo: 30, trato: 'usted', horarios: [{dia: 2, hora: '09:30'}, {dia: 3, hora: '16:30'}]}, clases: [{fecha: '2026-12-30', hora: '16:30', titulo: 'Taller'}, {fecha: '2027-01-05', hora: '09:30', titulo: 'Desayuno'}], clases_hasta: '2027-01-20',
  ajustes: {direccion: 'Av. de Prueba 123', referencia: '', promoNumero: '9', promoPrecio: 5000, gourmetPrecio: 6000, inicialPct: 10, promoProductos: 'Uno\nDos', regalos: 'un regalo', comisionMin: 1, comisionMax: 2}, periodos: [{desde: '2026-12-24', cierre: '2027-01-06'}, {desde: '2027-01-07', cierre: '2027-01-20'}, {desde: '2027-01-21', cierre: '2027-02-03'}], empiece_ya: [{desde: '2026-11-26', hasta: null, nivel: 'Nivel I', premio: 'Olla', requisito: '750 puntos'}],
  adjuntos: [{id: 'a1', dia: 1, orden: 1, tipo: 'video', ruta: 'bienvenida/d1/video.mp4', nombre: 'Video de prueba', content_type: 'video/mp4', bytes: 1000, descripcion: ''}], plantillas: [],
  asesores: [{id: id(201), nombre: 'IRIS DE PRUEBA CINCO', codigo: '1234567', inicio: '2026-12-28', vence: '2027-01-27', validas: 0, estado: 'en_curso', celular: '900000005', trato: null, mensajes: [], asistencias: [], test: {}, ey: false, sec: {entra: true}},
    {id: id(203), nombre: 'PEDRO DE PRUEBA CUATRO', codigo: '1234568', inicio: '2026-12-15', vence: '2027-01-14', validas: 2, estado: 'en_curso', celular: '900000004', trato: null, mensajes: [1, 2, 3, 4, 5].map(n => ({paso: 'bv' + n, en: '2026-12-1' + (4 + n)})), asistencias: [{f: '2026-12-17', v: true}, {f: '2026-12-22', v: true}], test: {}, ey: false, sec: {entra: true}}]});

/* ---------- las facturas y las declaraciones, con la forma que devuelve me_facturas ---------- */
const REG_F = {espera: 5, monto_minimo: 20, monto_chico: 100, deposito: {0: 'entre el lunes y miércoles', 1: 'entre el miércoles y viernes', 2: 'el viernes', 3: 'el viernes', 4: 'entre el lunes y miércoles', 5: 'entre el lunes y miércoles', 6: 'entre el lunes y miércoles'}, mensual: {desde: '2026-12', avisos: [7, 1], oficial_hasta: '2026-12'},
  anual: {anio: 2026, avisos: [28, 7], general: {0: '2027-03-29', 1: '2027-03-30', 2: '2027-03-31', 3: '2027-04-01', 5: '2027-04-02'}, ampliado: {0: '2027-05-26', 1: '2027-05-27', 2: '2027-05-28', 3: '2027-05-31', 5: '2027-06-02'}}};
const facturas = (p = {}, mas) => Object.assign({hoy: HOY.v, cfg: REG_F, cuadro: {n: 54, hasta: '2027-01-06', en: '2027-01-09T15:00:00Z'}, venc: {'2026-12': {0: '2027-01-18', 1: '2027-01-19', '2-3': '2027-01-20', '4-5': '2027-01-21', '6-7': '2027-01-22', '8-9': '2027-01-25'}}, cliente: {n: 'Empresa de Prueba', ruc: '20000000001', correo: 'facturas@prueba.com'},
  videos: {primero: {nombre: 'Video del RUC', ruta: 'a/ruc.mp4', tipo: 'video', content_type: 'video/mp4'}, segundo: {nombre: 'Video de facturar', ruta: 'a/facturar.mp4', tipo: 'video', content_type: 'video/mp4'}}, familia: [], p}, mas);
const fac = (k, s, neto, veces = 0, en = null, q = null) => { const total = Math.round(neto * 118) / 100; return [k, s, neto, total, total > 700 ? Math.round(total * 10) / 100 : 0, 'Pago de comisiones semana ' + Number(s.slice(0, 2)) + '/20' + s.slice(3) + ' wv08 - ' + k, veces, en, q]; };
/* Lunes 11/1/2027. Rosa ya factura y se le recordó el 4; Ana nunca ha facturado; lo del Sr. Pedro se le dice a Ana; a Luz le facturan ellos; Olga acaba de sacar su RUC;
   Beto no va en el motor y tiene comisión; Dora y Norma Vega están fuera, y facturaron en 2026. */
const conFacturas = () => facturas({
  [ROSA]: {n: 4, ult: '2026-12-10', r: true, d: '0', i: '2026-12', an: 3000, pri: '2026-08', k: 'externa', m: {'2026-12': 900}, f: [fac('fr', '01/27', 600, 1, '2027-01-04T15:00:00Z', 'ya')]},
  [ANA]: {d: '1', f: [fac('fa', '01/27', 80)]}, [PEDRO]: {s: {avisar_a: ANA}, d: '2', f: [fac('fp', '52/26', 500, 1, '2027-01-04T15:00:00Z', 'primera')]},
  [LUZ]: {s: {emite: 'nosotros'}, n: 2, ult: '2026-11-20', r: '10000000001', d: '3', i: '2026-12', an: 800, pri: '2026-10', f: [fac('fl', '52/26', 700), fac('fm', '01/27', 100.5)]},
  [OLGA]: {s: {ruc_en: '2027-01-11'}, d: '5', i: '2027-01', f: [fac('fo', '52/26', 200, 1, '2027-01-04T15:00:00Z', 'primera')]}, [BETO]: {d: '1', f: [fac('fb', '50/26', 300)]},
  [DORA]: {n: 3, ult: '2026-06-02', r: true, d: '0', i: '2026-12', an: 1000, pri: '2026-04'}, [NORMA2]: {n: 1, ult: '2026-12-04', r: true, d: '0', i: '2026-12', an: 400, pri: '2026-12', m: {'2026-12': 400}}});

/* ---------- el sitio y Supabase simulado ---------- */
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(RAIZ, u);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
const PERMITIDAS = ['ci_tablero', 'ci_marcar_pedido', 'ci_avisar', 'ci_declarar', 'ci_reportes', 'ci_reporte_crear', 'me_datos', 'me_bienvenida', 'me_enviar', 'me_enviar_deshacer', 'me_borrador', 'me_estado', 'me_ajustar', 'me_asistio', 'me_evento_tomado', 'me_evento_guardar', 'me_preguntar', 'me_resolver', 'me_visto', 'me_facturas', 'me_facturacion_guardar', 'me_factura_emitida', 'me_factura_deshacer', 'me_factura_pagada', 'me_declaro', 'me_enviar_datos'];

(async () => {
  await new Promise(r => srv.listen(0, r));
  const SITIO = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch();
  const S = {estado: 'observado', modo: 'bien', llamadas: [], usadas: new Set()}, errores = [];
  async function abrir({sesion = true, ancho = 360, oscuro = false, hash = '#actuar'} = {}){
    const ctx = await browser.newContext({viewport: {width: ancho, height: 740}, isMobile: ancho < 600, hasTouch: true, deviceScaleFactor: 2, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-PE', timezoneId: 'America/Lima'});
    await ctx.route('https://fonts.g**/**', r => r.abort());
    await ctx.route(SB + '/**', async rt => {
      const u = new URL(rt.request().url()), fn = u.pathname.split('/rpc/')[1], a = rt.request().postDataJSON() || {};
      if (fn !== 'me_datos' && fn !== 'me_facturas') S.llamadas.push({fn: fn || u.pathname, a, aut: rt.request().headers().authorization}); S.usadas.add(fn || u.pathname);
      if (S.modo === 'sin-red') return rt.abort();
      if (S.modo === 'sin-permiso') return rt.fulfill({status: 400, json: {message: 'Solo el administrador puede ver el cierre'}});
      if (S.modo === 'falla') return rt.fulfill({status: 500, json: {message: 'Algo falló en la base'}});
      if (fn === 'ci_tablero') return rt.fulfill({json: tablero(a.p_ind || 26, S.estado)});
      if (fn === 'ci_marcar_pedido') { S.estado = a.p_estado || 'observado'; return rt.fulfill({json: {ok: true, id: 9}}); }
      if (fn === 'ci_avisar') return rt.fulfill({json: {ok: true, id: 10, en: '2026-12-31T23:30:00Z'}});
      if (fn === 'me_datos') return rt.fulfill({json: S.motor || motor()});
      if (fn === 'me_bienvenida') return rt.fulfill({json: bienvenida()});
      // las facturas guardan de verdad, para ver cómo cambia la lista
      const FP = (S.fact || {}).p || {}, xp = FP[a.p_persona];
      if (fn === 'me_facturas') return S.sinFacturas ? rt.fulfill({status: 500, json: {message: 'No se pudo leer Facturación'}}) : rt.fulfill({json: S.fact || facturas()});
      if (fn === 'me_facturacion_guardar') { const q = Object.assign({}, a.p), s = Object.assign({}, xp.s); if (q.dijo) { s.dijo_en = S.ahora; delete q.dijo; } Object.assign(s, q); if (s.ruc_en) { s.primera = false; xp.i = s.ruc_en.slice(0, 7); } Object.keys(s).forEach(k => { if (s[k] == null || s[k] === '') delete s[k]; }); xp.s = s; if (s.emite === 'nosotros') xp.r = '10000000009'; return rt.fulfill({json: s}); }
      if (fn === 'me_factura_emitida') { if (a.p_numero && !/^(E001-)?\d+$/i.test(a.p_numero)) return rt.fulfill({status: 400, json: {message: 'Escribe el número como sale en la factura, por ejemplo E001-12.'}}); const x = Object.values(FP).find(y => (y.f || []).some(f => f[0] === a.p_ids[0])), f = x.f.find(y => y[0] === a.p_ids[0]); x.f = x.f.filter(y => y !== f); if (!x.f.length) delete x.f; if ((x.s || {}).emite === 'nosotros') x.x = (x.x || []).concat([[f[0], a.p_fecha, f[2], f[1], f[3], a.p_numero ? 'E001-' + a.p_numero : null, false]]); x.n = (x.n || 0) + 1; x.ult = a.p_fecha; return rt.fulfill({json: {ok: true, n: 1}}); }
      if (fn === 'me_factura_pagada') { S.fact.siguen = []; return rt.fulfill({json: {ok: true, n: 1}}); }
      if (fn === 'me_factura_deshacer') return rt.fulfill({json: {ok: true, n: 1}});
      if (fn === 'me_declaro') { const k = a.p_tipo === 'anual' ? null : a.p_anio + '-' + String(a.p_mes).padStart(2, '0'), si = a.p_si !== false; if (!k) { if (si) xp.da = 'si'; else delete xp.da; } else { xp.dm = Object.assign({}, xp.dm); if (si) xp.dm[k] = 'si'; else delete xp.dm[k]; } return rt.fulfill({json: {ok: true, d: 'si'}}); }
      if (fn === 'me_enviar_datos') { Object.entries(a.p_datos.f || {}).forEach(([k, q]) => Object.values(FP).forEach(y => (y.f || []).filter(f => f[0] === k).forEach(f => { f[6]++; f[7] = S.ahora; f[8] = q; }))); Object.values(FP).forEach(y => (y.x || []).forEach(x => { if ((a.p_datos.x || []).includes(x[0])) x[6] = true; })); }
      if (fn === 'me_enviar' || fn === 'me_enviar_datos') return rt.fulfill({json: {ok: true, id: 500 + S.llamadas.length, en: S.ahora || '2026-12-31T23:30:00Z'}});
      if (fn === 'me_estado') return rt.fulfill({json: {e: a.p_estado, m: a.p_motivo || undefined, det: a.p_detalle || undefined, rev: a.p_revisar || undefined, desde: '2026-12-29'}});
      if (fn === 'me_asistio') return rt.fulfill({json: {n: a.p_presente ? 1 : 0, nuevo: a.p_persona === PEDRO ? {clases: a.p_presente ? 3 : 2, estado: 'en_curso', vence: '2027-01-14', test: {}} : null}});
      if (fn === 'me_evento_guardar') return rt.fulfill({json: Object.assign({ok: true, nota: null, enlace: null}, a.p)});
      if (fn === 'me_preguntar') return rt.fulfill({json: {ok: true, id: 77, en: '2026-12-29T16:00:00Z'}});
      if (fn === 'me_resolver') return rt.fulfill({json: {ok: true, respuesta: a.p_pregunta ? 90 : null}});
      if (/^me_(ajustar|evento_tomado|visto|enviar_deshacer|borrador)$/.test(fn)) return rt.fulfill({json: {ok: true}});
      if (fn === 'ci_declarar') return S.sinCatalogo ? rt.fulfill({status: 400, json: {message: 'En el catálogo de Premios no está ese nivel del Empiece Ya: decláralo desde Premios.'}}) : rt.fulfill({json: a.p_ver ? {ya: false, premio: 'Olla de prueba 1.5 L', nivel: 'Empiece Ya · Nivel I'} : {ok: true, premio: 'Olla de prueba 1.5 L', nivel: 'Empiece Ya · Nivel I', d: '2026-12-31'}});
      if (fn === 'ci_reporte_crear') return rt.fulfill({json: {id: 8, tipo: a.p_tipo}});
      if (fn === 'ci_reportes') { const R = [{id: 8, tipo: 'parcial', ind: 26, en: '2026-12-31T22:00:00Z', leido: '2026-12-31T12:50:00Z', datos: {t: tablero(26, S.estado)}}, {id: 7, tipo: 'cierre', ind: 25, en: '2026-12-31T20:00:00Z', leido: '2026-12-31T19:05:00Z', datos: {t: tablero(25, S.estado), s: tablero(26, S.estado)}}];
        return rt.fulfill({json: a.p_id ? R.find(x => x.id === a.p_id) || null : R.map(({datos, ...x}) => x)}); }
      return rt.fulfill({status: 404, json: {message: 'no existe'}});
    });
    if (sesion) await ctx.addInitScript(() => localStorage.setItem('sb-kiexpdaaoegbtesqmaff-auth-token', JSON.stringify({access_token: 'tok-admin', refresh_token: 'r', expires_at: 4102444800})));
    const page = await ctx.newPage();
    page.on('pageerror', e => errores.push(e.message));
    await page.goto(SITIO + '/cierre/' + hash);
    return {ctx, page};
  }
  const txt = (p, sel = '#app') => p.locator(sel).innerText();
  const foto = async (p, n) => { if (SALIDA) await p.screenshot({path: path.join(SALIDA, n + '.png'), fullPage: true}); };
  const sinDesborde = p => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  let ctx, page, t;

  /* ---------- sin sesión, sin permiso, sin internet ---------- */
  ({ctx, page} = await abrir({sesion: false}));
  t = await txt(page);
  ok(t.includes('Entra a la plataforma para ver tu motor de equipo') && S.llamadas.length === 0, 'sin sesión pide entrar y no consulta nada', t);
  await ctx.close();
  S.modo = 'sin-permiso'; ({ctx, page} = await abrir());
  await page.waitForSelector('.acceso'); ok((await txt(page)).includes('Solo el administrador'), 'a quien no es administrador le dice por qué no entra'); await ctx.close();
  S.modo = 'sin-red'; ({ctx, page} = await abrir());
  await page.waitForSelector('[role=alert]'); ok((await txt(page)).includes('No hay conexión'), 'sin internet lo dice'); 
  S.modo = 'bien'; await page.click('text=Reintentar'); await page.waitForSelector('.pestanas'); ok(true, '«Reintentar» carga el tablero'); await ctx.close();

  /* ---------- Actuar ---------- */
  S.llamadas.length = 0; ({ctx, page} = await abrir());
  await page.waitForSelector('.pestanas');
  ok(S.llamadas[0].fn === 'ci_tablero' && !('p_ind' in S.llamadas[0].a) && S.llamadas[0].aut === 'Bearer tok-admin', 'pide el período abierto con la sesión de la plataforma', S.llamadas[0]);
  t = await txt(page);
  ok(t.includes('Quedan 6 días') && t.includes('Cierra el miércoles 6 de enero; el corte real es el viernes 8 a las 11:00 a. m. Se puede entregar hasta el 13 de enero.'), 'dice cuánto queda, cuándo cierra, el corte real y hasta cuándo se entrega', t.slice(0, 400));
  ok(/Producción total\s*669 de 20,000/.test(t) && /Por confirmar\s*1,148/.test(t) && /Así iba el P26\s*4,344/.test(t) && t.includes('Faltan 19,331. Si se confirma lo pendiente, 18,183. El P26 cerró en 8,816.'), 'la producción total va contra la meta de 20,000, con lo que está por confirmar y cómo iba el período pasado', t.slice(300, 900));
  ok(/Grupos calificados\s*0 de 4/.test(t) && t.includes('Si se confirma lo pendiente, 1. Lo más cerca: Sra. Ana, 1,020; Rosa, 1,600.'), 'los grupos van contra 4, con los que están más cerca', t.slice(600, 1200));
  ok(/Empiece Ya en tu grupo\s*0 de 3/.test(t) && t.includes('Lo más cerca: Sr. Pedro, 2 afiliados si se confirma su pedido (20 ene); Luz, 52 puntos y 2 afiliados (20 ene).') && !/Lo más cerca: [^.]*Beto/.test(t), 'los Empiece Ya cuentan solo los de su grupo: Beto, que está debajo de alguien con título, no', t.slice(800, 1500));
  ok(/Tu venta personal\s*✓ 669 de 251/.test(t) && t.includes('Con los 749 del P26, este período pide 251 para promediar 500.'), 'la venta personal se promedia con el período anterior', t.slice(1000, 1600));
  ok(/1\s*Tuyos\s*2\s*De tu grupo\s*4\s*En total/.test(t) && t.includes('En el P26 fueron 7.'), 'cuenta los afiliados nuevos suyos, de su grupo y en total', t.slice(1200, 1800));
  ok(t.includes('todavía no se ha leído'), 'avisa que el back office de este período no se ha leído');
  const cuadros = await page.locator('.cuadro').allInnerTexts();
  ok(/^2\s*a un paso de su Empiece Ya\s*6 ene: Beto\. 20 ene: Luz/.test(cuadros[0]), 'el primer cuadro dice quién está por terminar su Empiece Ya y cuándo', cuadros[0]);
  ok(/^1\s*a una venta de ascender\s*Sra\. Ana/.test(cuadros[1]) && /^1\s*pedido por resolver\s*1,148 puntos: Sr\. Pedro/.test(cuadros[3]), 'los otros dicen quién asciende y qué pedido hay que resolver', cuadros);
  const pide = async (antes, hoy) => page.evaluate(([a, h]) => { D.personas[D.yo].vol = [{ind: 26, ppv: h, gpv: h, tov: h}, {ind: 25, ppv: a, gpv: a, tov: a}]; pintar(); const o = [...document.querySelectorAll('.objetivo')].find(x => x.textContent.includes('Tu venta personal')); return o.innerText.replace(/\s+/g, ' '); }, [antes, hoy]);
  const p900 = await pide(900, 0), p400 = await pide(400, 0), p1100 = await pide(1100, 0);
  ok(p900.includes('0 de 100') && p900.includes('Te faltan 100') && p400.includes('0 de 500') && p400.includes('los 500 completos') && p1100.includes('✓ 0') && !p1100.includes('Te faltan'), 'si hizo 900 le faltan 100; si hizo 400, los 500 completos; con 1,100 ya está', [p900, p400, p1100]);
  await page.evaluate(() => { D.personas[D.yo].vol = [{ind: 26, ppv: 669, gpv: 669, tov: 669, todo: {ppv: 669, gpv: 1817, tov: 1817}}, {ind: 25, ppv: 749, gpv: 7188, tov: 7188}]; pintar(); }); t = await txt(page);
  ok(!t.includes('más de puntos') && t.includes('Ya pasaron 2 días de oficina: conviene preguntar el lunes 4 de enero.') , 'pasada la primera semana no ofrece el 15 %, y de una afiliación sin código dice cuándo preguntar', t.slice(1500, 2600));
  ok(['Se puede perder', 'Se cierra el 6 de enero', 'Sigue abierto después'].every((x, i, xs) => t.includes(x) && (!i || t.indexOf(x) > t.indexOf(xs[i - 1]))), 'ordena en: se puede perder, se cierra y sigue abierto');
  ok(t.includes('Si sale: completa los puntos de su Empiece Ya (nivel I) y la Sra. Ana asciende a Desarrollador de Equipo.'), 'el pedido observado dice qué depende de él');
  ok(t.includes('Afiliados sin código') && t.includes('Iris Prueba') && t.includes('Por desactivarse') && t.includes('Norma Salas') && t.includes('Norma Vega') && t.includes('Ya tiene 64 de los 250 que pide en 13 períodos.'), 'junta en una tarjeta lo que se repite y distingue a dos personas con el mismo nombre', t.slice(900, 2200));
  ok(t.includes('Se le dice a Rosa'), 'dice con quién hablar cuando a esa persona no se le escribe');
  ok(t.includes('Asciende si se confirma el pedido del Sr. Pedro (1,148).'), 'a quien asciende con lo pendiente le dice con qué pedido');
  ok(t.includes('Conserva su cargo con 1,600 puntos de grupo (mínimo 50 suyos).') && t.includes('Le escribiste el 30 dic'), 'muestra el cargo en riesgo y el último mensaje');
  ok(!/undefined|NaN|null|\[object/.test(t), 'no se escapa ningún dato vacío', (t.match(/.{30}(undefined|NaN|null|\[object).{30}/) || [])[0]);
  ok(await sinDesborde(page), 'nada se sale de la pantalla en un celular de 360'); await foto(page, '01-actuar');

  /* ---------- las otras pestañas ---------- */
  for (const [v, dice] of [
    ['empiece', ['Cierra el 6 de enero', 'Cierra el 20 de enero', 'Faltan 52 puntos en ventas personales y 2 afiliados para el nivel I.', 'Si se confirma lo pendiente, le faltan 2 afiliados.', '1 persona en cero', 'de la Sra. Ana']],
    ['premios', ['Solo cuenta este período.', 'Suma 2 períodos:', 'Dura 3 períodos:', 'Te faltan 623 puntos en ventas personales y 3 afiliados.', 'P26: 600 · P1: 500', 'Ya cumplió en el P1. Le falta repetirlo en el P2.', '1 persona no participa', 'Ver quién está por ascender']],
    ['ascensos', ['Le faltan 1,020 puntos de grupo.', 'P26: 2,480 · P1: 0', 'Es su tercer período sin calificar', 'Tus grupos calificados', '0 de 4 en este período.', 'En el P26 te pagaron como Líder']],
    ['pedidos', ['Por resolver · 1,148', 'En camino · 669', '669 *', 'Puntos estimados', 'Vendiste tú', 'Afiliados del período · 4', 'Falta su código: todavía no suma.', 'Se afilió con la Sra. Ana, en tu grupo. Ya tiene código.', 'Se afilió con Rosa, en otro grupo.']],
    ['codigos', ['Con código activo', 'P1 · 6 de enero', '3 personas', 'le faltan 186', 'Tiene 64 de 250', '4 personas activas en su equipo', 'P2 · 20 de enero', 'Se pueden volver a afiliar', 'Falta saber quién los afilió', 'Sofia De Prueba Diez']]]) {
    await page.click('.subpestanas a[href="#' + v + '"]'); await page.waitForTimeout(80); t = await txt(page);
    const faltan = dice.filter(x => !t.includes(x));
    ok(!faltan.length && await page.locator('.subpestanas a[aria-current]').innerText() !== 'Actuar', 'la pestaña «' + v + '» dice lo suyo', faltan);
    ok(!/undefined|NaN|null|\[object/.test(t) && await sinDesborde(page), '«' + v + '» sin datos vacíos ni desborde', (t.match(/.{30}(undefined|NaN|null|\[object).{30}/) || [])[0]);
    await foto(page, '02-' + v);
  }

  /* ---------- mensaje ---------- */
  await page.click('.subpestanas a[href="#actuar"]');
  const mensaje = async p => { await page.evaluate(x => { location.hash = 'actuar/mensaje/' + x; }, p); await page.waitForSelector('#hoja textarea'); return (await page.locator('#hoja textarea').evaluateAll(xs => xs.map(x => x.value))); };
  let m = (await mensaje(LUZ)).join('\n');
  ok(/^Luz, buen[oa]s (días|tardes|noches) 🙌🏻\nSolo te faltan 52 puntos en ventas personales y 2 afiliados para ganar tu Empiece Ya: la ollita de 1\.5 litros y 24 bisturís! Con una botella filtrante ya tienes los puntos\. Aún estás a tiempo\./.test(m), 'el mensaje de Luz va de tú, con lo que falta, el premio y con qué producto llega', m);
  ok(m.endsWith('Vale la pena! Me avisas cualquier cosa Luz 🤝') && !m.includes('¡') && !m.includes('?') && !/PPV|GPV|\[|\|/.test(m), 'cierra como él: sin «¡», sin preguntas, sin siglas y sin marcas sueltas', m);
  m = (await mensaje(ANA)).join('\n---\n');
  ok(m.includes('Solo le falta 1 venta de Juego Gourmet o 2 ventas chicas para ascender a Desarrollador de Equipo!') && m.includes('pueden ser suyos o venir de las ventas del Sr. Pedro, Luz, y de las nuevas afiliadas que inscriba') && m.includes('Y si sale el pedido del Sr. Pedro, ya lo tiene.') && m.includes('Con el ascenso gana la Joyita de 1 litro.'), 'el de la Sra. Ana va de usted, con quiénes le suman, el pedido pendiente y el premio', m);
  ok(m.split('\n---\n').length === 2 && m.includes('Por cierto, le comento que Luz ya tiene 698 puntos') && m.includes('el Sr. Pedro tiene un pedido por confirmarse') && !/\b(te|tu|tienes|tuyos)\b/.test(m), 'lo de su gente va en otra burbuja y no se mezcla tú con usted', m);
  m = (await mensaje(ROSA)).join('\n---\n');
  ok(m.includes('mantienes tu cargo de Desarrollador de Equipo!') && m.includes('Beto ya tiene 993 puntos en ventas personales: solo le faltan 2 afiliados para ganar su Empiece Ya, y tiene hasta el 6 de enero.'), 'a Rosa se le dice lo suyo y lo de Beto', m);
  await foto(page, '03-mensaje');
  S.llamadas.length = 0; await page.locator('#hoja textarea').first().fill('Texto cambiado a mano'); await page.click('text=Ya se lo envié'); await page.waitForSelector('#hoja.oculto', {state: 'attached'});
  ok(S.llamadas.length === 1 && S.llamadas[0].fn === 'ci_avisar' && S.llamadas[0].a.p_persona === ROSA && S.llamadas[0].a.p_texto.startsWith('Texto cambiado a mano'), '«Ya se lo envié» anota a quién y lo que de verdad se mandó', S.llamadas);
  ok((await txt(page)).split('Le escribiste el 31 dic').length > 1, 'y en la tarjeta queda la fecha');

  /* ---------- persona, buscar ---------- */
  await page.locator('.quien', {hasText: 'Sra. Ana'}).first().click(); await page.waitForSelector('#hoja:not(.oculto)');
  t = await txt(page, '#hoja');
  ok(t.includes('Ana De Prueba Dos') && t.includes('900000002') && /P26\s*1,100\s*2,480/.test(t) && t.includes('Sus afiliados') && t.includes('Sr. Pedro'), 'la ficha trae celular, puntos por período y sus afiliados', t);
  ok(await page.getAttribute('#hoja a:has-text("WhatsApp")', 'href') === 'https://wa.me/51900000002', 'abre su WhatsApp con su número');
  await page.goBack(); await page.waitForTimeout(100); ok(await page.locator('#hoja').evaluate(x => x.classList.contains('oculto')), 'el botón de atrás del celular cierra la ficha');
  /* ---------- la ficha contesta lo que más le preguntan ---------- */
  const ficha = async p => { await page.evaluate(x => { location.hash = 'actuar/persona/' + x; }, p); await page.waitForTimeout(120); return txt(page, '#hoja'); };
  t = await ficha(LUZ);
  ok(t.includes('Listo para copiar, de tú.') && t.includes('En este periodo todavía no tienes puntos. En el pasado hiciste 698 puntos en ventas personales.') && t.includes('Para ganar tu Empiece Ya te faltan 52 puntos en ventas personales y 2 afiliados, hasta el 20 de enero (quedan 20 días). Con una botella filtrante ya tienes los puntos.'), 'contesta cuántos puntos tiene y qué le falta para su Empiece Ya, de tú', t.slice(0, 1500));
  ok(t.includes('Tu código está activo. Para mantenerlo necesitas 250 puntos en ventas personales hasta el 23 de junio de 2027.'), 'y hasta cuándo está activo su código', t.slice(700, 2000));
  await foto(page, '09-ficha');
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); await page.locator('#hoja .respuesta', {hasText: 'Empiece Ya'}).first().getByRole('button').click(); await page.waitForSelector('#hoja >> text=Copiado ✓');
  const copiado = await page.evaluate(() => navigator.clipboard.readText()); ok(copiado.startsWith('Para ganar tu Empiece Ya te faltan 52 puntos') && !/[\[\]|]/.test(copiado), 'con un toque queda copiada', copiado);
  t = await ficha(ANA); ok(t.includes('de usted') && t.includes('Sí, lo ganó el 2 de abril de 2025.') && t.includes('Para Desarrollador de Equipo le faltan 1,020 puntos de grupo, hasta el 6 de enero de 2027.'.replace(' de 2027', '')) && t.includes('Si se confirma lo pendiente, ya asciende.') && !/\b(tienes|te faltan|tuyos)\b/.test(t.split('Qué le falta')[0]), 'a quien ya ganó se lo dice con la fecha, y de usted', t.slice(0, 1800));
  t = await ficha(PEDRO); ok(t.includes('Su pedido (1,148 puntos) está observado: falta la respuesta de Créditos.') && t.includes('Con su pedido por confirmar ya lo mantiene.'), 'dice cómo va su pedido', t.slice(0, 1800));
  t = await ficha(DORA); ok(t.includes('Sin código desde diciembre de 2026') && t.includes('Su código ya venció. Sí puede volver a afiliarse, y entra como persona nueva. El Empiece Ya ya lo ganó el 10 de septiembre de 2025, así que correría por los concursos del periodo.'), 'a quien perdió su código le dice si puede volver y si corre por el Empiece Ya', t);
  t = await ficha(IRIS); ok(!/undefined|NaN|null|\[object/.test(t), 'la ficha de alguien sin movimiento tampoco trae datos vacíos', t);
  await page.evaluate(() => { location.hash = 'actuar'; }); await page.waitForSelector('#hoja.oculto', {state: 'attached'});
  await page.click('#btn-buscar'); await page.fill('#hoja input', 'dora'); t = await txt(page, '#hoja .filas'); ok(/Dora De Prueba Nueve\s*Sin código/.test(t), 'busca también a quien ya no tiene código', t);
  await page.fill('#hoja input', 'véga'); t = await txt(page, '#hoja .filas');
  ok(t.includes('Norma Segunda Vega Invento') && !t.includes('Salas'), 'busca sin importar tildes ni mayúsculas', t); await page.click('#hoja .cerrar');

  /* ---------- cambiar el estado de un pedido valida o quita los puntos ---------- */
  await page.click('text=Cambiar estado'); await page.waitForSelector('#hoja .opciones');
  ok(await page.locator('#hoja .opciones [aria-pressed=true]').innerText() === 'Observado', 'muestra en qué estado está'); await foto(page, '04-pedido');
  S.llamadas.length = 0; await page.fill('#hoja textarea', 'Lo confirmó Créditos'); await page.click('#hoja .opciones >> text=Entregado'); await page.waitForSelector('#hoja.oculto', {state: 'attached'}); await page.waitForTimeout(150);
  ok(S.llamadas[0].fn === 'ci_marcar_pedido' && S.llamadas[0].a.p_clave === 'O1' && S.llamadas[0].a.p_estado === 'entregado' && S.llamadas[0].a.p_nota === 'Lo confirmó Créditos' && S.llamadas[1].fn === 'ci_tablero', 'marca el pedido con su nota y vuelve a calcular', S.llamadas);
  t = await txt(page); ok(/Entregados\s*1,148/.test(t) && t.includes('✓ Asciende') && t.includes('Ya tiene el puntaje para Desarrollador de Equipo'), 'entregado: los puntos se validan y la Sra. Ana asciende');
  await page.click('.subpestanas a[href="#pedidos"]'); await page.locator('#vista .quien', {hasText: 'Pedro'}).first().click(); await page.click('#hoja .opciones >> text=Rechazado'); await page.waitForSelector('#hoja.oculto', {state: 'attached'}); await page.waitForTimeout(150);
  t = await txt(page); ok(t.includes('Se cayeron · 1,148'), 'rechazado: los puntos se quitan y el pedido queda en «Se cayeron»', t.slice(0, 600));
  S.estado = 'observado';

  /* ---------- un período cerrado ---------- */
  S.llamadas.length = 0; await page.selectOption('.reloj select', '25'); await page.waitForSelector('text=Cerró el 23 de diciembre');
  ok(S.llamadas[0].a.p_ind === 25, 'pide el período elegido', S.llamadas[0]);
  await page.click('.subpestanas a[href="#actuar"]'); await page.waitForSelector('text=Ganaron su Empiece Ya'); t = await txt(page);
  ok(t.includes('Resultado') && t.includes('✓ Igual que en el back office.') && t.includes('Ganaron su Empiece Ya') && /Rosa\s*Nivel I/.test(t) && /Ascendieron\s*Rosa\s*Desarrollador de Equipo/.test(t), 'un período cerrado muestra quién ganó, quién ascendió y que cuadra', t);
  ok(t.includes('Tu meta en el P26') && /8,816 de 20,000/.test(t) && t.includes('Faltaron 11,184.'), 'y cómo quedó su meta', t.slice(0, 900)); await foto(page, '05-cerrado');
  ok(!/undefined|NaN|null|\[object/.test(t) && await sinDesborde(page), 'sin datos vacíos ni desborde');
  S.modo = 'falla'; await page.click('text=Actualizar'); await page.waitForSelector('[role=alert]:visible'); t = await txt(page);
  ok(t.includes('Algo falló en la base') && t.includes('Ganaron su Empiece Ya'), 'si falla al actualizar, lo dice y deja a la vista lo que ya estaba'); S.modo = 'bien'; await ctx.close();

  /* ---------- lo que falta cargar, oscuro y pantalla ancha ---------- */
  const normal = tablero; S.estado = 'observado';
  ({ctx, page} = await abrir({oscuro: true}));
  await page.waitForSelector('.pestanas');
  await page.evaluate(() => { D.por_cargar = [{t: 'cierre', ind: 25}, {t: 'concursos', ind: 26}, {t: 'ventas', hasta: '2027-01-06'}]; pintar(); });
  t = await txt(page); ok(t.includes('Falta cargar') && t.includes('El cierre del P26') && t.includes('Los concursos del P1.'), 'avisa qué falta cargar para el período nuevo'); await foto(page, '06-oscuro');
  await page.evaluate(() => { D.por_cargar = []; D.periodo.desde = '2026-12-28'; D.oficina = {abierta: true, atiende: '2026-12-31'}; Object.assign(D.actuar.find(a => a.t === 'codigo').d, {of: 0}); D.actuar = D.actuar.filter(a => a.p !== '00000000-0000-4000-8000-000000000010'); pintar(); });
  t = await txt(page); ok(t.includes('Hasta el domingo 3 de enero cada venta suma 15 % más de puntos.') && t.includes('Lo ven en horario de oficina, de lunes a viernes de 9 a 6.'), 'en la primera semana del período recuerda el 15 %', t.slice(0, 600));
  ok((await page.evaluate(x => borrador(x).join(' '), LUZ)).includes('cada venta suma 15% más de puntos'), 'y también lo dice en los mensajes');
  await page.evaluate(() => { D.periodo.desde = '2026-12-24'; D.reglas.puntos_extra.push({pct: 20, desde: '2026-12-31', hasta: '2027-01-02'}); pintar(); }); t = await txt(page); ok(t.includes('Hasta el sábado 2 de enero cada venta suma 20 % más de puntos.'), 'un aviso adicional con fechas también se recuerda', t.slice(0, 600));
  await page.evaluate(() => { D.pedidos[0].e = 'rebotado'; delete D.pedidos[0].nota; pintar(); location.hash = 'pedidos'; }); await page.waitForTimeout(120); t = await txt(page); ok(t.includes('Por resolver · 1,148') && t.includes('Sale «ACH rehusó»: no suma hasta que lo despachen otra vez.'), 'lo que rehusó no suma y queda por resolver', t.slice(0, 700));
  await page.evaluate(() => { location.hash = 'codigos'; }); await page.waitForTimeout(120); await page.locator('.bloque', {hasText: 'P2 · 20 de enero'}).locator('summary').click(); t = await txt(page); ok(t.includes('le faltan 127') && t.includes('Revísala en el back office: por sus pedidos ya habría vencido, y sigue activa.'), 'avisa de quien hay que revisar en el back office', t); await foto(page, '10-codigos');
  await page.evaluate(() => { location.hash = 'actuar'; }); await page.waitForTimeout(120);
  await page.evaluate(() => { D.por_cargar = []; D.periodo.extra = true; D.periodo.quedan = -1; D.periodo.dia = 15; pintar(); });
  t = await txt(page); ok(t.includes('Últimas horas') && t.includes('todavía cuenta hasta el viernes 8 a las 11:00 a. m.') && t.includes('Se cierra el viernes 8 a las 11:00 a. m.'), 'entre el cierre y el corte real avisa que lo pendiente todavía cuenta', t.slice(0, 500));
  ok(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(14, 23, 32)', 'en modo oscuro usa su propia paleta'); await ctx.close();
  /* ---------- lo que dice el back office de cada pedido ---------- */
  ({ctx, page} = await abrir()); await page.waitForSelector('.pestanas');
  await page.evaluate(nidia => {
    const en = '2026-12-31T22:14:00-05:00', q = D.pedidos.find(x => x.k === 'O1'), r = D.pedidos.find(x => x.k === 'R2');
    D.lecturas.pedidos = {en, ind: 26, ppv: 669, gpv: 669, tov: 669, nuevos: 2};
    for (const x of [q, D.actuar.find(a => a.t === 'pedido').d]) { delete x.nota; x.bo = {t: 'CC Pendiente', en, nota: 'faltan los ingresos.'}; }
    r.bo = {t: 'Despachadas', en, desp: '2026-12-28'};
    D.pedidos.push({k: 'O3', n: 3, p: nidia, ind: 26, io: 26, f: '2026-12-29', pts: 1236, e: 'despachado', c: 'pendiente', cli: 'nidia de prueba siete', cre: true, pro: true, fu: 'backoffice', sos: [{t: 'ey', p: nidia, n: 1}], bo: {t: 'Despachadas', en, desp: '2026-12-30', falta: true}},
      {k: 'O4', n: 4, p: nidia, ind: 26, io: 26, f: '2026-12-31', pts: 736, e: 'evaluacion', c: 'pendiente', cli: 'otro de prueba', cre: false, fu: 'backoffice', bo: {t: 'Deposito Pendiente De Confirmar', en}});
    D.totales.pendiente += 1972; pintar(); }, NIDIA);
  t = await txt(page); ok(t.includes('✓ Igual que en el back office, leído el 31 dic, 10:14 p. m.') && !t.includes('m..'), 'en el período abierto dice si cuadra con el back office y a qué hora se leyó', t.slice(0, 900));
  ok(t.includes('Créditos: faltan los ingresos.'), 'el pedido observado trae lo que pidió Créditos');
  await page.click('.subpestanas a[href="#pedidos"]'); await page.waitForSelector('#vista >> text=Despachado, sin sumar'); t = await txt(page);
  ok(t.includes('Despachado, sin sumar') && t.includes('Salió el 30 de diciembre, pero el back office todavía no suma sus puntos.') && t.includes('Cuando sume: completa los puntos de su Empiece Ya (nivel I).') && t.indexOf('Despachado, sin sumar') < t.indexOf('En camino · 669'), 'lo despachado que el back office todavía no suma queda por confirmar y lo explica', t);
  ok(t.includes('El back office espera que se confirme el depósito. Lo ven en horario de oficina: vuelven el lunes 4 de enero.'), 'y dice cuando falta confirmar el depósito y cuándo lo ven');
  await page.locator('#vista .quien', {hasText: 'Cliente'}).first().click(); await page.waitForSelector('#hoja .opciones'); t = await txt(page, '#hoja');
  ok(/Despachado\s*28 de diciembre/.test(t) && t.includes('«Despachadas», leído el 31 dic, 10:14 p. m.') && !/undefined|NaN|null/.test(t), 'la ficha del pedido trae sus fechas', t); await foto(page, '08-back-office'); ok(await sinDesborde(page), 'sin desborde'); await page.click('#hoja .cerrar');
  await page.evaluate(() => { D.lecturas.pedidos.tov = 500; location.hash = 'actuar'; }); await page.waitForTimeout(120); t = await txt(page); ok(t.includes('El back office sumaba 500 cuando se leyó') && !t.includes('✓ Igual'), 'si no cuadra, no dice que cuadra'); await ctx.close();
  /* ---------- rankings, premios declarados y reportes ---------- */
  S.estado = 'observado'; S.llamadas.length = 0;
  ({ctx, page} = await abrir({hash: '#ranking'})); await page.waitForSelector('.puestos'); t = await txt(page);
  ok(/Ranking de ventas personales/.test(t) && /1\s*Tú\s*669/.test(t), 'el ranking de PPV incluye a Nelson', t.slice(0, 500));
  await page.click('.dosop .boton:nth-child(2)'); t = await txt(page); ok(/1\s*Tú\s*1,418\s*2\s*Sra\. Ana\s*1,100\s*3\s*Beto\s*993/.test(t) && t.includes('cómo va el TOP'), 'suma los dos últimos períodos y arma el texto para el grupo', t.slice(0, 900));
  ok(!/^\d+\. (Tú|Empresa)/m.test(await page.locator('.burbuja').innerText()), 'en el texto para el grupo no sale él');
  await page.click('.tresop .boton:nth-child(2)'); t = await txt(page); ok(t.includes('No sales tú') && !/\bTú\b/.test(await page.locator('.puestos').innerText()), 'en GPV no sale Nelson, porque suma a todos');
  await page.click('.tresop .boton:nth-child(3)'); await page.click('.dosop .boton:nth-child(1)'); t = await txt(page); ok(/1\s*Rosa\s*2\s*Iris [^\n]*\n/.test(t) && t.includes('también los que esperan su código'), 'el ranking de afiliados dice quiénes son', t.slice(0, 600)); ok(await sinDesborde(page), 'sin desborde'); await foto(page, '09-ranking');
  await page.click('.subpestanas a[href="#empiece"]'); await page.waitForSelector('#vista >> text=Aquí corre solo'); t = await txt(page); ok(t.includes('Aquí corre solo quien todavía no lo ganó') && t.includes('cargada hasta el P24 (25 de noviembre)'), 'Empiece Ya dice contra qué lista se compara');
  await page.click('.subpestanas a[href="#actuar"]'); await page.selectOption('select', '25'); await page.waitForSelector('.declarado'); t = await txt(page); ok(t.includes('Falta declarar'), 'lo ganado en un período cerrado dice si falta declararlo');
  S.llamadas.length = 0; await page.click('.declarado .boton'); await page.waitForSelector('text=Sí, declarar'); t = await page.locator('.declarado').innerText();
  ok(t.includes('¿Declaras para Rosa: Olla de prueba 1.5 L?') && S.llamadas.length === 1 && S.llamadas[0].a.p_ver === true && S.llamadas[0].a.p_persona === ROSA && S.llamadas[0].a.p_ind === 25 && S.llamadas[0].a.p_nivel === 1, 'antes de declarar muestra el premio exacto y pide confirmar', [t, S.llamadas]);
  await page.click('text=Sí, declarar'); await page.waitForSelector('text=Declarado el 31 dic'); ok(S.llamadas.length === 2 && S.llamadas[1].a.p_ver === false && !(await page.locator('.declarado .boton').count()), 'al confirmar queda declarado, una sola vez', S.llamadas);
  await page.evaluate(() => { V.premios = []; pintar(); }); S.sinCatalogo = true; await page.click('.declarado .boton'); await page.waitForSelector('.declarado [role=alert]'); ok((await page.locator('.declarado').innerText()).includes('decláralo desde Premios'), 'si el premio no está en el catálogo, lo dice'); S.sinCatalogo = false; await ctx.close();
  // reportes
  ({ctx, page} = await abrir({hash: '#reportes'})); await page.waitForSelector('text=Reporte de cierre P26'); t = await txt(page);
  ok(t.includes('Reporte parcial P1') && /Cierre del P1\s*Viernes 8 de enero, después de las 2 de la tarde/.test(t) && /Parcial del P2\s*Jueves 14 de enero, al mediodía/.test(t) || /Parcial del P1\s*Jueves 31 de diciembre, al mediodía/.test(t), 'lista los reportes y dice cuándo sale el siguiente', t);
  ok(await sinDesborde(page), 'sin desborde'); await foto(page, '10-reportes');
  await page.click('text=Reporte de cierre P26'); await page.waitForSelector('#rep-mensajes'); t = await txt(page, '#hoja');
  ok(t.includes('Del 10/12/2026 al 23/12/2026') && t.includes('TOV: 8,816 (en el P25, 7,340)') && ['Ranking TOV', 'Ranking PPV', 'Ranking GPV', 'Ranking de afiliados (3)', 'Empiece Ya logrados', 'Ganadores de concursos', 'Para Envíos y recojos', 'Nuevos afiliados', 'Lo primero en el P1', 'Empiece Ya en camino, P1', 'Por desactivarse en el P1', 'Para el grupo', 'Un mensaje para cada uno'].every(x => t.includes(x)), 'el de cierre trae las secciones que Nelson conoce', t.slice(0, 1200));
  ok(t.includes('BETO DE PRUEBA SEIS, 993') && /ROSA DE PRUEBA UNO \([^)]*\): nivel I\./.test(t) && t.includes('En Premios: falta declarar.') && /Faltan declarar:\s*- ROSA DE PRUEBA UNO/.test(t), 'con nombres completos, el ranking y lo que falta declarar', t.slice(600, 2600));
  ok(t.includes('por haber logrado el nivel I del Programa Empiece Ya!!!') && !/undefined|NaN|null|\[object/.test(t), 'arma las felicitaciones para el grupo, sin textos rotos');
  const M = await page.evaluate(() => mensajes(reps[7]).map(m => ({n: m.nombre, g: m.g, B: m.B})));
  const de = n => (M.find(m => m.n === n) || {B: ['(sin mensaje)']}).B.join('\n');
  ok(de('Rosa').includes('Felicitaciones por tu ascenso a Desarrollador de Equipo y por ganar tu Empiece Ya!') && !M.some(m => m.n === 'Beto') && !M.some(m => m.n === 'Tú'), 'felicita a quien ganó, y lo de Beto se le dice a Rosa', [M.map(m => m.n), de('Rosa')]);
  ok(M.length >= 5 && M.every(m => m.B.length && m.B.every(x => !/undefined|NaN|null|\[|\]|¡|\?/.test(x) && x.split(/\s+/).length <= 90)), 'ningún mensaje tiene preguntas, textos rotos ni burbujas largas', M.filter(m => m.B.some(x => /undefined|NaN|null|\[|\]|¡|\?/.test(x) || x.split(/\s+/).length > 90)));
  ok(M.every((m, i, xs) => !i || xs[i - 1].g <= m.g), 'primero los que tienen una meta a la vista');
  const F = await page.evaluate(([ana, dora]) => con(reps[7].datos.s, () => {
    const uno = borrador(ana, {reafiliar: textoReafiliar(ana)}).join('\n'), antes = D.reafiliar, de = (n, mas) => Object.assign({nombre: n, pat: ana}, mas);
    Object.assign(D.personas, {x1: de('MARIBEL LAURA PRUEBA UNO', {cel: '900000001'}), x2: de('MARIBEL SENY ENSAYO DOS', {cel: '900000002', ey: '2026-01-07'}), x3: de('DERLY BRYAN PRUEBA TRES')});
    D.reafiliar = ['x1', 'x2', 'x3'].map(p => ({p, pat: ana})); const tres = textoReafiliar(ana); D.personas[ana].mueve = false; const sin = textoReafiliar(ana); delete D.personas[ana].mueve;
    const gen = ['x1', 'x2', 'x3'].map(esM).concat([['JHONNY REBECA PRUEBA UNO', 0], ['ROCIO PRUEBA DOS', 0], ['ALFREDO PRUEBA DOS', 1], ['LUZ PILA PRUEBA', 0], ['HENRY PRUEBA DOS', 1]].map(([n, m]) => { D.personas.x4 = {nombre: n}; return esM('x4') === !!m; }));
    D.reafiliar = antes; ['x1', 'x2', 'x3', 'x4'].forEach(x => delete D.personas[x]); return {uno, tres, sin, gen, suyo: D.personas[dora].cel};
  }), [ANA, DORA]);
  ok(t.includes('Ya se pueden volver a afiliar (1)') && /comento que Dora( \(\d{9}\))? ya se puede volver a afiliar: (te|le) cuenta como nueva afiliada/.test(F.uno) && (!F.suyo || F.uno.includes('(' + F.suyo + ')')), 'dice quién ya se puede volver a afiliar, a quien la afilió y con su celular', F.uno);
  ok(F.tres.startsWith('Maribel Prueba (900000001), Derly y Maribel Ensayo (900000002) ya se pueden volver a afiliar: [te|le] cuentan como nuevos afiliados') && F.tres.includes('Maribel Prueba y Derly pueden correr por su Empiece Ya, y a Maribel Ensayo [motívala|motívela] a ganar ') && F.sin === '', 'distingue a las que se llaman igual y a quien ya ganó su Empiece Ya; a quien no mueve a su equipo no se le dice', F);
  ok(JSON.stringify(F.gen) === JSON.stringify([false, false, true, true, true, true, true, true]), 'concuerda «afiliado» o «afiliada» por el nombre cuando no está anotado', F.gen);
  const caja = page.locator('.bloque', {hasText: 'Luz'}).first(); await caja.locator('summary').click(); await caja.locator('textarea').first().fill('Hola Luz, cambiado a mano'); S.llamadas.length = 0;
  await caja.locator('text=Ya se lo envié').click(); await page.waitForSelector('.bloque.enviado'); ok(S.llamadas.length === 2 && S.llamadas[1].fn === 'me_borrador' && S.llamadas[1].a.p_borrador.startsWith('Luz, ') && S.llamadas[0].fn === 'me_enviar' && S.llamadas[0].a.p_persona === LUZ && S.llamadas[0].a.p_clave === 'reporte:cierre-25' && S.llamadas[0].a.p_tema === 'Reporte de cierre P26' && S.llamadas[0].a.p_texto.startsWith('Hola Luz, cambiado a mano'), 'al marcarlo anota a quién, de qué reporte y lo que se mandó, y guarda cómo estaba el borrador', S.llamadas);
  const n0 = Number((await page.locator('#rep-cuenta').innerText()).match(/de (\d+)\./)[1]), otra = page.locator('.bloque:not(.enviado)').first(); await otra.locator('summary').click(); await otra.locator('text=No va').last().click(); await page.waitForSelector('.bloque.no-va'); ok((await page.locator('#rep-cuenta').innerText()).startsWith('Enviados 1 de ' + (n0 - 1) + '.'), '«No va» lo saca de la cuenta', await page.locator('#rep-cuenta').innerText());
  await page.click('#hoja .cerrar'); await page.click('text=Reporte de cierre P26'); await page.waitForSelector('#rep-mensajes'); ok(await page.locator('.bloque.enviado').count() === 1 && await page.locator('.bloque.no-va').count() === 1, 'al volver, sigue marcado');
  await page.evaluate(() => document.getElementById('rep-mensajes').scrollIntoView()); const y0 = await page.evaluate(() => hoja.scrollTop); await page.evaluate(x => abrirHoja('persona', x), LUZ); await page.waitForSelector('#hoja >> text=Si te pregunta'); await page.click('#hoja .cerrar'); await page.waitForSelector('#rep-mensajes'); ok(y0 > 500 && Math.abs(await page.evaluate(() => hoja.scrollTop) - y0) < 60, 'al volver de una persona, el reporte sigue donde iba', y0); await page.click('#hoja .cerrar');
  await page.evaluate(() => { reps[7].datos.s.por_cargar = [{t: 'concursos', ind: 26}]; }); await page.click('text=Reporte de cierre P26'); await page.waitForSelector('#rep-mensajes'); t = await txt(page, '#hoja'); ok(t.includes('falta cargar los concursos del P1'), 'si faltan los concursos del período nuevo, avisa que los mensajes salen sin premios');
  S.llamadas.length = 0; await page.locator('#hoja .boton', {hasText: /^Actualizar$/}).click(); await page.waitForFunction(() => location.hash === '#reportes/reporte/8'); ok(S.llamadas[0].fn === 'ci_reporte_crear' && S.llamadas[0].a.p_tipo === 'cierre', '«Actualizar» hace otra vez el reporte con lo último', S.llamadas); await page.waitForSelector('#rep-mensajes'); await page.click('#hoja .cerrar'); await page.waitForSelector('text=Hacer un parcial ahora');
  S.llamadas.length = 0; await page.click('text=Hacer un parcial ahora'); await page.waitForSelector('#hoja >> text=Puntos hasta ahora'); t = await txt(page, '#hoja');
  ok(S.llamadas[0].fn === 'ci_reporte_crear' && S.llamadas[0].a.p_tipo === 'parcial', 'el parcial también se puede hacer en el momento');
  ok(t.includes('Reporte parcial P1') && /TOV: 669 de 20,000/.test(t) && t.includes('EMPRESA DE PRUEBA') === false && t.includes('NELSON PORTUGAL ROMAN: 669 / 669 / 669 (749 / 7,188') && /Órdenes/.test(t) && !/Ranking|Ganadores|concurso/i.test(t.split('Un mensaje para cada uno')[0]), 'el parcial trae los puntos por línea y las órdenes, sin rankings ni concursos', t.slice(0, 1500));
  ok(!/undefined|NaN|null|\[object/.test(t), 'sin textos rotos', (t.match(/.{0,80}(undefined|NaN|null|\[object).{0,60}/g) || []).slice(0, 4)); ok(await sinDesborde(page), 'sin desborde'); await foto(page, '11-parcial');
  const E = await page.evaluate(([ana, rosa, nidia]) => { const antes = deSuGente(ana).length; D.personas[ana].mueve = false; const sin = deSuGente(ana).length; delete D.personas[ana].mueve; return {antes, sin, rosa: deSuGente(rosa).join(' '), nidia: borrador(nidia).join(' '), largo: enBurbujas(('Una lista de premios:\n\n• ' + 'uno '.repeat(60) + '\n\n' + 'cierre '.repeat(40)).trim()).length}; }, [ANA, ROSA, NIDIA]);
  ok(E.antes > 0 && E.sin === 0, 'a quien no mueve a su equipo no se le habla de su gente', E); ok(E.rosa.includes('a tiempo de ganar su Empiece Ya') && E.nidia.includes('a tiempo de ganar su Empiece Ya!'), 'quien sigue en cero y está a tiempo también cuenta, para ella y para quien la afilió', E); ok(E.largo === 2, 'un mensaje largo se parte sin separar la lista de su título', E.largo); await ctx.close();
  ({ctx, page} = await abrir({ancho: 1100})); await page.waitForSelector('.pestanas'); ok(await sinDesborde(page), 'en la computadora tampoco se desborda'); await foto(page, '07-ancho'); await ctx.close();

  /* ---------- el motor de equipo ---------- */
  HOY.v = '2026-12-29'; S.estado = 'observado'; S.ahora = '2026-12-29T16:30:00Z'; S.llamadas.length = 0;
  ({ctx, page} = await abrir({hash: ''})); await page.waitForSelector('text=Cómo va tu equipo'); t = await txt(page);
  ok(await page.title() === 'Tablero · Motor de equipo' && (await page.locator('.pestanas a').allInnerTexts()).map(x => x.replace(/[\d\s]/g, '')).join() === 'Tablero,Enviar,Bandeja,Asistencia,Equipo,Período' && !await page.locator('.subpestanas').count(), 'abre en el tablero del motor, con sus seis secciones');
  ok(/De las 6 personas que van, en el P1/.test(t) && /Vendieron o afiliaron\s*3/.test(t) && /Solo vinieron\s*0/.test(t) && /Todavía nada\s*3/.test(t) && /0\s*vinieron a la oficina/.test(t), 'la conversión: quién tuvo resultados, quién solo vino y quién nada', t);
  ok(/En sus primeros 30 días \(2\)/.test(t) && /día 15 de 30/.test(t) && t.includes('2 / 5') && t.includes('Le faltan 3 para su botella.') && /P26\s+3\s+2\s+—/.test(t), 'los nuevos con sus clases y su Empiece Ya, y el período a período; lo que no se registraba sale con una raya, no con un cero', t);
  ok(!/undefined|NaN|null|\[object/.test(t) && await sinDesborde(page), 'sin textos rotos ni desborde'); await foto(page, '12-motor-tablero');
  const X = await page.evaluate(async () => { const out = []; for (const m of Motor.plan()) { const x = await Motor.armar(m); out.push({p: m.p, c: m.c, t: m.t, d: m.d, ev: m.ev ? m.ev.f : '', B: x.B.join('\n'), nota: x.nota || '', arch: (x.archivos || []).length}); } return out; }), dePlan = (p, t) => X.filter(x => x.p === p && (!t || x.t === t));
  ok(dePlan(ROSA, 'oficina')[0].ev === '2026-12-30' && dePlan(ROSA, 'oficina')[0].d === '2026-12-29' && dePlan(ROSA, 'zoom')[0].d === '2026-12-31', 'invita a Rosa al horario en que más viene, el día antes, y al Zoom el mismo jueves', dePlan(ROSA));
  ok(dePlan(ANA, 'oficina')[0].ev === '2027-01-01' && dePlan(ANA, 'oficina')[0].d === '2026-12-31' && dePlan(ANA, 'zoom')[0].d === '2026-12-30', 'a Ana, al horario elegido; como el jueves ya tiene mensaje, el Zoom va el miércoles', dePlan(ANA));
  ok(!dePlan(LUZ, 'oficina').length && !dePlan(OLGA, 'oficina').length && dePlan(LUZ, 'zoom').length === 1, 'fuera de Arequipa, o si no se sabe de dónde es, solo el Zoom');
  ok(![NIDIA, NORMA1, BETO, YO].some(p => X.some(x => x.p === p)), 'a quien está por decidir, en pausa o fuera no le sale nada');
  ok(dePlan(IRIS).map(x => x.c + x.d.slice(8)).join() === 'bv:129,bv:230,bv:331,bv:401,bv:502', 'la bienvenida sale una al día y mientras tanto nada más', dePlan(IRIS).map(x => x.c + ' ' + x.d));
  ok(new Set(X.map(x => x.p + x.d)).size === X.length && X.every(x => new Date(x.d + 'T12:00:00').getDay()), 'un mensaje por persona al día y ninguno en domingo');
  const suyo = X.filter(x => x.t !== 'bv' && x.t !== 'reporte');
  ok(suyo.length >= 8 && suyo.every(x => !/undefined|NaN|null|¡|\?|\|/.test(x.B) && !/\[(?!falta el enlace\])/.test(x.B)), 'las invitaciones salen sin preguntas ni textos rotos', suyo.filter(x => /undefined|NaN|null|¡|\?|\|/.test(x.B)));
  ok(/^Rosa, buen[oa]s (días|tardes|noches)\nQué bueno que viniste el miércoles! /.test(dePlan(ROSA, 'oficina')[0].B) && /mañana miércoles 30 a las 4:30pm/i.test(dePlan(ROSA, 'oficina')[0].B) && dePlan(ROSA, 'oficina')[0].B.includes('prepararemos un volteado de piña') && /te esperamos|nos vemos/i.test(dePlan(ROSA, 'oficina')[0].B), 'la invitación dice el día, la hora y qué haremos, y le reconoce que vino', dePlan(ROSA, 'oficina')[0].B);
  ok(/(La|la) esperamos|Nos vemos/.test(dePlan(ANA, 'oficina')[0].B) && /Me (confirma por favor|avisa cualquier cosa)/.test(dePlan(ANA, 'oficina')[0].B) && !/\b(te|tu|tus|ti)\b/i.test(dePlan(ANA, 'oficina')[0].B) && dePlan(ANA, 'oficina')[0].B.includes('puede venir con sus invitados'), 'a quien va de usted no se le mezcla el tú', dePlan(ANA, 'oficina')[0].B);
  const pe = dePlan(PEDRO, 'clases')[0]; ok(pe && pe.B.includes('Ya lleva 2 de 5 clases! Con 3 más y su test gana su botella de acero, tiene hasta el 14 de enero') && pe.B.includes('Lo esperamos') && /Empiece Ya|llega a 1,148 puntos/.test(pe.B), 'en sus primeros 30 días: clases, botella y cuánto le falta en su Empiece Ya', pe);
  const bv = dePlan(IRIS); ok(bv[0].B.includes('Tu código de asesor: 1234567') && bv[0].B.includes('botella de acero') && bv[0].arch === 1 && bv[2].nota.includes('la promoción 9 a S/ 5,000, que venció el 30 de noviembre'), 'la bienvenida es la misma del portal, con sus archivos, y avisa si la promoción ya venció', bv[2]);
  // enviar
  await page.click('.pestanas a[href="#enviar"]'); await page.waitForSelector('#me-hoy'); t = await txt(page);
  ok(t.includes('2 mensajes para hoy') && (await page.locator('.pestanas [data-cuenta=enviar]').innerText()) === '2' && /Miércoles 30 de diciembre: \d mensajes?/.test(t), 'dice cuántos tocan hoy y qué sigue', t); ok(await sinDesborde(page), 'sin desborde');
  await page.locator('.grupo', {hasText: 'A la oficina'}).first().locator('> summary').click(); const ro = page.locator('.bloque', {hasText: 'Rosa'}).first(); await ro.locator('summary').click(); await ro.locator('textarea').waitFor(); await foto(page, '13-motor-enviar');
  ok((await ro.innerText()).includes('Viene más los miércoles por la tarde'), 'explica por qué ese día'); S.llamadas.length = 0; await ro.locator('textarea').fill('Rosa, te espero mañana'); await ro.locator('text=Ya se lo envié').click(); await page.waitForSelector('.bloque.enviado');
  ok(S.llamadas[0].fn === 'me_enviar' && S.llamadas[0].a.p_clave === 'oficina:2026-12-28' && S.llamadas[0].a.p_evento === EV.mie && S.llamadas[0].a.p_tema === 'Invitación a la oficina' && S.llamadas[0].a.p_texto === 'Rosa, te espero mañana' && S.llamadas[1].fn === 'me_borrador', 'anota lo que de verdad se mandó y para qué actividad', S.llamadas);
  ok((await page.locator('#me-hoy').innerText()) === '1 mensaje para hoy' && (await page.locator('.pestanas [data-cuenta=enviar]').innerText()) === '1', 'la cuenta baja sola');
  S.llamadas.length = 0; await page.locator('.grupo', {hasText: 'Bienvenida'}).first().locator('> summary').click().catch(() => {}); const ir = page.locator('.bloque', {hasText: 'Iris'}).first(); if (!await ir.isVisible()) await page.locator('.grupo', {hasText: 'Bienvenida'}).first().locator('> summary').click(); await ir.locator('summary').click(); await ir.locator('text=Video de prueba').waitFor(); await ir.locator('text=No va').click(); await page.waitForSelector('.bloque.no-va');
  ok(S.llamadas.filter(x => x.fn === 'me_enviar').length === 1 && S.llamadas.find(x => x.fn === 'me_enviar').a.p_estado === 'no_va' && S.llamadas.find(x => x.fn === 'me_enviar').a.p_texto === null && S.llamadas.find(x => x.fn === 'me_enviar').a.p_paso === 'bv1', '«No va» lo salta sin anotar ningún texto', S.llamadas);
  await page.click('.pestanas a[href="#tablero"]'); await page.click('.pestanas a[href="#enviar"]'); await page.waitForSelector('text=Hoy ya enviaste 1 y marcaste 1 que no van'); await page.click('text=Hoy ya enviaste 1'); S.llamadas.length = 0; await page.locator('text=Deshacer').first().click(); await page.waitForTimeout(150); ok(S.llamadas[0].fn === 'me_enviar_deshacer', 'lo enviado se puede deshacer', S.llamadas); await ctx.close();
  // el aviso de clases queda hecho también en Bienvenida
  const dP = dePlan(PEDRO, 'clases')[0].d; HOY.v = dP; S.motor = Object.assign(motor(), {hoy: dP}); ({ctx, page} = await abrir({hash: '#enviar'})); await page.waitForSelector('#me-hoy'); const gc = page.locator('.grupo', {hasText: 'Pedro'}).first(), pc = page.locator('.bloque', {hasText: 'Pedro'}).first(); if (!await pc.isVisible()) await gc.locator('> summary').click(); await pc.locator('summary').click(); await pc.locator('textarea').first().waitFor(); S.llamadas.length = 0; await pc.locator('text=Ya se lo envié').click(); await page.waitForSelector('.bloque.enviado');
  const ec = S.llamadas.find(x => x.fn === 'me_enviar'); ok(ec && ec.a.p_tipo === 'clases' && ec.a.p_paso === 'quedan15', 'el aviso de clases queda hecho también en Bienvenida (ese día le tocaba «Quedan 15 días»), para que no lo repita', S.llamadas); delete S.motor; HOY.v = '2026-12-29'; await ctx.close();
  // bandeja
  S.llamadas.length = 0; ({ctx, page} = await abrir({hash: '#bandeja'})); await page.waitForSelector('text=Te toca decidir'); await page.locator('text=Ver los otros').first().click().catch(() => {}); t = await txt(page);
  ok(['El enlace del Zoom', 'Falta la asistencia.', '¿Cuánto demora el depósito de mi comisión?', 'Su ficha no dice su ciudad', 'sus mensajes salen de usted', 'Un trámite', 'El mensaje 3 ofrece la promoción 9', 'lista de prueba (mensaje 3)', 'Qué haremos en la semana', 'Afiliados nuevos (1)', 'La afilió Rosa.'].every(x => t.includes(x)), 'junta todo lo que espera una decisión', t); ok(!/undefined|NaN|null|\[object/.test(t) && await sinDesborde(page), 'sin textos rotos ni desborde'); await foto(page, '14-motor-bandeja');
  ok(t.includes('Demora unos 2 días desde que envías la factura'), 'a una pregunta conocida le pone la respuesta, en el trato de quien pregunta');
  const caso = x => page.locator('.item', {hasText: x}).first(); S.llamadas.length = 0;
  await caso('El enlace del Zoom').locator('input').fill('https://zoom.us/j/1'); await caso('El enlace del Zoom').locator('text=Guardar').click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('El enlace del Zoom')); ok(S.llamadas[0].fn === 'me_evento_guardar' && S.llamadas[0].a.p_id === EV.jue && S.llamadas[0].a.p.enlace === 'https://zoom.us/j/1', 'guarda el enlace del Zoom', S.llamadas);
  const Z = await page.evaluate(async () => { const xs = []; for (const m of Motor.plan().filter(m => m.t === 'zoom')) xs.push([m.ev.f, (await Motor.armar(m)).B.join(' ')]); return xs; }); ok(Z.length >= 4 && Z.every(z => z[1].includes('https://zoom.us/j/1')), 'y desde ahí sale en la invitación de todos', Z);
  S.llamadas.length = 0; await caso('Nidia').locator('text=Preguntarle a Rosa').click(); await caso('Nidia').locator('textarea').waitFor(); t = await caso('Nidia').locator('textarea').inputValue(); ok(/¿Nidia Prueba hará el negocio con nosotros\? Me confirmas porfa, para agregarla al grupo y enviarle su bienvenida/.test(t), 'le pregunta a quien la afilió', t);
  await caso('Nidia').locator('text=Ya se lo envié').click(); await page.waitForSelector('text=Ya le preguntaste a Rosa el 29 dic.'); ok(S.llamadas[0].a.p_persona === ROSA && S.llamadas[0].a.p_clave === 'asesora:2026-12-29', 'y queda anotado que ya le preguntó', S.llamadas);
  S.llamadas.length = 0; await caso('Nidia').locator('.elige >> text=Tú').click(); await caso('Nidia').locator('.boton.fuerte').click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('Afiliados nuevos')); ok(S.llamadas.map(x => x.fn).join() === 'me_ajustar,me_estado' && S.llamadas[0].a.p.trato === 'tú' && S.llamadas[1].a.p_estado === 'dentro' && await page.evaluate(x => Motor.va(x) && Motor.plan().some(m => m.p === x && m.c === 'bv:1'), NIDIA), 'al decir que entra, le toca su bienvenida', S.llamadas);
  S.llamadas.length = 0; await caso('Un trámite').locator('text=Ya vuelve').click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('Un trámite')); ok(S.llamadas[0].fn === 'me_estado' && S.llamadas[0].a.p_persona === NORMA1 && S.llamadas[0].a.p_estado === 'dentro', 'quien estaba en pausa puede volver', S.llamadas);
  S.llamadas.length = 0; await caso('demora el depósito').locator('textarea').fill('Unos 2 días'); await caso('demora el depósito').locator('text=Resuelta').click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('demora el depósito')); ok(S.llamadas[0].fn === 'me_resolver' && S.llamadas[0].a.p_respuesta === 'Unos 2 días' && S.llamadas[0].a.p_pregunta.startsWith('¿Cuánto demora'), 'la respuesta nueva queda guardada', S.llamadas);
  await page.fill('input[type=search]', 'timbre'); t = await txt(page); ok(t.includes('Hasta las 6pm, toca el timbre'), 'busca entre las respuestas'); await page.fill('input[type=search]', 'zzz'); S.llamadas.length = 0; await page.click('text=Anotar esta pregunta'); await page.waitForTimeout(150); ok(S.llamadas[0].fn === 'me_preguntar' && S.llamadas[0].a.p_texto === 'zzz', 'lo que no está se anota', S.llamadas);
  // asistencia
  S.llamadas.length = 0; await page.click('.pestanas a[href="#asistencia"]'); await page.waitForSelector('text=Esta semana'); t = await txt(page); ok(t.includes('Desayuno de líderes') && t.includes('La próxima') && await sinDesborde(page), 'la semana y la que sigue', t); await foto(page, '15-motor-asistencia');
  await page.locator('text=Tomar asistencia').first().click(); await page.waitForSelector('#hoja >> text=Marca quién vino'); await page.locator('#hoja .asiste', {hasText: 'Pedro'}).click(); await page.waitForSelector('#hoja >> text=Vino 1 persona'); t = await txt(page, '#hoja');
  ok(S.llamadas[0].fn === 'me_asistio' && S.llamadas[0].a.p_evento === EV.mar && S.llamadas[0].a.p_persona === PEDRO && S.llamadas[0].a.p_presente === true && t.includes('3 de 5 clases') && !t.includes('\nLuz'), 'marca quién vino y le suma la clase al nuevo; en la oficina no lista a quien solo va por Zoom', [S.llamadas, t]); await foto(page, '16-motor-tomar');
  await page.fill('#hoja input[placeholder="Agregar a alguien más"]', 'dora'); ok((await txt(page, '#hoja')).includes('Dora'), 'puede agregar a alguien que no está en el motor'); await page.click('#hoja >> text=Listo, ya la tomé'); await page.waitForSelector('#hoja.oculto', {state: 'attached'}); ok(S.llamadas.some(x => x.fn === 'me_evento_tomado') && !(await txt(page)).includes('Tomar asistencia') && (await txt(page)).includes('Vino 1'), 'y la actividad queda lista');
  // equipo y ficha
  await page.click('.pestanas a[href="#equipo"]'); await page.waitForSelector('text=A la oficina y al Zoom'); t = await txt(page); ok(t.includes('Viene más los miércoles por la tarde') && t.includes('Solo al Zoom (1)') && t.includes('Fuera (1)') && await sinDesborde(page), 'quiénes van, quiénes no y por qué', t); await foto(page, '17-motor-equipo');
  await page.fill('input[type=search]', 'beto'); ok(/Beto\s*Fuera/.test(await txt(page)), 'busca a cualquiera de la red y dice si va'); S.llamadas.length = 0;
  await page.evaluate(x => abrirHoja('persona', x), ROSA); await page.waitForSelector('#hoja >> text=En el motor'); await page.locator('#hoja .ajusta', {hasText: 'En qué horario'}).locator('select').selectOption('2m'); await page.waitForTimeout(150); ok(S.llamadas[0].fn === 'me_ajustar' && S.llamadas[0].a.p.horario === '2m' && (await txt(page, '#hoja')).includes('A la oficina los martes por la mañana'), 'el horario se puede elegir a mano', S.llamadas); await foto(page, '18-motor-ficha');
  S.llamadas.length = 0; await page.click('#hoja >> text=Sacar del motor'); await page.fill('#hoja input[aria-label="Qué pasó"]', 'No le gustó'); await page.click('#hoja >> text=Mala experiencia'); await page.waitForSelector('#hoja >> text=En pausa: mala experiencia'); ok(S.llamadas[0].fn === 'me_estado' && S.llamadas[0].a.p_estado === 'pausa' && S.llamadas[0].a.p_motivo === 'mala_experiencia' && S.llamadas[0].a.p_detalle === 'No le gustó' && S.llamadas[0].a.p_revisar === '2027-01-28' && !await page.evaluate(x => Motor.plan().some(m => m.p === x), ROSA), 'con una mala experiencia queda en pausa, y se vuelve a preguntar en un mes', S.llamadas); await ctx.close();
  // en los reportes solo salen quienes van, y a quien está en pausa no se la nombra
  S.motor = motor(); S.motor.personas[LUZ].e = 'pausa'; HOY.v = '2026-12-31'; S.motor.hoy = '2026-12-31'; ({ctx, page} = await abrir({hash: '#reportes/reporte/7'})); await page.waitForSelector('#rep-mensajes'); await page.waitForFunction(() => Motor.listo && document.querySelector('#hoja').innerText.includes('No van en el motor')); t = await txt(page, '#hoja');
  ok(/No van en el motor \(\d\)/.test(t) && !await page.locator('.bloque', {hasText: 'Luz'}).count() && !await page.evaluate(x => con(reps[7].datos.s, () => deSuGente(x)).join(' '), ANA).then(x => x.includes('Luz')), 'en los reportes, quien no va queda aparte y no se la nombra en el mensaje de quien la afilió'); await ctx.close();
  // fuera de Arequipa, actividad cancelada y si el motor no carga
  S.motor = motor(); HOY.v = '2026-12-29'; S.motor.lugar[IRIS] = ['zoom', 'Puno']; S.motor.eventos.find(e => e.id === EV.mie).activo = false; S.motor.envios = [{id: 1, p: ROSA, c: 'oficina:2026-12-28', t: 'oficina', ev: EV.mie, e: 'enviado', en: '2026-12-28T15:00:00Z'}];
  ({ctx, page} = await abrir({hash: '#enviar'})); await page.waitForSelector('#me-hoy'); const W = await page.evaluate(async ([a, b]) => { const de = async f => { const m = Motor.plan().find(f); return m ? (await Motor.armar(m)).B.join('\n') : ''; }; return [await de(m => m.p === a && m.c === 'bv:1'), await de(m => m.p === b && m.t === 'cambio')]; }, [IRIS, ROSA]);
  ok(!/oficina|botella/i.test(W[0]) && W[0].includes('por Zoom'), 'a quien no es de Arequipa la bienvenida no le ofrece la oficina ni la botella', W[0]); ok(/Mañana miércoles 30 no tendremos el taller de cocina, te esperamos /.test(W[1]) && W[1].includes('Disculpa por el cambio'), 'si se cancela una actividad, avisa a quien ya invitó', W[1]); await ctx.close();
  S.motor = null; await (async () => { const antes = S.modo; ({ctx, page} = await abrir({hash: '#tablero'})); await page.waitForSelector('text=Cómo va tu equipo'); await ctx.close(); S.modo = antes; })();
  for (const o of [{ancho: 1100}, {ancho: 360, oscuro: true}]) for (const v of ['tablero', 'enviar', 'bandeja', 'asistencia', 'equipo']) { ({ctx, page} = await abrir(Object.assign({hash: '#' + v}, o))); await page.waitForSelector('#vista .seccion, #vista .campo'); await page.waitForTimeout(120); const bien = await sinDesborde(page); if (!bien) ok(false, v + ' se desborda', o); if (o.oscuro) await foto(page, '19-oscuro-' + v); else await foto(page, '20-ancho-' + v); await ctx.close(); }
  ok(true, 'el motor se ve bien en la computadora y en modo oscuro');

  /* ---------- facturas y declaraciones ---------- */
  HOY.v = '2027-01-11'; S.ahora = '2027-01-11T16:30:00Z'; const lunes11 = () => Object.assign(motor(), {hoy: '2027-01-11', lunes: '2027-01-11', eventos: [], nuevos: {}, bandeja: [], bienvenida: {}}); S.motor = lunes11(); S.fact = conFacturas(); S.llamadas.length = 0;
  const planF = () => page.evaluate(async () => { const out = []; for (const m of Motor.plan().filter(m => m.de)) { const x = await Motor.armar(m); out.push({p: m.p, c: m.c, t: m.t, que: m.que, d: m.d, B: x.B.join('\n///\n'), nota: x.nota, arch: (x.archivos || []).map(a => a.nombre).join()}); } return out; });
  ({ctx, page} = await abrir({hash: '#tablero'})); await page.waitForSelector('text=Facturas y declaraciones'); t = await txt(page);
  ok(/S\/ 1,380\s*por cobrar\s*4 personas tienen su comisión sin facturar/.test(t) && /2\s*por facturar nosotros\s*Luz/.test(t) && /2\s*declaran diciembre\s*La primera vence el lunes 18 de enero/.test(t), 'el tablero dice cuánto falta cobrar, qué nos toca facturar y quiénes declaran', t.slice(0, 1600)); await foto(page, '21-facturas-tablero');
  let Y = await planF(); const deF = (p, c) => Y.filter(x => x.p === p && (!c || x.c.startsWith(c)));
  ok(/^Buen[oa]s (días|tardes|noches) Rosa! Te recuerdo tu comisión pendiente: S\/ 600\.00 \+ IGV de la semana 1, solo falta la factura para que la cobres\.\n\nLa descripción para tu factura es:\nPago de comisiones semana 1\/2027 wv08 - fr\n\nSi deseas que la facturemos nosotros, me avisas/.test(deF(ROSA, 'factura:2027-01-11')[0].B), 'a quien ya facturó antes y sigue pendiente, la semana siguiente le sale un recordatorio con su descripción', deF(ROSA));
  const fa = deF(ANA, 'factura:')[0]; ok(/^Buen[oa]s (días|tardes|noches) estimada Sra\. Ana! Felicitaciones por su primera comisión: S\/ 80\.00 \+ IGV\.\n\nPara cobrarla, le paso un video con los pasos para sacar su RUC/.test(fa.B) && fa.B.includes('o si desea se la facturamos nosotros') && !/la semana|Pago de comisiones/.test(fa.B.split('///')[0]) && fa.arch === 'Video del RUC' && fa.nota.includes('menos de S/ 100'), 'a quien nunca ha facturado, el monto y el video del RUC, sin la descripción; y a Nelson le avisa si es muy poco', fa);
  ok(/\/\/\/\nY le recuerdo también la comisión del Sr\. Pedro: S\/ 500\.00 \+ IGV, solo falta su RUC para poder cobrarla/.test(fa.B) && !deF(PEDRO, 'factura').length && !/\b(te|tu|tus|ti|contigo)\b/i.test(fa.B), 'lo de otra persona va en el mensaje de quien la ayuda, en otra burbuja y sin mezclar el tú', fa.B);
  const fo = deF(OLGA, 'ruc:')[0]; ok(fo && fo.d === '2027-01-11' && fo.B.includes('ya tiene su RUC!') && fo.B.includes('Descripción: Pago de comisiones semana 52/2026 wv08 - fo\nMonto sin IGV: S/ 200.00\nCliente: Rena Ware del Perú, RUC 20000000001') && fo.B.includes('a facturas@prueba.com') && fo.arch === 'Video de facturar', 'apenas saca su RUC le toca el segundo mensaje, con todo para facturar', deF(OLGA));
  ok(!deF(LUZ, 'factura').length && !deF(LUZ, 'emitida').length && !deF(BETO).length && !deF(DORA).length, 'a quien le facturamos nosotros no le sale nada hasta emitirla, ni a quien no va en el motor', Y.map(x => x.p + x.c));
  const dr = deF(ROSA, 'declara:2026-12')[0], dl = deF(LUZ, 'declara:2026-12')[0]; ok(dr && dr.d <= '2027-01-15' && dr.d !== deF(ROSA, 'factura')[0].d && dr.B.includes('tu declaración de diciembre vence el lunes 18 de enero') && dr.B.includes('Coordina con tu contador') && dr.B.includes('el IGV, que es el 18%'), 'la declaración sale una semana antes de su fecha, otro día que el recordatorio', deF(ROSA)); ok(dl && dl.B.includes('Si en diciembre no facturaste, igual se presenta, en cero') && dl.B.includes('Coordina con el contador'), 'si ese mes no facturó, se lo dice de otra manera', dl);
  ok(new Set(Y.map(x => x.p + x.d)).size === Y.length && Y.every(x => !/undefined|NaN|null|¡|\?|\||\[/.test(x.B)), 'uno por persona al día, sin preguntas ni textos rotos', Y.filter(x => /undefined|NaN|null|¡|\?|\||\[/.test(x.B)));
  // la bandeja y lo que facturamos nosotros
  await page.click('.pestanas a[href="#bandeja"]'); await page.waitForSelector('.item >> text=Por facturar nosotros'); await page.locator('text=Ver los otros').first().click().catch(() => {}); t = await txt(page); ok((await page.locator('.item').first().innerText()).includes('Por facturar nosotros') && /Luz\s*Semanas 52 y 1\s*S\/ 800\.50/.test(t) && t.includes('Declaración de diciembre') && t.includes('Le falta a 2 personas.') && t.includes('Comisiones de quienes no están en el motor') && /Facturas \(1\)/.test(t) && /Declaraciones \(2\)/.test(t) && await sinDesborde(page), 'la bandeja dice primero qué nos toca facturar, y avisa de las declaraciones', t.slice(0, 1800)); await foto(page, '22-facturas-bandeja');
  await page.locator('.item a.boton', {hasText: 'Facturar'}).first().click(); await page.waitForSelector('text=Por facturar nosotros (1)'); t = await txt(page); ok(t.includes('RUC 10000000001 → Rena Ware del Perú, RUC 20000000001') && t.includes('IGV S/ 126.00 · total S/ 826.00 · detracción S/ 82.60 (comisión mercantil, 10%)') && t.includes('IGV S/ 18.09 · total S/ 118.59') && await page.title() === 'Facturas · Motor de equipo' && (await page.locator('.pestanas [aria-current]').innerText()).startsWith('Bandeja') && await sinDesborde(page), 'trae todo lo que se copia para emitirla', t.slice(0, 1500)); await foto(page, '23-facturas');
  const em = page.locator('.por-emitir').first(); S.llamadas.length = 0; await em.locator('[type=text]').fill('hola'); await em.locator('text=Ya la emití').click(); await em.locator('text=Escribe el número como sale en la factura').waitFor(); ok(true, 'si el número no es de factura, lo dice ahí mismo');
  S.llamadas.length = 0; await em.locator('[type=text]').fill('12'); await em.locator('text=Ya la emití').click(); await page.waitForSelector('text=Ya facturadas: falta avisarles'); const lu = page.locator('.bloque', {hasText: 'La facturamos el 11 ene'}).first(); await lu.locator('textarea').waitFor(); ok(S.llamadas[0].fn === 'me_factura_emitida' && S.llamadas[0].a.p_ids.join() === 'fl' && S.llamadas[0].a.p_fecha === '2027-01-11' && S.llamadas[0].a.p_numero === '12', 'anota la fecha y el número', S.llamadas);
  ok(/^Buen[oa]s (días|tardes|noches) Luz! Felicitaciones, tu comisión fue de S\/ 700\.00 \+ IGV\. Ya lo facturamos: entre el miércoles 13 y viernes 15 deben depositarte\.\n\nRecuerda separar el 18%/.test(await lu.locator('textarea').inputValue()), 'y abre su mensaje, con los días en que le pagan', await lu.locator('textarea').inputValue()); await foto(page, '24-facturas-emitida');
  S.llamadas.length = 0; await lu.locator('text=Ya se lo envié').click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('falta avisarles')); ok(S.llamadas[0].fn === 'me_enviar_datos' && S.llamadas[0].a.p_clave === 'emitida:2027-01-11' && S.llamadas[0].a.p_tema === 'Ya la facturamos' && S.llamadas[0].a.p_datos.x.join() === 'fl', 'queda anotado de qué factura se le avisó', S.llamadas);
  await page.locator('.por-emitir').first().locator('text=Ya la emití').click(); await page.waitForSelector('text=Ya facturadas: falta avisarles'); Y = await page.evaluate(x => Motor.plan().filter(m => m.p === x && m.que === 'emitida').map(m => m.c), LUZ); ok(Y.join() === 'emitida:2027-01-11:2', 'si ese mismo día se emite otra, también se le avisa', Y);
  // a quién más escribirle
  t = await txt(page); ok(/A quién más escribirle \(1\)/.test(t) && /Beto De Prueba Seis\s*S\/ 300\.00\s*Semana 50 · nunca ha facturado · de Rosa/.test(t), 'los que no van en el motor salen aparte, con su monto', t.slice(-900)); S.llamadas.length = 0; await page.locator('#elegir button', {hasText: 'Escribirle'}).click(); const be = page.locator('.bloque', {hasText: 'Beto'}).first(); await be.locator('textarea').waitFor(); ok(S.llamadas[0].fn === 'me_facturacion_guardar' && S.llamadas[0].a.p_persona === BETO && S.llamadas[0].a.p.escribir === true && /Felicitaciones por tu primera comisión: S\/ 300\.00/.test(await be.locator('textarea').inputValue()), 'al elegirlo se abre su mensaje', S.llamadas);
  S.llamadas.length = 0; await be.locator('text=Ya se lo envié').click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('A quién más escribirle')); ok(S.llamadas[0].fn === 'me_enviar_datos' && S.llamadas[0].a.p_datos.f.fb === 'primera' && S.llamadas[0].a.p_clave === 'factura:2027-01-11', 'y desde ahí se le recuerda como a los demás', S.llamadas);
  // «¿Cambió algo?»
  await page.click('.pestanas a[href="#enviar"]'); await page.waitForSelector('#me-hoy'); await page.locator('.seccion > .grupo', {hasText: 'Comisiones por facturar'}).first().evaluate(x => { x.open = true; }); const an = page.locator('.bloque', {hasText: 'Sra. Ana'}).first(); await an.locator('> summary').click(); await an.locator('textarea').first().waitFor(); await an.locator('.cambios > summary').click(); S.llamadas.length = 0; await an.locator('.de-quien').first().locator('text=Ya tiene su RUC').click(); await page.waitForFunction(x => Motor.plan().some(m => m.c === 'ruc:' + x), ANA); ok(S.llamadas[0].a.p_persona === ANA && S.llamadas[0].a.p.ruc_en === '2027-01-11', 'cuando avisa que ya tiene su RUC, le toca cómo facturar', S.llamadas);
  await page.evaluate(() => { location.hash = '#facturas'; }); await page.waitForSelector('text=Les toca facturar'); const rr = page.locator('.seccion .bloque', {hasText: 'Rosa'}).first(); ok((await rr.innerText()).replace(/\s+/g, ' ') === 'Rosa Semana 1 · le escribiste el 4 ene S/ 600.00', 'la lista dice cuánto, de qué semana y cuándo se le avisó', await rr.innerText()); await rr.locator('> summary').click(); await rr.locator('.cambios > summary').click(); await rr.locator('text=Ya emitió la de la semana 1').click(); S.llamadas.length = 0; await rr.locator('text=No sé qué día').click(); await page.waitForFunction(x => !Motor.plan().some(m => m.p === x && m.que === 'pide'), ROSA); ok(S.llamadas[0].a.p.dijo === true, 'si dice que ya facturó y no se sabe qué día, se espera el cuadro siguiente', S.llamadas);
  // declaraciones
  await page.click('.pestanas a[href="#bandeja"]'); await page.click('.subpestanas a[href="#declaraciones"]'); await page.waitForSelector('text=Vence del 18 al 25 de enero'); t = await txt(page); ok(/Lunes 18 de enero\s*Faltan 7 días\s*1/.test(t) && /Miércoles 20 de enero\s*Faltan 9 días\s*1/.test(t) && t.includes('No están en el motor (2)') && /Declaración anual de 2026 \(4\)/.test(t) && await sinDesborde(page), 'las declaraciones salen por fecha, y la anual para todo el que facturó', t); await foto(page, '25-declaraciones');
  S.llamadas.length = 0; await page.locator('.fila', {hasText: 'Rosa'}).first().locator('text=Ya declaró').click(); await page.waitForSelector('text=Ya declararon (1)'); ok(S.llamadas[0].fn === 'me_declaro' && S.llamadas[0].a.p_persona === ROSA && S.llamadas[0].a.p_tipo === 'mensual' && S.llamadas[0].a.p_anio === 2026 && S.llamadas[0].a.p_mes === 12 && !await page.evaluate(x => Motor.plan().some(m => m.p === x && m.que === 'mensual'), ROSA), 'al marcarla ya no le sale el recordatorio', S.llamadas);
  await page.click('text=Ya declararon (1)'); S.llamadas.length = 0; await page.locator('text=Quitar').first().click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('Ya declararon')); ok(S.llamadas[0].a.p_si === false, 'y se puede quitar', S.llamadas);
  // la ficha
  await page.evaluate(x => abrirHoja('persona', x), ROSA); await page.waitForSelector('#hoja >> text=Sus facturas'); S.llamadas.length = 0; await page.locator('#hoja .ajusta', {hasText: 'La factura'}).locator('select').selectOption('nosotros'); await page.waitForSelector('#hoja >> text=Le facturan ustedes.'); ok(S.llamadas[0].fn === 'me_facturacion_guardar' && S.llamadas[0].a.p.emite === 'nosotros' && await page.evaluate(x => Motor.cuentas().bandeja > 0 && !Motor.plan().some(m => m.p === x && m.que === 'pide'), ROSA), 'en la ficha se decide quién hace su factura', S.llamadas); await foto(page, '26-facturas-ficha'); await ctx.close();
  // sin el cuadro nuevo no se sabe quién ya facturó
  S.motor = lunes11(); S.fact = conFacturas(); S.fact.cuadro = {n: 53, hasta: '2026-12-30', en: '2027-01-02T15:00:00Z'}; S.fact.siguen = [[DORA, 'sg1', '24/26', 250, '2026-12-10', 'E001-4']]; ({ctx, page} = await abrir({hash: '#bandeja'})); await page.waitForSelector('text=Falta el cuadro de la semana 2');
  const sg = page.locator('.item', {hasText: 'Emitidas y sin pagar'}); ok(/Dora[^]*Semana 24, E001-4, emitida el 10 dic[^]*S\/ 250\.00[^]*siguen en el cuadro de la semana 1/.test(await sg.innerText()), 'avisa si una ya emitida sigue pendiente para Rena Ware', await sg.innerText()); S.llamadas.length = 0; await sg.locator('text=Ya las pagaron').click(); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('Emitidas y sin pagar')); ok(S.llamadas[0].fn === 'me_factura_pagada' && S.llamadas[0].a.p_ids.join() === 'sg1', 'y se quita cuando ya la pagaron', S.llamadas); Y = await planF(); ok(!deF(ROSA, 'factura').length && deF(ANA, 'factura').length === 1 && (await txt(page)).includes('1 recordatorio espera por eso'), 'sin el cuadro nuevo, a quien ya factura no se le recuerda todavía', Y.map(x => x.c));
  S.llamadas.length = 0; await page.click('text=Que salgan igual'); await page.waitForFunction(() => !document.querySelector('#vista').innerText.includes('Falta el cuadro')); Y = await planF(); ok(S.llamadas[0].fn === 'me_visto' && S.llamadas[0].a.p_clave === 'igual:53' && deF(ROSA, 'factura')[0].B.includes('Si ya la emitiste, me avisas para anotarlo'), 'si Nelson quiere, salen igual y lo dicen de otra manera', deF(ROSA)); await ctx.close();
  // la anual es para todo el que facturó, aunque ya no esté; y en diciembre se dice la fecha límite
  HOY.v = '2027-03-02'; S.motor = Object.assign(lunes11(), {hoy: '2027-03-02', lunes: '2027-03-01'}); S.fact = conFacturas(); S.fact.p[DORA].s = {baja: '2026-07-01'}; ({ctx, page} = await abrir({hash: '#enviar'})); await page.waitForSelector('#me-hoy'); Y = await planF(); const ad = deF(DORA, 'anual:2026')[0];
  ok(ad && ad.B.includes('como ese año facturó, le toca presentarla, aunque ya no esté facturando. Su fecha es el lunes 29 de marzo.') && !deF(DORA, 'declara').length, 'la anual le llega también a quien dio de baja su RUC y no está en el motor', ad); await ctx.close();
  HOY.v = '2026-12-29'; S.motor = motor(); S.fact = facturas({[ANA]: {d: '1', f: [fac('fa', '50/26', 300)]}}, {cuadro: {n: 52, hasta: '2026-12-23', en: '2026-12-24T15:00:00Z'}}); ({ctx, page} = await abrir({hash: '#enviar'})); await page.waitForSelector('#me-hoy'); Y = await planF(); ok(deF(ANA, 'factura')[0].B.includes('Es importante hacerlo antes del 31 de diciembre, porque Rena Ware no paga comisiones de años anteriores.'), 'en diciembre dice hasta cuándo', Y); await ctx.close();
  // si Facturación no responde, el motor sigue
  S.sinFacturas = true; S.fact = null; ({ctx, page} = await abrir({hash: '#enviar'})); await page.waitForSelector('#me-hoy'); ok((await txt(page)).includes('mensajes para hoy'), 'si las facturas no cargan, el motor sigue igual'); await page.click('.pestanas a[href="#bandeja"]'); await page.click('.subpestanas a[href="#facturas"]'); await page.waitForSelector('text=No se pudo leer Facturación'); S.sinFacturas = false; await page.click('text=Reintentar'); await page.waitForSelector('text=Hoy no hay ninguna.'); ok(true, 'y en Facturas lo dice y se puede reintentar'); await ctx.close();
  HOY.v = '2027-01-11'; for (const o of [{ancho: 1100}, {ancho: 360, oscuro: true}]) for (const v of ['bandeja', 'facturas', 'declaraciones', 'tablero']) { S.motor = lunes11(); S.fact = conFacturas(); ({ctx, page} = await abrir(Object.assign({hash: '#' + v}, o))); await page.waitForSelector('#vista .seccion'); await page.waitForTimeout(120); if (!await sinDesborde(page)) ok(false, v + ' se desborda', o); await foto(page, (o.oscuro ? '27-oscuro-' : '28-ancho-') + v); await ctx.close(); }
  ok(true, 'las facturas se ven bien en la computadora y en modo oscuro'); S.motor = S.fact = null;

  const raras = [...S.usadas].filter(x => !PERMITIDAS.includes(x));
  ok(!raras.length, 'solo usa sus funciones, nunca las tablas', raras);
  ok(!errores.length, 'sin errores de JavaScript', errores);
  await browser.close(); srv.close();
  console.log('\n' + (fallas ? fallas + ' de ' + total + ' fallaron' : total + ' comprobaciones, todas bien'));
  process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

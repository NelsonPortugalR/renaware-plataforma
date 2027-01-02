/* Motor de equipo: quién va, qué se le escribe cada semana, quién vino y qué toca decidir.
   Se carga antes que la página y usa sus piezas (h, rpc, nom, borrador, mensajes…) con los datos de me_datos().
   Los textos son borradores con la forma de hablar de Nelson: [a|b] es «tú» o «usted». */
'use strict';
const Motor = (() => {
const K_M = 'rw_cierre_motor', LINK_TEST = 'https://renaware-plataforma.nelson1614.workers.dev/test/', HORARIO = '../asesores/#horario';
const TIPOS = {cambio: 'Cambió el horario', bv: 'Bienvenida', factura: 'Comisiones por facturar', declara: 'Declaraciones', clases: 'Clases y botella', oficina: 'A la oficina', zoom: 'Al Zoom', reporte: 'Su reporte', asesora: 'Consulta a su asesora'};
const ORDEN = Object.keys(TIPOS), DE_TIPO = {cambio: 'por el cambio de horario', bv: 'de bienvenida', factura: 'por su comisión', declara: 'por su declaración', clases: 'de clases y botella', oficina: 'a la oficina', zoom: 'al Zoom', reporte: 'con su reporte', asesora: 'a su asesora'};
const MOTIVOS = {no_hace_negocio: 'No hace el negocio', solo_premio: 'Entró solo por el premio', pidio_salir: 'Pidió salir', mala_experiencia: 'Mala experiencia', otra_persona: 'Lo suyo se ve con otra persona'};
const FRANJAS = [['2m', 'Martes por la mañana'], ['3m', 'Miércoles por la mañana'], ['3t', 'Miércoles por la tarde'], ['4m', 'Jueves por la mañana'], ['5m', 'Viernes por la mañana'], ['5t', 'Viernes por la tarde']];
/* Cómo se nombra cada actividad en la invitación y cuando se cancela */
const QUE = [[/desayuno/i, 'tenemos desayuno y capacitación', 'el desayuno y la capacitación'], [/taller de cocina/i, 'tenemos taller de cocina y entrenamiento en productos', 'el taller de cocina'], [/charla/i, 'tenemos la charla de la oportunidad', 'la charla de la oportunidad'],
  [/lanzamiento/i, 'es el lanzamiento del nuevo concurso', 'el lanzamiento del nuevo concurso'], [/campo/i, 'salimos a campo', 'la salida a campo'], [/m[oó]dulo/i, 'estaremos en módulos', 'los módulos']];
let M = null, falla = '', pidiendo = false, reglas = null, pideReglas = null, pideRep = {}, memo = null, filtro = '', buscado = '';

/* ---------- fechas y horas ---------- */
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const mas = (f, n) => { const d = dia(f); d.setDate(d.getDate() + n); return iso(d); };
const sem = f => dia(f).getDay();
const lunesDe = f => mas(f, -((sem(f) + 6) % 7));
const enLima = t => new Date(t).toLocaleDateString('en-CA', {timeZone: 'America/Lima'});
const min = t => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
const horaMsg = t => { const [a, b] = t.split(':').map(Number); return (a % 12 || 12) + (b ? ':' + String(b).padStart(2, '0') : '') + (a < 12 ? 'am' : 'pm'); };          // como la escribe él: 9:30am
const horaUi = t => { const [a, b] = t.split(':').map(Number); return (a % 12 || 12) + ':' + String(b).padStart(2, '0') + (a < 12 ? ' a. m.' : ' p. m.'); };
const diaUi = f => DIAS[sem(f)] + ' ' + dia(f).getDate();
const aLas = t => (/^1(:|[ap])/.test(horaMsg(t)) ? 'a la ' : 'a las ') + horaMsg(t);
const cuandoEs = f => { const n = entre(M.hoy, f); return n <= 0 ? 'hoy ' + DIAS[sem(f)] : n === 1 ? 'mañana ' + diaUi(f) : 'el ' + diaUi(f); };
const faltanMin = e => entre(M.hoy, e.f) * 1440 + min(e.h) - min(M.ahora);
const franjaDe = e => sem(e.f) + (e.h < '13:00' ? 'm' : 't');
const franjaTxt = k => 'los ' + DIAS[k[0]] + (k[0] === '6' || k[0] === '0' ? 's' : '') + ' por la ' + (k[1] === 'm' ? 'mañana' : 'tarde');
const semanaTxt = l => { const a = dia(l), b = dia(mas(l, 6)), m = x => MESES[x.getMonth()].slice(0, 3); return a.getDate() + (a.getMonth() === b.getMonth() ? '' : ' ' + m(a)) + ' al ' + b.getDate() + ' ' + m(b); };

/* ---------- la gente ---------- */
const me = id => M.personas[id] || null;
const dentro = id => { const x = me(id); return !!x && x.e === 'dentro' && !!D.personas[id] && !suyos(id); };
const van = () => Object.keys(M.personas).filter(dentro).sort((a, b) => nom(a).localeCompare(nom(b)));
const conFicha = id => { const p = D.personas[id] || {}; return !!(p.trato && p.llaman); };
const vivo = id => { const c = (D.personas[id] || {}).c; return !c || c.v >= D.ind; };
const donde = id => (me(id) || {}).d || (M.lugar[id] ? M.lugar[id][0] : 'oficina');                     // null: no se sabe de dónde es
const ciudad = id => (M.lugar[id] ? M.lugar[id][1] : 'Arequipa') || '';
const nuevo = id => { const n = M.nuevos[id]; return n ? Object.assign({dia: entre(n.ini, M.hoy) + 1}, n) : null; };
const enSus30 = n => !!n && M.hoy <= n.vence;
const visitas = id => (M.asis[id] || []).filter(a => a[4] !== 'z');
const porDecidir = () => Object.keys(D.personas).filter(id => !me(id) && !suyos(id) && vivo(id) && (M.nuevos[id] && M.nuevos[id].sec !== false || conFicha(id))).sort((a, b) => ((M.nuevos[b] || {}).ini || '').localeCompare((M.nuevos[a] || {}).ini || ''));
const deTu = id => (D.personas[id] || {}).trato === 'tú';
const lo = id => esM(id) ? 'lo' : 'la';
/* En qué horario viene más (últimos 120 días) o el que Nelson eligió */
function franja(id){
  const x = me(id) || {}, n = {};
  if (x.h) return {k: x.h, por: 'elegido'};
  visitas(id).forEach(a => { const k = franjaDe({f: a[0], h: a[1]}); n[k] = (n[k] || 0) + 1; });      // vienen de la más reciente a la más antigua: en un empate gana la última
  const k = Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  return k ? {k, por: 'historial', n: n[k]} : null;
}

/* ---------- la agenda ---------- */
const evento = id => M.eventos.find(e => e.id === id);
const deLaSemana = (l, zoom) => M.eventos.filter(e => e.activo && (e.modo === 'zoom') === !!zoom && lunesDe(e.f) === l).sort((a, b) => (a.f + a.h < b.f + b.h ? -1 : 1));
const zoomDe = l => deLaSemana(l, true).find(e => sem(e.f) === M.cfg.zoom.dia && e.h === M.cfg.zoom.hora);
const enlaceAntes = e => (M.eventos.filter(x => x.enlace && x.id !== e.id && x.t === e.t && x.h === e.h && sem(x.f) === sem(e.f) && x.f < e.f).sort((a, b) => a.f < b.f ? 1 : -1)[0] || {}).enlace || '';     // el último que se usó en ese Zoom: puede cambiar de una semana a otra, así que solo se propone
const FUERA = /campo|m[oó]dulo/i;                                                                                // campo y módulos no son en la oficina, aunque todavía no digan dónde
const enOficinaE = e => e.lugar ? /oficina|cayma 628/i.test(e.lugar) : !FUERA.test(e.t);
const queHay = e => (QUE.find(([r]) => r.test(e.t)) || [0, 'tenemos ' + minus(e.t)])[1];
const elEvento = e => e.modo === 'zoom' ? 'el Zoom' : (QUE.find(([r]) => r.test(e.t)) || [0, 0, minus(e.t)])[2];
const numero = id => Number(id.replace(/\D/g, '').slice(-7) || 0);
/* Uno por semana: el del horario en que más viene; a quien todavía no tiene historial, le va rotando */
function eventoPara(id, l){
  const todos = deLaSemana(l), ks = [...new Set(todos.map(franjaDe))], fr = franja(id);
  if (!ks.length) return null;
  const giro = (numero(id) + Math.max(0, Math.round(entre(lunesDe(M.cfg.desde), l) / 7))) % ks.length, orden = (fr ? [fr.k] : []).concat(ks.slice(giro), ks.slice(0, giro));
  return todos.filter(e => faltanMin(e) > 120).sort((a, b) => orden.indexOf(franjaDe(a)) - orden.indexOf(franjaDe(b)) || (a.f + a.h < b.f + b.h ? -1 : 1))[0] || null;
}
const porTomar = () => M.eventos.filter(e => e.activo && e.modo !== 'zoom' && e.f >= M.cfg.desde && faltanMin(e) < -60 && !e.tomada && !e.n).sort((a, b) => a.f + a.h < b.f + b.h ? -1 : 1);

/* ---------- el reporte de la semana ---------- */
const claveRep = r => 'reporte:' + r.tipo + '-' + r.ind;
/* El último que sirve: el parcial del período abierto o el cierre del anterior, hasta 5 días después de hecho */
function repVigente(){
  const L = V || D;
  if (R == null) { if (!pideRep.lista) { pideRep.lista = true; rpc('ci_reportes').then(x => { R = x || []; repinta(); }).catch(() => { R = []; }); } return null; }
  const xs = R.filter(r => r.ind === L.actual - (r.tipo === 'cierre' ? 1 : 0) && entre(enLima(r.en), M.hoy) <= 5).sort((a, b) => b.ind - a.ind || (a.en < b.en ? 1 : -1)), r = xs[0];
  if (!r) return null;
  if (r.tipo === 'parcial') return Object.assign({}, r, {datos: {t: L}});                                   // con lo último del tablero, no con la foto del jueves
  if (reps[r.id]) return reps[r.id];
  if (!pideRep[r.id]) { pideRep[r.id] = true; rpc('ci_reportes', {p_id: r.id}).then(x => { if (x) { reps[r.id] = x; repinta(); } }).catch(() => {}); }
  return null;
}
function delReporte(){                                                                                       // los mensajes, una sola vez por cada versión del tablero
  const r = repVigente();
  if (!r) return null;
  if (!memo || memo.id !== r.id || memo.d !== D) memo = {id: r.id, d: D, r, xs: new Map(mensajes(r).map(m => [m.id, m]))};
  return memo;
}
/* ¿Ya recibió ese reporte? También cuenta lo que salió por «Mensaje» o por el aviso de inicio de período */
function reporteEnviado(rep, id){
  if (!M) return null;
  const desde = rep.tipo === 'cierre' ? rep.leido || rep.en : rep.en;
  return M.envios.some(v => v.p === id && v.c === claveRep(rep) && v.e === 'enviado') || M.temas.some(t => t[0] === id && (t[1] === tituloRep(rep) && t[2] >= mas(enLima(rep.en), -1) || /^(Inicio del per|Seguimiento)/.test(t[1]) && new Date(t[2]) >= new Date(desde)));
}

/* ---------- el plan: qué le toca a cada quien y qué día ---------- */
/* Un mensaje por persona al día y ninguno en domingo. Cada semana: la invitación a la oficina el día antes, el Zoom ese mismo jueves (o el miércoles) y el reporte.
   Mientras le llega la bienvenida, nada más. Lo que ya salió o no va no vuelve a salir. Las comisiones y las declaraciones las pone Facturas (facturas.js),
   también para quien no está en el motor y Nelson eligió. */
function plan(){
  const hoy = M.hoy, out = [], rep = delReporte(), temas = new Map(), envios = new Map();
  M.temas.forEach(t => temas.set(t[0], (temas.get(t[0]) || []).concat([t])));
  M.envios.forEach(v => envios.set(v.p, (envios.get(v.p) || []).concat([v])));
  for (const id of new Set(van().concat(Facturas.chats()))) {
    const va = dentro(id), ts = temas.get(id) || [], es = envios.get(id) || [], usados = new Set(ts.map(t => enLima(t[2]))), hecho = c => es.some(v => v.c === c), n = va ? nuevo(id) : null, x = me(id) || {}, casa = donde(id);
    const pon = (m, dias, igual) => { const ds = dias.filter(d => d >= hoy && d >= M.cfg.desde && sem(d)), d = ds.find(y => !usados.has(y)) || (igual ? ds[0] : null); if (d) { usados.add(d); out.push(Object.assign({p: id, d}, m)); } return !!d; }, cobros = f => Facturas.poner(f, id, pon, es);
    cobros('pronto');
    if (!va) { cobros('declara'); cobros('pide'); continue; }
    es.filter(v => v.e === 'enviado' && v.ev).forEach(v => { const e = evento(v.ev), c = 'cambio:' + v.ev; if (e && !e.activo && faltanMin(e) > 0 && !hecho(c)) pon({c, t: 'cambio', ev: e}, [hoy], true); });
    // la bienvenida: un mensaje al día hasta completar los 5. Se empieza hasta su día 10
    if (enSus30(n) && x.bv !== false && n.estado !== 'sin_seguimiento') {
      const faltan = [1, 2, 3, 4, 5].filter(k => !n.pasos['bv' + k] && !hecho('bv:' + k));
      if (faltan.length && (faltan.length < 5 || n.dia <= 10)) { faltan.forEach(k => pon({c: 'bv:' + k, t: 'bv', k, paso: 'bv' + k}, Array.from({length: 12}, (_, i) => mas(hoy, i)))); cobros('declara'); continue; }
    }
    const t = (n || {}).test || {}, cerca = [0, 1, 2, 3, 4, 5].map(i => mas(hoy, i));
    if (n && n.estado === 'logro' && !n.botella) {
      if (n.ey) { if (!hecho('test') && !n.pasos.botella && !n.pasos.botella_ey) pon({c: 'test', t: 'clases', que: 'premio', paso: 'botella_ey'}, cerca, true); }
      else if (t.e === 'habilitado' && !hecho('test') && !n.pasos.botella) pon({c: 'test', t: 'clases', que: 'test', paso: 'botella'}, cerca, true);
      else if (t.e === 'habilitado' && t.hasta && entre(hoy, t.hasta) <= 5 && !hecho('test:2') && !n.pasos.test_recordar) pon({c: 'test:2', t: 'clases', que: 'test2', paso: 'test_recordar'}, cerca, true);
      else if (t.e === 'aprobado' && !hecho('botella') && !n.pasos.recoger) pon({c: 'botella', t: 'clases', que: 'botella', paso: 'recoger'}, cerca, true);
    }
    for (const l of [M.lunes, mas(M.lunes, 7)]) {
      const e = casa === 'oficina' && !hecho('oficina:' + l) ? eventoPara(id, l) : null, z = zoomDe(l), clase = e && e.asis && enSus30(n) && n.estado === 'en_curso' && alcanza(n);
      if (e) pon({c: 'oficina:' + l, t: clase ? 'clases' : 'oficina', que: clase ? 'clase' : '', ev: e}, [mas(e.f, sem(e.f) === 1 ? -2 : -1), e.f], true);
      if (z && !hecho('zoom:' + l) && faltanMin(z) > 30) pon({c: 'zoom:' + l, t: 'zoom', ev: z}, [z.f, mas(z.f, -1)], true);
    }
    cobros('declara'); cobros('pide');
    if (rep && rep.xs.has(id) && !hecho(claveRep(rep.r)) && !reporteEnviado(rep.r, id)) {                 // uno por semana, y desde el día siguiente (el de cierre, desde esa misma tarde)
      const en = enLima(rep.r.en), ya = ts.filter(y => /^(Reporte|Inicio del per|Seguimiento)/.test(y[1])).map(y => lunesDe(enLima(y[2]))), ds = [0, 1, 2, 3, 4, 5].map(i => mas(en, i)).filter((d, i) => (i || rep.r.tipo === 'cierre') && !ya.includes(lunesDe(d)));
      pon({c: claveRep(rep.r), t: 'reporte', rep: rep.r}, ds, ds.filter(d => d >= hoy).length === 1);
    }
  }
  const tope = mas(hoy, 6);
  return out.filter(m => m.d <= tope).sort((a, b) => a.d.localeCompare(b.d) || ORDEN.indexOf(a.t) - ORDEN.indexOf(b.t) || (a.ev ? a.ev.f + a.ev.h : '').localeCompare(b.ev ? b.ev.f + b.ev.h : '') || (a.o || 0) - (b.o || 0) || (a.k || 0) - (b.k || 0) || nom(a.p).localeCompare(nom(b.p)));
}
/* ¿Todavía le alcanzan los días para sus 5 clases? Son unas 3 por semana */
const alcanza = n => 5 - n.clases <= Math.max(M.eventos.filter(e => e.activo && e.asis && e.f <= n.vence && faltanMin(e) > 0).length, Math.floor((entre(M.hoy, n.vence) + 1) * 3 / 7));

/* ---------- los textos ---------- */
const FINAL = ['[Me confirmas porfa|Me confirma por favor] 💪🏼', '[Me avisas|Me avisa] cualquier cosa 🙌🏻', '[Me confirmas porfa|Me confirma por favor] 🥳🥳'];
function saluda(id){                                       // su saludo de siempre, sin el emoticón: va al final
  const p = D.personas[id] || {}, g = esM(id) ? 'o' : 'a', s = p.saludo || 'Estimad' + g + ' ' + (p.llaman || titulo((p.nombre || '').split(/\s+/)[0])) + ', buenos días';
  return s.replace(/buenos días/i, x => x[0] === 'B' ? mayus(saludoDeHora()) : saludoDeHora()).replace(/[\s\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]+$/u, '');
}
function motivo(id, f){                                    // para qué le sirve venir: lo que está por lograr, si todavía le alcanza el plazo ese día
  const a = metaDe(id);
  if (!a || (a.hasta || D.periodo.hasta) < f) return '';
  if (a.t === 'premio') return 'cómo [ganas|gana] ' + elPremio((contest(a.d.c) || {}).corto || 'premio');
  if (a.t === 'ey' && a.d.n > 1) return 'cómo [logras|logra] el nivel ' + ROMANO[a.d.n] + ' de [tu|su] Empiece Ya';
  return {ey: 'cómo [completas tu|completa su] Empiece Ya', ascenso: 'cómo [logras tu|logra su] ascenso', gracia: 'cómo [calificas|califica] este periodo', cargo: 'cómo [calificas|califica] este periodo', lider: 'cómo crece [tu|su] equipo', desactivar: 'cómo [mantienes tu|mantiene su] código', viaje: 'cómo [avanzas|avanza] hacia [tu|su] viaje'}[a.t] || '';
}
const notaDe = e => { const t = e.nota ? minus(e.nota.trim().replace(/[.\s]+$/, '')) : ''; return t ? ', ' + (e.modo === 'zoom' && !/^\S+[aei]mos\b/.test(t) ? 'veremos ' : '') + t : ''; };      // «prepararemos…», «veremos cómo…»
const lugarTxt = e => enOficinaE(e) ? 'en la oficina' : e.lugar ? 'en ' + e.lugar.replace(/^en /i, '') : '';
const enLugar = e => lugarTxt(e) && ' ' + lugarTxt(e);
const invitados = e => /charla/i.test(e.t) ? ', [puedes|puede] venir con [tus|sus] invitados' : '';
const vino = id => { const v = visitas(id)[0], d = v && entre(v[0], M.hoy); return v && d > 0 && d <= 8 ? 'Qué bueno que [viniste|vino] el ' + DIAS[sem(v[0])] + '! ' : ''; };
function aLaOficina(m){
  const id = m.p, e = m.ev, c = cuandoEs(e.f), v = (numero(id) + dia(e.f).getDate()) % 3, te = '[te|' + lo(id) + '] esperamos', mo = motivo(id, e.f);
  const t = [mayus(c) + ' ' + aLas(e.h) + ' ' + queHay(e) + enLugar(e) + notaDe(e) + invitados(e) + ', ' + te + (mo ? ', así vemos ' + mo : ''),
    '[Te|' + mayus(lo(id)) + '] esperamos ' + c + ' ' + aLas(e.h) + enLugar(e) + ', ' + queHay(e) + notaDe(e) + invitados(e) + (mo ? ', y de paso vemos ' + mo : ''),
    'Nos vemos ' + c + ' ' + aLas(e.h) + enLugar(e) + ', ' + queHay(e) + notaDe(e) + invitados(e) + (mo ? ', así vemos ' + mo : '')][v];
  return [saluda(id) + '\n' + vino(id) + t + '\n\n' + FINAL[v]];
}
/* Cuánto lleva y cuánto le falta en su Empiece Ya */
function avanceEy(id){
  const a = enEy(id);
  if (!a) return '';
  const lleva = lista([a.d.ppv ? mil(a.d.ppv) + ' puntos' : '', a.d.af ? plural(a.d.af, 'afiliado', 'afiliados') : '']), t = textoEy(id, a);
  return lleva && a.d.n === 1 && !porConfirmar(id) ? 'En [tu|su] Empiece Ya [llevas|lleva] ' + lleva + '. ' + t.replace(' para ganar [tu|su] Empiece Ya: ', ' para ganar ') : t;
}
function aSuClase(m){
  const id = m.p, e = m.ev, n = nuevo(id), f = 5 - n.clases, ey = avanceEy(id), te = '[Te|' + mayus(lo(id)) + '] esperamos ';
  const otras = deLaSemana(lunesDe(e.f)).filter(x => x.asis && x.id !== e.id && x.f <= n.vence && faltanMin(x) > 120 && x.f + x.h > e.f + e.h).slice(0, 2).map(x => 'el ' + diaUi(x.f) + ' ' + aLas(x.h) + (enOficinaE(x) ? '' : enLugar(x)));
  const cuenta = !n.clases ? 'Con 5 clases hasta el ' + fecha(n.vence) + ' y [tu|su] test [ganas tu|gana su] botella de acero!' : 'Ya [llevas|lleva] ' + n.clases + ' de 5 clases! ' + (f <= 2 ? 'Solo [te|le] ' + (f === 1 ? 'falta 1' : 'faltan 2') + ' y [tu|su] test para ganar' : 'Con ' + f + ' más y [tu|su] test [ganas|gana]') + ' [tu|su] botella de acero, [tienes|tiene] hasta el ' + fecha(n.vence);
  const B = [saluda(id) + '\n' + cuenta + '\n\n' + te + cuandoEs(e.f) + ' ' + aLas(e.h) + enLugar(e) + ', ' + queHay(e) + notaDe(e) + (otras.length ? (otras.length > 1 ? '. También cuentan ' : '. También cuenta ') + lista(otras) : '')];
  if (ey) B.push(ey + '\n\nVale la pena! [Me avisas|Me avisa] cualquier cosa 💪🏼'); else B[0] += '\n\n' + FINAL[0];
  return B;
}
function alZoom(m){
  const id = m.p, e = m.ev, c = cuandoEs(e.f), url = e.enlace || '[falta el enlace]', n = nuevo(id), ey = enSus30(n) && donde(id) === 'zoom' ? avanceEy(id) : '';
  const t = numero(id) % 2 ? '[Te|' + mayus(lo(id)) + '] esperamos ' + c + ' ' + aLas(e.h) + ' en nuestro Zoom' + notaDe(e) + ', es por aquí: ' + url + '\n\n[Me avisas|Me avisa] cualquier cosa 🙌🏻' : mayus(c) + ' ' + aLas(e.h) + ' tenemos capacitación por Zoom' + notaDe(e) + ', [te|le] dejo el enlace: ' + url + '\n\nNos vemos ahí 🙌🏻';
  return [saluda(id) + '\n' + t].concat(ey ? [ey + '\n\nVale la pena! 💪🏼'] : []);
}
function deSuTest(m){
  const id = m.p, t = (nuevo(id) || {}).test || {}, q = t.hasta ? entre(M.hoy, t.hasta) : 0, entra = '[Entras con tu|Entra con su] DNI aquí: ' + LINK_TEST;
  return [saluda(id) + '\n' + {
    premio: 'Felicitaciones, ya [completaste tus|completó sus] 5 clases!! 🥳🥳\n\nY como ya [ganaste tu|ganó su] Empiece Ya, [tu|su] botella de acero viene junto con [tu|su] premio 🙌🏻',
    test: 'Felicitaciones, ya [completaste tus|completó sus] 5 clases!! 🥳🥳\n\nAhora solo falta [tu|su] test para ganar [tu|su] botella de acero, es a libro abierto, desde [tu|su] celular' + (t.hasta ? ', y [tienes|tiene] hasta el ' + fecha(t.hasta) : '') + '\n\n' + entra + '\n\n[Cualquier duda me avisas|Cualquier duda me avisa] 💪🏼',
    test2: (q < 1 ? 'Hoy es el último día' : q === 1 ? '[Te|Le] queda 1 día' : '[Te|Le] quedan ' + q + ' días') + ' para hacer [tu|su] test y ganar [tu|su] botella de acero' + (q > 0 ? ', hasta el ' + fecha(t.hasta) : '') + '\n\n' + entra + '\n\n[Me avisas|Me avisa] cualquier cosa 💪🏼',
    botella: '[Aprobaste tu|Aprobó su] test!! 🥳🥳\n\n[Tu|Su] botella de acero [te|' + lo(id) + '] espera en la oficina, [me avisas qué día vienes|me avisa qué día viene] por ella 🙌🏻'}[m.que]];
}
function delCambio(m){
  const e = m.ev, id = m.p, otro = e.modo === 'zoom' ? null : eventoPara(id, lunesDe(e.f)) || eventoPara(id, mas(lunesDe(e.f), 7));
  return [saluda(id) + '\n' + mayus(cuandoEs(e.f)) + ' no tendremos ' + elEvento(e) + (otro ? ', [te|' + lo(id) + '] esperamos ' + cuandoEs(otro.f) + ' ' + aLas(otro.h) + enLugar(otro) : ', [te|le] aviso la nueva fecha') + '\n\n[Disculpa|Disculpe] por el cambio 🙏🏻'];
}
/* A quien la afilió, para saber si hará el negocio */
function aSuAsesora(s, ids){
  const uno = ids.length === 1, g = ids.some(esM) ? 'o' : 'a', r = uno ? '' : 's';
  return [adaptar(saluda(s) + '\nUna consulta, ¿' + lista(ids.map(k => nom(k))) + (uno ? ' hará' : ' harán') + ' el negocio con nosotros? [Me confirmas porfa|Me confirma por favor], para agregarl' + g + r + ' al grupo y enviarle' + r + ' su bienvenida 🙌🏻', !deTu(s))];
}
/* Las reglas y los 5 textos de la bienvenida son los mismos del portal de Bienvenida */
function pedirReglas(){
  if (reglas) return Promise.resolve(reglas);
  if (!pideReglas) pideReglas = Promise.all([import('./bienvenida.js'), rpc('me_bienvenida')]).then(([x, bv]) => {
    bv.clases = (bv.clases || []).filter(c => { const e = M.eventos.find(y => y.f === String(c.fecha).slice(0, 10) && y.h === String(c.hora).slice(0, 5) && y.modo !== 'zoom'); return !e || enOficinaE(e); });     // campo y módulos no son «en la oficina»
    return (reglas = x.crearReglas({bv, cl: {}})); }).catch(e => { pideReglas = null; throw e; });
  return pideReglas;
}
/* El aviso de clases que Bienvenida propondría hoy a esa persona: al mandarle este, allá queda hecho y no se repite */
const pasoDelPortal = id => pedirReglas().then(r => (r.porEnviarHoy().find(x => x.tipo === 'asesor' && x.ref === (M.nuevos[id] || {}).i && !/^bv/.test(x.paso)) || {}).paso || null).catch(() => null);
/* Fuera de Arequipa no hay oficina ni botella: queda el Zoom del jueves */
function paraFuera(t, k){
  const z = zoomDe(M.lunes), y = z && faltanMin(z) > 60 ? z : zoomDe(mas(M.lunes, 7)), cu = y ? cuandoEs(y.f) + ' ' + (/^1:/.test(horaUi(y.h)) ? 'a la ' : 'a las ') + horaUi(y.h) : 'en el próximo Zoom', ps = t.split('\n\n').filter(p => !/La oficina ahora|Como parte del equipo|Horario de capacitaciones|Te premiamos por capacitarte|^\*Nivel 0/.test(p));
  const out = ps.map(p => p.replace(/ Si aún no lo tienes, ¡recógelo en la oficina!/, '').replace(/^👉 .*$/m, '👉 ¡Te esperamos ' + cu + ' por Zoom!').replace(/pídemelos en la próxima capacitación y con gusto te los entrego/, 'avísame y vemos cómo te los hago llegar'));
  if (k === 1) out.splice(out.length - 1, 0, '💻 *Nuestra capacitación es por Zoom:*\nlos jueves a las 9:00 p. m. Ahí resolvemos tus dudas y avanzamos juntos. El enlace te lo paso ese día.');
  return out.join('\n\n');
}
/* Lo que ya venció de la bienvenida: la promoción del mensaje 3 y los archivos de una campaña anterior */
const promoVencida = () => { const b = M.bienvenida || {}; return b.hasta && b.hasta < M.hoy ? 'ofrece la promoción ' + b.n + ' a S/ ' + mil(b.precio) + ', que venció el ' + fecha(b.hasta) : ''; };
const archivoViejo = n => ((M.bienvenida || {}).archivos || []).find(x => x.n === n);
async function deBienvenida(m){
  const r = await pedirReglas(), n = nuevo(m.p), p = n && r.asesorPorId(n.i);
  if (!p) throw new Error('No encuentro su ficha en Bienvenida.');
  const t = r.itemBv(p, m.k).texto, fuera = donde(m.p) === 'zoom';
  const falta = porCompletar(t), vence = m.k === 3 ? promoVencida() : '';
  return {B: [fuera ? paraFuera(t, m.k) : t], archivos: r.S.items.filter(i => Number(i.dia) === m.k && i.ruta).sort((a, b) => a.orden - b.orden), nota: [falta ? 'Antes de enviarlo, completa ' + falta + '.' : '', vence ? 'Ojo: ' + vence + '.' : '', fuera ? 'Adaptado para quien no es de Arequipa: sin oficina ni botella. Dale una mirada.' : ''].filter(Boolean).join(' ')};
}
const porCompletar = t => { const f = t.match(/\[[^\]\n]{3,60}\]/g); return f ? lista([...new Set(f)]) : ''; };      // «[código]», «[falta el enlace]»
async function armar(m){
  if (m.de) return Facturas.armar(m);
  if (m.t === 'bv') return deBienvenida(m);
  if (m.t === 'reporte') return {B: (delReporte().xs.get(m.p) || {B: []}).B};
  const f = {oficina: aLaOficina, zoom: alZoom, cambio: delCambio, clases: m.que === 'clase' ? aSuClase : deSuTest}[m.t];
  return {B: m.B || f(m).flatMap(b => enBurbujas(adaptar(b, !deTu(m.p)))), nota: m.t === 'zoom' && !m.ev.enlace ? 'Falta el enlace del Zoom: ponlo arriba y sale en todos.' : ''};
}
const temaDe = m => m.de ? Facturas.temaDe(m) : ({bv: 'Bienvenida ' + m.k + ' de 5', clases: m.que === 'clase' ? 'Clases y Empiece Ya' : 'Test y botella', oficina: 'Invitación a la oficina', zoom: 'Invitación al Zoom', reporte: m.rep ? tituloRep(m.rep) : '', cambio: 'Cambio de horario', asesora: 'Consulta por su afiliada'}[m.t]);
function porque(m){
  if (m.de) return Facturas.porque(m);
  const id = m.p, n = nuevo(id), fr = franja(id), ult = visitas(id)[0];
  if (m.t === 'bv') return 'Mensaje ' + m.k + ' de 5 · entró el ' + fechaCorta(n.ini) + (donde(id) === 'zoom' ? ' · ' + (ciudad(id) || 'fuera de Arequipa') : '');
  if (m.t === 'clases') return m.que === 'clase' ? n.clases + ' de 5 clases, hasta el ' + fechaCorta(n.vence) + ' · ' + diaUi(m.ev.f) : {test: 'Completó sus 5 clases: le toca su test', premio: 'Completó sus 5 clases y ya ganó su Empiece Ya', test2: 'Su test vence el ' + fechaCorta(n.test.hasta || M.hoy), botella: 'Aprobó su test: que recoja su botella'}[m.que];
  if (m.t === 'oficina') return fr && fr.k === franjaDe(m.ev) ? (fr.por === 'elegido' ? 'Elegiste ' : 'Viene más ') + franjaTxt(fr.k) : ult ? 'Vino el ' + fechaCorta(ult[0]) : 'Todavía no sé qué día le acomoda';
  if (m.t === 'zoom') return donde(id) === 'zoom' ? ciudad(id) || 'Solo por Zoom' : donde(id) ? 'Arequipa' : 'Falta saber de dónde es';
  if (m.t === 'reporte') return (delReporte().xs.get(id) || {}).por || '';
  return m.por || '';
}

/* ---------- enviar ---------- */
const guardarM = () => guardar(K_M, M, sessionStorage);
const envioDe = m => M.envios.find(v => v.p === m.p && v.c === m.c);
async function anotar(m, texto, e, original){
  if (!M) throw new Error('Todavía está cargando. Intenta en un momento.');
  const tema = temaDe(m), paso = m.paso || (m.que === 'clase' ? await pasoDelPortal(m.p) : null), datos = m.de && e === 'enviado' ? Facturas.datos(m) : null, base = {p_persona: m.p, p_clave: m.c, p_tipo: m.t, p_tema: tema, p_texto: e === 'enviado' ? texto : null, p_estado: e};
  const r = await (datos ? rpc('me_enviar_datos', Object.assign(base, {p_datos: datos})) : rpc('me_enviar', Object.assign(base, {p_evento: m.ev ? m.ev.id : null, p_paso: paso})));
  M.envios = M.envios.filter(v => !(v.p === m.p && v.c === m.c)).concat([{id: r.id, p: m.p, c: m.c, t: m.t, ev: m.ev ? m.ev.id : null, e, en: r.en}]);
  if (e === 'enviado') {
    M.temas.push([m.p, tema, r.en]);
    if (V && V.avisos) { V.avisos[m.p] = {en: r.en, tema, canal: 'whatsapp'}; guardar(K_COPIA + 'hoy', V, sessionStorage); }
    if (m.de) Facturas.dicho(m, r.en);
    if (original != null && original !== texto) rpc('me_borrador', {p_id: r.id, p_borrador: original}).catch(() => {});     // para aprender de lo que corrige
  }
  if (paso && M.nuevos[m.p]) M.nuevos[m.p].pasos[paso] = M.hoy;
  guardarM(); contar();
  return r;
}
async function deshacer(v){ await rpc('me_enviar_deshacer', {p_id: v.id}); aviso.textContent = 'Listo, vuelve a estar por enviar.'; await cargar(true); }
const urlMedia = r => SB_URL + '/storage/v1/object/public/wa-media/' + String(r).split('/').map(encodeURIComponent).join('/');
const SIN = {video: 'video/mp4', pdf: 'application/pdf', imagen: 'image/jpeg'};
const enIphone = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1, enTelefono = () => enIphone() || /Android/i.test(navigator.userAgent);
const compartible = () => { if (/Android/i.test(navigator.userAgent) && /OPR\/|OPX\/|OMI\/|Opera Mini/i.test(navigator.userAgent)) return false; try { return !!navigator.share && !!navigator.canShare && navigator.canShare({files: [new File(['x'], 'a.jpg', {type: 'image/jpeg'})]}); } catch (e) { return false; } };      // Opera dice que sí, pero a WhatsApp le llega solo el texto
/* En iPhone, con texto al lado, WhatsApp deja fuera el archivo: va solo el archivo y el texto queda copiado para pegarlo. Devuelve «pegar» cuando fue así */
async function compartir(f, texto){
  const solo = {files: [f]}, con = {files: [f], text: texto};
  if (texto && enIphone()) { const copia = navigator.clipboard ? navigator.clipboard.writeText(texto).then(() => 'pegar', () => '') : ''; await navigator.share(solo); return copia; }
  await navigator.share(texto && navigator.canShare(con) ? con : solo); return '';
}
/* Un archivo de la bienvenida o un video de facturas: en el celular se comparte directo a WhatsApp; si no se puede, se abre para guardarlo */
function archivo(a){
  let listo = null;
  const url = a.url || urlMedia(a.ruta), pie = a.descripcion || '', viejo = a.url ? null : archivoViejo(a.nombre), puede = compartible(), pega = h('small', {class: 'apoyo', role: 'status'}), b = h('button', {class: 'boton', type: 'button', onclick: async () => {
    try {
      if (!listo) { b.disabled = true; b.textContent = 'Preparando…'; const x = await (await fetch(url)).blob(); listo = new File([x], (a.nombre || 'archivo').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.' + (String(a.ruta).split('.').pop() || 'bin'), {type: a.content_type || x.type || SIN[a.tipo]}); }
      b.disabled = false; b.textContent = 'Compartir';
      if (await compartir(listo, pie) === 'pegar') pega.textContent = 'El texto ya está copiado: pégalo debajo.';
    } catch (e) { b.disabled = false; b.textContent = e.name === 'NotAllowedError' ? 'Listo: toca para compartir' : 'Compartir'; if (!/Abort|NotAllowed/.test(e.name)) window.open(url, '_blank', 'noopener'); }
  }}, 'Compartir');
  return h('div', {class: 'archivo'}, h('span', {}, a.nombre, viejo ? h('small', {style: 'color:var(--medio)'}, 'Es del ' + fecha(viejo.f) + ': revisa si sigue vigente') : pie ? h('small', {class: 'apoyo'}, pie) : null, pega), h('div', {class: 'acciones'}, puede ? b : null, h('a', {class: 'boton', href: url, target: '_blank', rel: 'noopener'}, 'Abrir')));
}
function filaEnvio(m, {alTerminar, det, der} = {}){
  const p = D.personas[m.p] || {}, K = 'rw_me_' + m.c + '_' + m.p, v0 = envioDe(m), marca = h('span', {class: 'cuantos'}), error = h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'});
  const caja = h('details', {class: 'bloque'}, h('summary', {}, h('span', {}, h('b', {}, nom(m.p)), h('small', {}, (det || porque(m)) + (p.trato || m.de && !dentro(m.p) ? '' : ' · falta saber cómo le hablas'))), marca));
  const pinta = v => { caja.classList.toggle('enviado', !!v && v.e === 'enviado'); caja.classList.toggle('no-va', !!v && v.e === 'no_va'); marca.textContent = !v ? der || '' : v.e === 'enviado' ? 'Enviado ✓' : 'No va'; };
  pinta(v0);
  const abrir = async () => {
    if (!caja.open || caja.dataset.listo) return; caja.dataset.listo = '1';
    const cuerpo = h('div', {class: 'resto'}, h('p', {class: 'apoyo'}, 'Armando el mensaje…')); caja.append(cuerpo);
    let x; try { x = await armar(m); } catch (e) { cuerpo.replaceChildren(h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'}, mensajeError(e))); delete caja.dataset.listo; caja.addEventListener('toggle', () => cuerpo.remove(), {once: true}); return; }
    const original = x.B.join('\n\n'), areas = (leer(K) || x.B).map(t => h('textarea', {class: 'campo crece', rows: 4, 'aria-label': 'Mensaje para ' + nom(m.p), oninput: ev => { guardar(K, areas.map(y => y.value)); alto(ev.target); }}, t));
    const fin = async (e, b) => {
      listo.disabled = nova.disabled = true; error.textContent = '';
      try {
        await anotar(m, areas.map(y => y.value).join('\n\n'), e, original); pinta({e}); caja.open = false; try { localStorage.removeItem(K); } catch (y) {}
        aviso.textContent = e === 'enviado' ? 'Anotado.' : 'No se le envía.';
        if (alTerminar) return alTerminar(e);
        const g = caja.closest('.grupo'), c = g && g.querySelector('.faltan-grupo'), tot = document.getElementById('me-hoy');
        if (c) c.textContent = g.querySelectorAll('.bloque:not(.enviado):not(.no-va)').length;
        if (tot && !caja.closest('.dia-plan')) tot.textContent = hoyTxt(app.querySelectorAll('.seccion > .grupo > .bloque:not(.enviado):not(.no-va)').length);
        let s = caja.nextElementSibling; while (s && (s.matches('.enviado, .no-va') || !s.matches('.bloque'))) s = s.nextElementSibling;
        if (e === 'enviado' && s) { s.open = true; s.scrollIntoView({block: 'nearest'}); }                // sigue el que falta
      } catch (y) { error.textContent = mensajeError(y); }
      listo.disabled = nova.disabled = false;
    };
    const listo = h('button', {class: 'boton fuerte', type: 'button', onclick: () => fin('enviado')}, 'Ya se lo envié'), nova = h('button', {class: 'boton', type: 'button', onclick: () => fin('no_va')}, 'No va');
    const trato = p.trato ? null : elige('Le hablas de', [['tú', 'Tú'], ['usted', 'Usted']], {v: 'usted'}, async k => { try { await ajustar(m.p, {trato: k}); try { localStorage.removeItem(K); } catch (y) {} cuerpo.remove(); delete caja.dataset.listo; abrir(); } catch (y) { error.textContent = mensajeError(y); } });
    if (trato) trato.style.margin = '0 0 10px';
    cuerpo.replaceChildren(...[x.nota ? h('p', {class: 'destaca', style: 'margin:0 0 10px'}, x.nota) : null, trato, ...areas.map(y => h('div', {}, y, h('div', {class: 'burbuja-pie'}, h('button', {class: 'boton', type: 'button', onclick: ev => copiar(y.value, ev.currentTarget)}, 'Copiar'),
      p.cel ? h('button', {class: 'boton', type: 'button', onclick: () => { const f = porCompletar(y.value); if (f) { error.textContent = 'Antes de enviarlo, completa ' + f + '.'; return; } error.textContent = ''; window.open('https://wa.me/51' + p.cel + '?text=' + encodeURIComponent(y.value), '_blank', 'noopener'); }}, 'Abrir en WhatsApp') : null))),
      (x.archivos || []).length ? h('div', {class: 'archivos'}, h('p', {class: 'apoyo chico'}, 'Después del texto van:'), x.archivos.map(archivo)) : null, p.cel ? null : h('p', {class: 'apoyo'}, 'No hay celular suyo en la base.'), h('div', {class: 'acciones'}, listo, nova), error, m.de ? Facturas.cambios(m) : null].filter(Boolean));
    areas.forEach(alto);
  };
  caja.addEventListener('toggle', abrir);
  return caja;
}
const alto = x => { x.style.height = 'auto'; x.style.height = x.scrollHeight + 6 + 'px'; };

/* ---------- ENVIAR ---------- */
const hoyTxt = n => n ? plural(n, 'mensaje', 'mensajes') + ' para hoy' : 'Listo, hoy ya no falta ninguno';
/* «Qué haremos» y el enlace del Zoom: salen en la invitación de todos */
function campoEvento(e, que){
  const zoom = que === 'enlace', c = h('input', {class: 'campo', type: zoom ? 'url' : 'text', maxlength: zoom ? 300 : 200, value: (zoom ? e.enlace : e.nota) || '', placeholder: zoom ? 'https://…' : e.modo === 'zoom' ? 'Ej.: cómo sacar citas' : 'Ej.: prepararemos un volteado de piña', 'aria-label': (zoom ? 'Enlace del Zoom del ' : 'Qué haremos el ') + diaUi(e.f)}), msg = h('small', {class: 'apoyo', role: 'status'});
  const b = h('button', {class: 'boton', type: 'submit'}, 'Guardar'), antes = zoom && !e.enlace ? enlaceAntes(e) : '';
  return h('form', {class: 'campo-evento', onsubmit: async ev => {
    ev.preventDefault(); b.disabled = true; msg.textContent = '';
    try { const r = await rpc('me_evento_guardar', {p_id: e.id, p: {[que]: c.value}}), x = evento(e.id); Object.assign(x, {nota: r.nota, enlace: r.enlace}); guardarM(); aviso.textContent = 'Guardado.'; pintar(); } catch (y) { msg.textContent = mensajeError(y); msg.style.color = 'var(--alto)'; b.disabled = false; }
  }}, c, b, msg, antes ? h('div', {class: 'el-mismo'}, h('span', {class: 'apoyo chico'}, 'La vez pasada: ' + antes.replace(/^https?:\/\//, '').slice(0, 42) + (antes.length > 50 ? '…' : '')), h('button', {class: 'enlace', type: 'button', onclick: ev => { c.value = antes; ev.currentTarget.closest('form').requestSubmit(); }}, 'Usar el mismo')) : null);
}
function grupoEnvio(ms, i){
  const m = ms[0], e = m.ev, t = m.t, pend = ms.filter(x => !envioDe(x)).length;
  const cab = t === 'oficina' ? 'A la oficina, ' + diaUi(e.f) : t === 'zoom' ? 'Al Zoom del ' + diaUi(e.f) : t === 'reporte' ? tituloRep(m.rep) : TIPOS[t];
  const sub = t === 'oficina' ? punto(e.t + ', ' + horaUi(e.h) + (enOficinaE(e) || !e.lugar ? '' : ', ' + e.lugar)) : t === 'zoom' ? punto(horaUi(e.h) + (e.quien ? ', con ' + e.quien : '')) : t === 'bv' ? 'Uno al día, con sus archivos.' : t === 'clases' ? 'En sus primeros 30 días: cuántas clases lleva, su botella y su Empiece Ya.' : t === 'reporte' ? 'Lo que le falta a cada uno, con lo último del ' + (m.rep.tipo === 'parcial' ? 'tablero' : 'cierre') + '.' : t === 'cambio' ? 'Ya los habías invitado.' : t === 'factura' ? 'La primera vez, cómo sacar su RUC; si ya facturó, su descripción. Si no factura, vuelve a salir la otra semana.' : t === 'declara' ? 'Una semana antes de su fecha y la víspera.' : '';
  const nota = t === 'oficina' ? h('details', {class: 'ajuste', open: null}, h('summary', {}, e.nota ? 'Qué haremos: ' + e.nota : 'Agregar qué haremos'), campoEvento(e, 'nota')) : t === 'zoom' ? [e.enlace ? null : h('div', {class: 'aviso-error'}, h('p', {}, 'Falta el enlace de este Zoom.'), campoEvento(e, 'enlace')), h('details', {class: 'ajuste'}, h('summary', {}, e.nota ? 'El tema: ' + e.nota : 'Agregar el tema'), campoEvento(e, 'nota'))] : null;
  return h('details', {class: 'grupo', open: !i}, h('summary', {}, h('h3', {}, cab), h('span', {class: 'faltan-grupo num'}, pend)), sub ? h('p', {class: 'apoyo chico'}, sub) : null, nota, ms.map(x => filaEnvio(x)), pend > 3 ? ninguno(ms) : null);
}
function ninguno(ms){                                        // dos toques: el primero pregunta
  let seguro = false; const b = h('button', {class: 'enlace', type: 'button', onclick: async () => {
    if (!seguro) { seguro = true; b.textContent = 'Toca otra vez para no enviar ninguno de estos'; setTimeout(() => { seguro = false; if (b.isConnected) b.textContent = 'No enviar ninguno de estos'; }, 4000); return; }
    b.disabled = true; b.textContent = 'Anotando…';
    try { for (const m of ms.filter(x => !envioDe(x))) await anotar(m, '', 'no_va'); } catch (e) { aviso.textContent = mensajeError(e); }
    pintar();
  }}, 'No enviar ninguno de estos');
  return h('p', {style: 'margin-top:8px'}, b);
}
const agrupa = ms => { const g = new Map(); ms.forEach(m => { const k = m.t + (['oficina', 'zoom'].includes(m.t) ? m.ev.id : ''); g.set(k, (g.get(k) || []).concat([m])); }); return [...g.values()]; };
function vistaEnviar(){
  const pl = plan(), ya = pl.filter(m => m.d === M.hoy), luego = [...new Set(pl.filter(m => m.d > M.hoy).map(m => m.d))], hoyE = M.envios.filter(v => v.e === 'enviado' && enLima(v.en) === M.hoy && D.personas[v.p]), no = M.envios.filter(v => v.e === 'no_va' && enLima(v.en) === M.hoy && D.personas[v.p]), sig = luego[0];
  const dom = !sem(M.hoy), falta = R == null;
  return [h('section', {class: 'seccion'}, h('h2', {id: ya.length ? 'me-hoy' : null}, ya.length ? hoyTxt(ya.length) : dom ? 'Hoy es domingo' : 'Hoy no toca ninguno'),
      h('p', {class: 'apoyo'}, ya.length ? 'Toca un nombre, revisa el texto y ábrelo en WhatsApp. Al marcarlo enviado se abre el que sigue.' : falta ? 'Buscando los reportes…' : sig ? (dom ? 'Los domingos no se escribe. ' : '') + 'Lo siguiente sale el ' + conDia(sig) + '.' : 'Cuando entre alguien o se acerque una actividad, sus mensajes salen aquí.'),
      agrupa(ya).map((g, i) => grupoEnvio(g, i)), Facturas.avisoEnviar()),
    hoyE.length || no.length ? h('details', {}, h('summary', {}, 'Hoy ya enviaste ' + hoyE.length + (no.length ? ' y marcaste ' + no.length + ' que no van' : '')), h('div', {class: 'filas'}, hoyE.concat(no).sort((a, b) => a.en < b.en ? 1 : -1).map(v => h('div', {class: 'fila'}, h('div', {class: 'item-cab'}, btnPersona(v.p), h('span', {class: 'item-que'}, v.e === 'no_va' ? 'No va' : cuandoHora(v.en).replace(/^.*, /, ''))), h('div', {class: 'item-pie', style: 'margin-top:4px'}, h('span', {class: 'apoyo'}, TIPOS[v.t] || v.t), h('button', {class: 'enlace', type: 'button', onclick: ev => { ev.currentTarget.disabled = true; deshacer(v).catch(e => { aviso.textContent = mensajeError(e); }); }}, 'Deshacer')))))) : null,
    luego.length ? h('section', {class: 'seccion'}, h('h2', {}, 'Lo que sigue'), h('p', {class: 'apoyo'}, 'Cada persona recibe uno al día como máximo. Si quieres adelantar alguno, ábrelo.'), luego.map(d => { const ms = pl.filter(m => m.d === d); return h('details', {class: 'dia-plan'}, h('summary', {}, mayus(conDia(d)) + ': ' + plural(ms.length, 'mensaje', 'mensajes')), agrupa(ms).map(g => grupoEnvio(g, 0))); })) : null,
    h('details', {}, h('summary', {}, 'Cómo se decide a quién y cuándo'), h('ul', {class: 'niveles'}, ['• Solo a quienes van en el motor.', '• Una invitación a la oficina por semana, el día antes, al horario en que más viene. A quien todavía no tiene historial le va rotando.', '• Una invitación al Zoom del jueves. Fuera de Arequipa, solo esa.', '• Su reporte, una vez por semana: el de cierre o el parcial.', '• En sus primeros 30 días: la bienvenida, sus clases, la botella y su Empiece Ya.', '• Su comisión por facturar: la primera vez, con el video del RUC; si ya facturó, con su descripción. Si no factura, un recordatorio cada semana. Salen con el PDF que Rena Ware manda los viernes: desde ese día esperan al nuevo, para no hablar de lo que ya facturaron.', '• Su declaración del mes, una semana antes de su fecha y la víspera. La anual, a todo el que facturó ese año, aunque no esté en el motor.', '• Un mensaje al día por persona, y los domingos ninguno.'].map(x => h('li', {}, x))))];
}

/* ---------- BANDEJA: lo que toca decidir y lo que preguntan ---------- */
async function estado_(id, e, motivo, detalle, revisar){
  M.personas[id] = await rpc('me_estado', {p_persona: id, p_estado: e, p_motivo: motivo || null, p_detalle: detalle || null, p_revisar: revisar || null});
  const n = M.nuevos[id]; if (n) n.sec = e === 'dentro';
  memo = null; guardarM();
}
async function ajustar(id, p){
  await rpc('me_ajustar', {p_persona: id, p});
  const x = me(id) || {}, q = (V || D).personas[id];
  if ('donde' in p) x.d = p.donde || undefined; if ('horario' in p) x.h = p.horario || undefined; if ('revisar_el' in p) x.rev = p.revisar_el || undefined;
  if (p.trato) { q.trato = p.trato; if (V) guardar(K_COPIA + 'hoy', V, sessionStorage); }
  memo = null; guardarM();
}
/* Un botón que llama, vuelve a pintar y avisa si algo falla */
function accion(txt, f, {fuerte, dice} = {}){
  const b = h('button', {class: 'boton' + (fuerte ? ' fuerte' : ''), type: 'button', onclick: async () => {
    b.disabled = true; try { await f(); if (dice) aviso.textContent = dice; pintar(); pintarHoja(); contar(); } catch (e) { b.disabled = false; const c = b.closest('.item, .panel, .fila') || b.parentNode; let x = c.querySelector('.error-accion'); if (!x) c.append(x = h('p', {class: 'chico error-accion', role: 'alert', style: 'color:var(--alto)'})); x.textContent = mensajeError(e); }
  }}, txt);
  return b;
}
const visto = (k, hasta) => rpc('me_visto', {p_clave: k, p_hasta: hasta}).then(() => { M.vistos[k] = hasta; guardarM(); });
const oculto = k => (M.vistos[k] || '') >= M.hoy;
const caso = (cls, cab, der, cuerpo, botones) => h('li', {class: 'item ' + cls}, h('div', {class: 'item-cab'}, cab, der ? h('span', {class: 'item-que'}, der) : null), cuerpo, botones ? h('div', {class: 'acciones', style: 'margin-top:10px'}, botones) : null);
const elige = (rotulo, ops, valor, f) => { const bs = ops.map(([k, t]) => h('button', {class: 'boton', type: 'button', 'aria-pressed': String(k === valor.v), onclick: () => { valor.v = k; bs.forEach((b, i) => b.setAttribute('aria-pressed', String(ops[i][0] === k))); if (f) f(k); }}, t)); return h('div', {class: 'elige'}, h('span', {class: 'apoyo chico'}, rotulo), h('div', {class: 'acciones'}, bs)); };
function casoNuevo(id){
  const n = nuevo(id), p = D.personas[id], s = p.pat, suya = !s || suyos(s) || !D.personas[s], ya = suya ? null : M.envios.filter(v => v.t === 'asesora' && v.e === 'enviado' && v.p === s && enLima(v.en) >= (n ? n.ini : '')).pop();
  const trato = {v: p.trato || ''}, lugar = {v: donde(id) || ''}, hueco = h('div', {});
  const entra = async () => { if (trato.v && !p.trato) await ajustar(id, {trato: trato.v}); await estado_(id, 'dentro'); if (lugar.v && lugar.v !== (M.lugar[id] ? M.lugar[id][0] : 'oficina')) await ajustar(id, {donde: lugar.v}); };
  return caso('medio', btnPersona(id, titulo(p.nombre)), n ? 'entró el ' + fechaCorta(n.ini) : 'sin decidir', [h('p', {}, (suya ? 'Afiliación tuya. ' : (esM(id) ? 'Lo' : 'La') + ' afilió ' + conArt(nom(s)) + '. ') + (M.lugar[id] && !ciudad(id) ? 'No dice de dónde es. ' : 'Es de ' + ciudad(id) + '. ') + (ya ? 'Ya le preguntaste ' + aQuien(s) + ' el ' + cuando(ya.en) + '. ' : '') + (!n || n.pasos.bv1 || n.dia <= 10 ? '' : enSus30(n) ? 'Lleva ' + n.dia + ' días: entra directo a las clases, sin la bienvenida.' : 'Ya pasó sus 30 días: entra como los demás, sin bienvenida ni botella.')),
    p.trato ? null : elige('Le hablas de', [['tú', 'Tú'], ['usted', 'Usted']], trato), elige((esM(id) ? 'Lo' : 'La') + ' invitas a', [['oficina', 'La oficina'], ['zoom', 'Solo Zoom']], lugar), hueco],
    [accion('Entra', entra, {fuerte: true, dice: 'Entra al motor.'}), accion('No va', () => estado_(id, 'fuera', 'no_hace_negocio'), {dice: 'Queda fuera.'}), suya ? null : h('button', {class: 'boton', type: 'button', onclick: ev => { ev.currentTarget.disabled = true; const ids = porDecidir().filter(k => M.nuevos[k] && D.personas[k].pat === s).slice(0, 4), x = filaEnvio({p: s, c: 'asesora:' + M.hoy, t: 'asesora', por: 'Le preguntas por ' + lista(ids.map(k => nom(k))), B: aSuAsesora(s, ids)}, {alTerminar: () => pintar()}); hueco.replaceChildren(x); x.open = true; }}, 'Preguntarle ' + aQuien(s))]);
}
/* Campo del miércoles y módulos del viernes: Nelson los dice semana a semana. Al agregarlos quedan en el horario, y de ahí salen en las invitaciones, en la asistencia y en el aviso al grupo */
const EXTRAS = [['campo', 2, 'Salida a campo', /campo/i, 'el martes'], ['modulos', 4, 'Módulos', /m[oó]dulo/i, 'el jueves']];
const extrasDe = l => entre(M.hoy, l) > 1 ? [] : EXTRAS.map(([que, n, t, es, sale]) => ({que, f: mas(l, n), k: que + ':' + mas(l, n), t, es, sale})).filter(x => M.hoy < x.f && !oculto(x.k) && !M.eventos.some(e => x.es.test(e.t) && lunesDe(e.f) === l));
function filaExtra(x){
  const antes = M.eventos.filter(e => x.es.test(e.t) && e.f < x.f).sort((a, b) => a.f < b.f ? 1 : -1)[0] || {}, msg = h('small', {role: 'alert', style: 'color:var(--alto)'});      // la hora de la vez pasada, para no escribirla otra vez
  const hora = h('input', {class: 'campo', type: 'time', value: antes.h || '', 'aria-label': x.t + ': a qué hora'}), lugar = h('input', {class: 'campo', type: 'text', maxlength: 160, placeholder: 'Dónde', autocomplete: 'off', 'aria-label': x.t + ': dónde'}), b = h('button', {class: 'boton fuerte', type: 'submit'}, 'Agregar');
  return h('form', {class: 'extra', novalidate: '', onsubmit: async ev => {
    ev.preventDefault(); if (!hora.value) { msg.textContent = 'Falta la hora.'; hora.focus(); return; }
    b.disabled = true; msg.textContent = '';
    try { const e = await rpc('me_evento_agregar', {p_que: x.que, p_fecha: x.f, p_hora: hora.value, p_lugar: lugar.value}); M.eventos = M.eventos.concat(e).sort((a, c) => a.f + a.h < c.f + c.h ? -1 : 1); memo = null; guardarM(); await delGrupo().cargar(); aviso.textContent = 'Queda en el horario. Al grupo se avisa ' + x.sale + ' en la tarde.'; pintar(); } catch (y) { msg.textContent = mensajeError(y); b.disabled = false; }
  }}, h('p', {}, h('b', {}, mayus(diaUi(x.f))), ' ' + x.t), hora, lugar, h('div', {class: 'acciones'}, b, accion('Esta semana no', () => visto(x.k, x.f), {dice: 'Anotado.'})), msg);
}
function casosDe(){
  const xs = [], hoy = M.hoy, l = deLaSemana(M.lunes).some(e => faltanMin(e) > 120) ? M.lunes : mas(M.lunes, 7), pon = (k, g, f) => { if (!oculto(k)) xs.push({k, g, f}); };
  porDecidir().filter(id => M.nuevos[id]).forEach(id => pon('nuevo:' + id, 1, () => casoNuevo(id)));
  porTomar().forEach(e => pon('asis:' + e.id, 0, () => caso('alto', h('h3', {}, e.t), diaUi(e.f) + ', ' + horaUi(e.h), h('p', {}, 'Falta la asistencia.'), [h('button', {class: 'boton fuerte', type: 'button', onclick: () => abrirHoja('evento', e.id)}, 'Tomar asistencia'), accion('No vino nadie', () => tomado(e), {dice: 'Anotado.'})])));
  const z = [zoomDe(M.lunes), zoomDe(mas(M.lunes, 7))].find(x => x && faltanMin(x) > 0);
  if (z && !z.enlace && entre(hoy, z.f) <= 2) pon('enlace:' + z.id, 0, () => caso('alto', h('h3', {}, 'El enlace del Zoom'), diaUi(z.f) + ', ' + horaUi(z.h), [h('p', {}, 'Sale en la invitación de cada persona y en la del grupo.'), campoEvento(z, 'enlace')]));
  const bv = M.bienvenida || {}, pv = promoVencida(), av = bv.archivos || [], conBv = id => { const n = nuevo(id), k = n ? [1, 2, 3, 4, 5].filter(x => !n.pasos['bv' + x]).length : 0; return enSus30(n) && k && (k < 5 || n.dia <= 10); };
  if ((pv || av.length) && van().concat(porDecidir()).some(conBv)) pon('bienvenida:' + (bv.hasta || '') + av.length, 1, () => caso('medio', h('h3', {}, 'La bienvenida tiene datos vencidos'), '', [pv ? h('p', {}, 'El mensaje 3 ' + pv + '.') : null, av.length ? h('p', {}, (av.length === 1 ? 'Este archivo es' : 'Estos archivos son') + ' de una campaña anterior: ' + lista(av.map(x => minus(x.n) + ' (mensaje ' + x.dia + ')')) + '.') : null], [h('a', {class: 'boton', href: 'https://renaware-bienvenida.pages.dev', target: '_blank', rel: 'noopener'}, 'Abrir Bienvenida'), accion('Así está bien', () => visto('bienvenida:' + (bv.hasta || '') + av.length, mas(hoy, 14)))]));
  const sin = deLaSemana(l).filter(e => !e.nota && faltanMin(e) > 120);
  if (sin.length) pon('semana:' + l, 2, () => caso('azul', h('h3', {}, 'Qué haremos en la semana'), semanaTxt(l), [h('p', {}, 'Sale en la invitación. Si lo dejas vacío, va solo la actividad y la hora.'), sin.map(e => h('div', {class: 'de-la-semana'}, h('b', {}, mayus(diaUi(e.f)) + ', ' + horaUi(e.h)), ' ' + e.t, campoEvento(e, 'nota'))), h('p', {}, 'Si cambia una hora o agregas algo más, es en el ', h('a', {href: HORARIO}, 'horario'), '.')], [accion('Así está bien', () => visto('semana:' + l, mas(l, 6)))]));
  const ex = extrasDe(l);
  if (ex.length) pon('extras:' + l, ex.some(x => entre(hoy, x.f) === 1) ? 0 : .5, () => caso(ex.some(x => entre(hoy, x.f) === 1) ? 'alto' : 'medio', h('h3', {}, ex.length > 1 ? 'Campo y módulos' : ex[0].t), semanaTxt(l), [h('p', {}, 'Si hay, pon la hora y el lugar. Salen en las invitaciones, y al grupo se avisa la tarde anterior.'), ex.map(filaExtra)]));
  Facturas.casos(pon);
  M.bandeja.forEach(b => pon('pregunta:' + b.id, 1, () => casoPregunta(b)));
  Object.keys(M.personas).filter(id => D.personas[id]).forEach(id => {
    const x = me(id), q = D.personas[id];
    if (x.e === 'pausa' && (!x.rev || x.rev <= hoy)) pon('pausa:' + id, 2, () => caso('azul', btnPersona(id), 'en pausa', h('p', {}, MOTIVOS[x.m] || 'En pausa', x.det ? '. ' + punto(x.det) : '.'), [accion('Ya vuelve', () => estado_(id, 'dentro'), {fuerte: true, dice: 'Vuelve, sin la bienvenida.'}), accion('Todavía no', () => ajustar(id, {revisar_el: mas(hoy, M.cfg.revisar)}), {dice: 'Te lo pregunto en un mes.'}), accion('Sale', () => estado_(id, 'fuera', x.m, x.det))]));
    if (!dentro(id)) return;
    if (donde(id) == null) pon('lugar:' + id, 1, () => caso('medio', btnPersona(id), 'de dónde es', h('p', {}, 'Su ficha no dice su ciudad, así que no sé si invitar' + lo(id) + ' a la oficina.'), [accion('A la oficina', () => ajustar(id, {donde: 'oficina'}), {fuerte: true}), accion('Solo Zoom', () => ajustar(id, {donde: 'zoom'}))]));
    if (!q.trato) pon('trato:' + id, 1, () => caso('medio', btnPersona(id), 'cómo le hablas', h('p', {}, 'Mientras tanto sus mensajes salen de usted.'), [accion('De tú', () => ajustar(id, {trato: 'tú'})), accion('De usted', () => ajustar(id, {trato: 'usted'}))]));
    if (!vivo(id)) pon('codigo:' + id, 1, () => caso('medio', btnPersona(id), 'sin código', h('p', {}, 'Perdió su código en el ' + P(q.c.v) + '. Si se vuelve a afiliar, sigue; si no, sale.'), [accion('Sigue', () => visto('codigo:' + id, mas(hoy, 14))), accion('Sale', () => estado_(id, 'fuera', 'no_hace_negocio', 'Perdió su código y no se volvió a afiliar'))]));
    else if (entre(x.desde, hoy) >= 28 && !enSus30(nuevo(id)) && ![0, 1, 2].some(i => ppvDe(id, D.ind - i) || (((D.afil || {})[D.ind - i] || {})[id] || []).length) && !visitas(id).some(a => entre(a[0], hoy) <= 28)) pon('quieta:' + id, 3, () => caso('', btnPersona(id), 'sin movimiento', h('p', {}, 'En los tres últimos períodos no vendió ni afilió, y en el último mes no vino.'), [accion('Sigue', () => visto('quieta:' + id, mas(hoy, 28))), accion('Pausa de un mes', () => estado_(id, 'pausa', null, 'Sin movimiento', mas(hoy, 30))), accion('Sale', () => estado_(id, 'fuera', 'no_hace_negocio'))]));
  });
  return xs.sort((a, b) => a.g - b.g);
}
const parecidas = (t, n) => { const w = limpia(t).split(/[^a-z0-9ñ]+/).filter(x => x.length > 3 && !/^(para|como|cuando|cuanto|tengo|puedo|esta|este|donde|quien|porque|sobre|hacer|tiene|puede|cual|cuales|quiero)$/.test(x)); return M.respuestas.map(r => { const q = limpia(r.q + ' ' + (r.k || '')), a = limpia(r.r); return [r, w.reduce((s, x) => s + (q.includes(x.slice(0, 6)) ? 3 : a.includes(x.slice(0, 6)) ? 1 : 0), 0)]; }).filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]); };
function respuesta(r, usted){ const t = adaptar(r.r, usted); return h('div', {class: 'respuesta'}, h('h3', {}, r.q), h('div', {class: 'resp'}, h('p', {}, t), h('button', {class: 'boton', type: 'button', 'aria-label': 'Copiar: ' + r.q, onclick: ev => copiar(t, ev.currentTarget)}, 'Copiar'))); }
function casoPregunta(b){
  const usted = b.p ? !deTu(b.p) : true, p = D.personas[b.p] || {}, xs = parecidas(b.txt, 2), t = h('textarea', {class: 'campo', rows: 3, 'aria-label': 'Tu respuesta', placeholder: 'Tu respuesta'}), g = h('input', {type: 'checkbox', id: 'guarda' + b.id, checked: true});
  return caso('medio', b.p && D.personas[b.p] ? btnPersona(b.p) : h('h3', {}, 'Una pregunta'), cuando(b.en), [h('p', {class: 'falta'}, b.txt), xs.length ? h('div', {class: 'filas'}, xs.map(r => respuesta(r, usted))) : h('p', {class: 'apoyo chico'}, 'No está en tus respuestas.'), h('div', {style: 'margin-top:10px'}, t), h('label', {class: 'marca-guardar', for: 'guarda' + b.id}, g, ' Guardarla para la próxima vez')],
    [p.cel ? h('button', {class: 'boton', type: 'button', onclick: () => window.open('https://wa.me/51' + p.cel + (t.value ? '?text=' + encodeURIComponent(t.value) : ''), '_blank', 'noopener')}, 'Abrir en WhatsApp') : null,
      accion('Resuelta', async () => { const r = await rpc('me_resolver', {p_id: b.id, p_respuesta: t.value, p_pregunta: g.checked && t.value.trim() ? b.txt : null}); if (r.respuesta) M.respuestas.push({id: r.respuesta, tema: 'Otros', q: b.txt, r: t.value.trim()}); M.bandeja = M.bandeja.filter(x => x.id !== b.id); guardarM(); }, {fuerte: true, dice: 'Resuelta.'})]);
}
function buscador(){
  const res = h('div', {}), c = h('input', {class: 'campo', type: 'search', placeholder: 'Busca: RUC, cuota, botella, repuesto…', value: buscado, autocomplete: 'off', 'aria-label': 'Buscar una respuesta', oninput: () => { buscado = c.value; ver(); }}), trato = {v: 'tú'};
  const ver = () => {
    const q = limpia(c.value.trim()), w = q.split(/\s+/).filter(Boolean), xs = !q ? [] : M.respuestas.filter(r => { const t = limpia(r.q + ' ' + r.r + ' ' + (r.k || '') + ' ' + r.tema); return w.every(y => t.includes(y)); }).slice(0, 8);
    if (!q) return res.replaceChildren(h('details', {}, h('summary', {}, 'Ver las ' + M.respuestas.length + ' respuestas'), [...new Set(M.respuestas.map(r => r.tema))].map(t => h('details', {class: 'bloque'}, h('summary', {}, h('b', {}, t), h('span', {class: 'cuantos'}, M.respuestas.filter(r => r.tema === t).length)), h('div', {class: 'filas'}, M.respuestas.filter(r => r.tema === t).map(r => respuesta(r, trato.v === 'usted')))))));
    res.replaceChildren(...[xs.length ? h('div', {class: 'filas'}, xs.map(r => respuesta(r, trato.v === 'usted'))) : h('p', {class: 'apoyo', style: 'margin-top:10px'}, 'No está en tus respuestas.'), h('div', {class: 'acciones', style: 'margin-top:10px'}, accion('Anotar esta pregunta', () => preguntar(null, c.value).then(() => { buscado = ''; }), {dice: 'Quedó en la bandeja.'}))]);
  };
  ver();
  return M.respuestas.length || buscado ? [elige('Para copiar', [['tú', 'De tú'], ['usted', 'De usted']], trato, ver), c, res] : [c, res];
}
async function preguntar(id, t){ const r = await rpc('me_preguntar', {p_persona: id, p_texto: t}); M.bandeja.push({id: r.id, p: id, t: 'pregunta', txt: t.trim(), de: 'nelson', en: r.en}); guardarM(); }
function vistaBandeja(){
  const xs = casosDe(), nuevos = xs.filter(x => /^nuevo/.test(x.k)), otros = xs.filter(x => !/^nuevo/.test(x.k));
  return [Facturas.chips('bandeja'), delGrupo().vista(), h('section', {class: 'seccion'}, h('h2', {}, xs.length ? 'Te toca decidir' : 'Nada por decidir'), otros.length ? h('ul', {class: 'lista'}, verMas('me-otros', otros.map(x => x.f()), 6)) : xs.length ? null : h('p', {class: 'apoyo'}, 'Los afiliados nuevos, las asistencias y las preguntas que no estén resueltas salen aquí.')),
    nuevos.length ? h('section', {class: 'seccion'}, h('h2', {}, 'Afiliados nuevos (' + nuevos.length + ')'), h('p', {class: 'apoyo'}, 'Va quien hace el negocio. A los demás no les sale ningún mensaje.'), h('ul', {class: 'lista'}, verMas('me-nuevos', nuevos.map(x => x.f()), 5))) : null,
    h('section', {class: 'seccion'}, h('h2', {}, 'Lo que preguntan'), h('p', {class: 'apoyo'}, 'Tus respuestas, listas para copiar. Lo que no está se anota y queda guardado para la próxima.'), buscador())];
}

/* ---------- ASISTENCIA ---------- */
async function tomado(e){ await rpc('me_evento_tomado', {p_evento: e.id}); evento(e.id).tomada = true; guardarM(); }
const vinoA = (id, e) => (M.asis[id] || []).some(a => a[0] === e.f && a[1] === e.h);
const invitadosA = e => [...new Set(M.envios.filter(v => v.ev === e.id && v.e === 'enviado').map(v => v.p))].filter(id => D.personas[id]);
function filaEvento(e){
  const inv = invitadosA(e), pasado = faltanMin(e) < 0, vn = Object.keys(D.personas).filter(id => vinoA(id, e)), de = inv.filter(id => vinoA(id, e)).length;
  const txt = !e.activo ? 'No hay esta vez.' : pasado || e.f === M.hoy ? (e.n || vn.length ? (e.n === 1 ? 'Vino 1' : 'Vinieron ' + (e.n || vn.length)) + (inv.length ? '; de tus ' + inv.length + ' invitados, ' + de : '') + '.' : e.tomada ? 'No vino nadie.' : inv.length ? 'Invitaste a ' + inv.length + '.' : '') : inv.length ? 'Ya invitaste a ' + inv.length + '.' : '';
  return h('div', {class: 'fila' + (e.activo ? '' : ' tenue')}, h('p', {class: 'apoyo chico'}, mayus(diaUi(e.f)) + ', ' + horaUi(e.h)), h('div', {class: 'item-cab'}, h('button', {class: 'quien', type: 'button', onclick: () => abrirHoja('evento', e.id)}, e.t)),
    h('p', {class: 'apoyo chico'}, [e.modo === 'zoom' ? 'Zoom' + (e.quien ? ' con ' + e.quien : '') : enOficinaE(e) ? '' : e.lugar, e.nota ? mayus(e.nota) : ''].filter(Boolean).map(punto).concat(txt || []).join(' ')),
    e.activo && e.modo !== 'zoom' && !e.tomada && !e.n && faltanMin(e) < 30 && e.f >= M.cfg.desde ? h('div', {class: 'acciones', style: 'margin-top:8px'}, h('button', {class: 'boton fuerte', type: 'button', onclick: () => abrirHoja('evento', e.id)}, 'Tomar asistencia')) : null);
}
const queCuentan = e => e.modo !== 'zoom' || zoomDe(lunesDe(e.f)) === e;
function vistaAsistencia(){
  const sems = [M.lunes, mas(M.lunes, 7)], de = l => M.eventos.filter(e => lunesDe(e.f) === l && queCuentan(e)).sort((a, b) => a.f + a.h < b.f + b.h ? -1 : 1), viejas = [...new Set(M.eventos.filter(e => e.f < M.lunes && e.f >= lunesDe(M.cfg.desde)).map(e => lunesDe(e.f)))].sort().reverse();
  const sec = (t, l) => { const xs = de(l); return h('section', {class: 'seccion'}, h('h2', {}, t), h('p', {class: 'apoyo'}, 'Del ' + semanaTxt(l) + '.'), xs.length ? h('div', {class: 'filas'}, xs.map(filaEvento)) : h('p', {class: 'vacio'}, 'No hay actividades.')); };
  return [sec('Esta semana', sems[0]), sec('La próxima', sems[1]), viejas.length ? h('details', {}, h('summary', {}, 'Semanas anteriores'), viejas.map(l => h('div', {class: 'filas'}, de(l).map(filaEvento)))) : null,
    h('p', {class: 'apoyo chico', style: 'margin-top:20px'}, 'A los nuevos les cuenta para sus 5 clases del Nivel Cero; a los demás, como visita. Las fechas y los horarios se cambian en el ', h('a', {href: HORARIO}, 'horario de Entrenamientos'), ', y aquí se ven igual.')];
}
function hojaEvento(id){
  if (!M) return [cabHoja('Actividad'), h('p', {class: 'cargando', role: 'status'}, 'Abriendo…')];
  const e = evento(id);
  if (!e) return null;
  const inv = invitadosA(e), puede = e.activo && e.f <= M.hoy, todos = van(), zoom = e.modo === 'zoom', cuenta = h('strong', {class: 'num'}), error = h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'});
  const n = () => { const k = Object.keys(D.personas).filter(x => vinoA(x, e)).length; cuenta.textContent = k ? (k === 1 ? 'Vino 1 persona' : 'Vinieron ' + k) : zoom ? 'Marca quién entró' : 'Marca quién vino'; };
  const fila = x => {
    const nv = nuevo(x), det = h('small', {class: 'apoyo'}), pinta = () => { const s = vinoA(x, e); b.setAttribute('aria-pressed', String(s)); est.textContent = s ? 'Vino ✓' : ''; const k = M.nuevos[x]; det.textContent = [inv.includes(x) ? 'Invitad' + (esM(x) ? 'o' : 'a') : '', enSus30(nv) && !zoom ? k.clases + ' de 5 clases' : ''].filter(Boolean).join(' · '); };
    const est = h('span', {class: 'cuantos'}), b = h('button', {class: 'asiste', type: 'button', onclick: async () => {
      const s = !vinoA(x, e); b.disabled = true; error.textContent = '';
      try {
        const r = await rpc('me_asistio', {p_evento: e.id, p_persona: x, p_presente: s}); M.asis[x] = (M.asis[x] || []).filter(a => !(a[0] === e.f && a[1] === e.h)); if (s) { M.asis[x].push([e.f, e.h, e.id, e.t, e.modo[0]]); M.asis[x].sort((a, b2) => a[0] + a[1] < b2[0] + b2[1] ? 1 : -1); }
        e.n = r.n; if (s) e.tomada = true; if (r.nuevo && M.nuevos[x]) Object.assign(M.nuevos[x], r.nuevo); guardarM(); pinta(); n(); contar();
      } catch (y) { error.textContent = mensajeError(y); }
      b.disabled = false; }}, h('span', {}, h('b', {}, nom(x)), det), est);
    pinta(); return b;
  };
  const extra = h('div', {}), c = h('input', {class: 'campo', type: 'search', placeholder: 'Agregar a alguien más', autocomplete: 'off', 'aria-label': 'Buscar a alguien más', oninput: () => { const w = limpia(c.value.trim()).split(/\s+/).filter(Boolean), xs = w.length ? Object.entries(D.personas).filter(([k, p]) => !p.yo && w.every(y => limpia(p.nombre + ' ' + (p.llaman || '')).includes(y))).slice(0, 8) : []; extra.replaceChildren(...xs.map(([k]) => fila(k))); }});
  n();
  const ya = Object.keys(D.personas).filter(x => vinoA(x, e) && !inv.includes(x) && !todos.includes(x));
  return [cabHoja(e.t, mayus(conDia(e.f)) + ', ' + horaUi(e.h) + ' · ' + (zoom ? 'Zoom' : enOficinaE(e) ? 'Oficina' : e.lugar || 'Falta el lugar') + (e.quien ? ' · ' + e.quien : '')),
    e.activo ? null : h('p', {class: 'aviso-error'}, 'Está apagada en el horario: esta vez no hay.'),
    faltanMin(e) > 0 ? [h('p', {class: 'apoyo chico'}, zoom ? 'El tema' : 'Qué haremos'), campoEvento(e, 'nota'), zoom ? [h('p', {class: 'apoyo chico', style: 'margin-top:8px'}, 'El enlace'), campoEvento(e, 'enlace')] : null] : null,
    puede ? [h('p', {class: 'cuenta-asistencia', role: 'status'}, cuenta), inv.length ? h('section', {class: 'seccion'}, h('h2', {}, 'Invitados'), h('div', {class: 'filas'}, inv.map(fila))) : null,
      h('section', {class: 'seccion'}, h('h2', {}, inv.length ? 'Los demás' : 'Quiénes van'), h('div', {class: 'filas'}, ya.concat(todos.filter(x => !inv.includes(x) && (zoom || donde(x) !== 'zoom'))).map(fila))), h('section', {class: 'seccion'}, h('h2', {}, 'Alguien más'), c, h('div', {class: 'filas'}, extra)), error,
      h('div', {class: 'acciones', style: 'margin-top:18px'}, h('button', {class: 'boton fuerte', type: 'button', onclick: async ev => { const b = ev.currentTarget; b.disabled = true; try { await tomado(e); aviso.textContent = 'Asistencia lista.'; cerrarHoja(); pintar(); } catch (y) { b.disabled = false; error.textContent = mensajeError(y); } }}, 'Listo, ya la tomé'))]
      : inv.length ? h('section', {class: 'seccion'}, h('h2', {}, 'Ya invitaste a ' + inv.length), h('div', {class: 'suma'}, inv.map(x => h('button', {class: 'boton', type: 'button', onclick: () => abrirHoja('persona', x)}, nom(x))))) : null];
}

/* ---------- EQUIPO ---------- */
const comoVa = id => { const fr = franja(id), d = donde(id), v = visitas(id)[0]; return [d === 'zoom' ? 'Solo Zoom' + (ciudad(id) ? ', ' + ciudad(id) : '') : d == null ? 'Falta saber de dónde es' : fr ? (fr.por === 'elegido' ? 'A la oficina ' : 'Viene más ') + franjaTxt(fr.k) : 'Sin asistencias anotadas', v ? 'última vez, el ' + fechaCorta(v[0]) : ''].filter(Boolean).join(' · '); };
function vistaEquipo(){
  const f = h('input', {class: 'campo', type: 'search', placeholder: 'Buscar a alguien de tu red', value: filtro, autocomplete: 'off', 'aria-label': 'Buscar a alguien', oninput: () => { filtro = f.value; ver(); }}), res = h('div', {});
  const fila = (id, t, der) => h('div', {class: 'fila'}, h('div', {class: 'item-cab'}, btnPersona(id), h('span', {class: 'item-que'}, der || '')), t ? h('p', {class: 'apoyo chico'}, t) : null);
  const res_ = id => lista([ppvDe(id, D.ind) ? mil(ppvDe(id, D.ind)) + ' pts' : '', (((D.afil || {})[D.ind] || {})[id] || []).length ? plural(D.afil[D.ind][id].length, 'afiliado', 'afiliados') : '']);
  const dice = id => { const x = me(id); return !x ? (porDecidir().includes(id) ? 'Por decidir' : 'No está en el motor') : x.e === 'dentro' ? 'Va' : x.e === 'pausa' ? 'En pausa' : 'Fuera'; };
  const ver = () => {
    const w = limpia(filtro.trim()).split(/\s+/).filter(Boolean);
    if (w.length) { const xs = Object.entries(D.personas).filter(([, p]) => !p.yo && w.every(y => limpia(p.nombre + ' ' + (p.llaman || '')).includes(y))).slice(0, 20); return res.replaceChildren(xs.length ? h('div', {class: 'filas'}, xs.map(([id]) => fila(id, '', dice(id)))) : h('p', {class: 'vacio'}, 'No hay nadie con ese nombre en tu red.')); }
    const v = van(), ofi = v.filter(id => donde(id) !== 'zoom'), zm = v.filter(id => donde(id) === 'zoom'), pd = porDecidir(), de = e => Object.keys(M.personas).filter(id => (me(id) || {}).e === e && D.personas[id]), pausa = de('pausa'), fuera = de('fuera');
    res.replaceChildren(...[
      h('section', {class: 'seccion'}, h('h2', {}, 'Van (' + v.length + ')'), h('p', {class: 'apoyo'}, 'A ellos les llegan los mensajes. Toca un nombre para cambiar su horario o sacarlo.'), h('h3', {class: 'sub'}, 'A la oficina y al Zoom (' + ofi.length + ')'), h('div', {class: 'filas'}, ofi.map(id => fila(id, comoVa(id), res_(id)))), zm.length ? [h('h3', {class: 'sub'}, 'Solo al Zoom (' + zm.length + ')'), h('div', {class: 'filas'}, zm.map(id => fila(id, ciudad(id), res_(id))))] : null),
      pd.length ? h('section', {class: 'seccion'}, h('h2', {}, 'Por decidir (' + pd.length + ')'), h('p', {class: 'apoyo'}, 'Los nuevos se deciden también en la bandeja.'), h('div', {class: 'filas'}, verMas('me-pd', pd.map(id => fila(id, (M.nuevos[id] ? 'Entró el ' + fechaCorta(M.nuevos[id].ini) : 'Con ficha') + (D.personas[id].pat ? ' · ' + (suyos(D.personas[id].pat) ? 'afiliación tuya' : deQuien(D.personas[id].pat)) : ''), '')), 8))) : null,
      pausa.length ? h('section', {class: 'seccion'}, h('h2', {}, 'En pausa (' + pausa.length + ')'), h('div', {class: 'filas'}, pausa.map(id => { const x = me(id); return fila(id, [MOTIVOS[x.m], x.det].filter(Boolean).join('. '), x.rev ? 'revisar el ' + fechaCorta(x.rev) : ''); }))) : null,
      fuera.length ? h('details', {}, h('summary', {}, 'Fuera (' + fuera.length + ')'), h('div', {class: 'filas'}, verMas('me-fuera', fuera.map(id => fila(id, MOTIVOS[me(id).m] || me(id).det || '', '')), 15))) : null].filter(Boolean));
  };
  ver();
  return [h('div', {style: 'margin-top:18px'}, f), res];
}
/* En la ficha de cada persona */
function enFicha(id){
  if (!M || suyos(id)) return null;
  const x = me(id), n = nuevo(id), hueco = h('div', {});
  const sale = () => { const det = h('input', {class: 'campo', maxlength: 200, placeholder: 'Qué pasó (opcional)', 'aria-label': 'Qué pasó'}); hueco.replaceChildren(h('p', {class: 'chico', style: 'margin:12px 0 8px'}, '¿Por qué sale?'), det, h('div', {class: 'acciones', style: 'margin-top:8px'}, [['no_hace_negocio'], ['solo_premio'], ['pidio_salir'], ['mala_experiencia']].map(([k]) => accion(MOTIVOS[k], () => estado_(id, k === 'mala_experiencia' ? 'pausa' : 'fuera', k, det.value, k === 'mala_experiencia' ? mas(M.hoy, M.cfg.revisar) : null), {dice: 'Ya no le salen mensajes.'}))), h('p', {class: 'apoyo chico', style: 'margin-top:8px'}, 'Con «mala experiencia» queda en pausa y te lo vuelvo a preguntar en un mes.')); det.focus(); };
  const cab = !x ? 'Todavía no decides si va.' : x.e === 'dentro' ? 'Va desde el ' + fechaLarga(x.desde) + '. ' + comoVa(id) + '.' : (x.e === 'pausa' ? 'En pausa: ' : 'Fuera: ') + (MOTIVOS[x.m] ? minus(MOTIVOS[x.m]) + '.' + (x.det ? ' ' + punto(x.det) : '') : x.det ? minus(punto(x.det)) : 'sin motivo anotado.') + (x.rev && x.e === 'pausa' ? ' Te lo pregunto el ' + fecha(x.rev) + '.' : '');
  const sel = (rot, ops, v, k) => h('label', {class: 'ajusta'}, h('span', {class: 'apoyo chico'}, rot), h('select', {class: 'campo', onchange: async ev => { const s = ev.target; s.disabled = true; try { await ajustar(id, {[k]: s.value}); aviso.textContent = 'Guardado.'; pintar(); pintarHoja(); contar(); } catch (e) { aviso.textContent = mensajeError(e); } s.disabled = false; }}, ops.map(([a, t]) => h('option', {value: a, selected: a === v}, t))));
  const linea = visitas(id).slice(0, 6).map(a => [a[0], 'Vino: ' + minus(a[3])]).concat((M.asis[id] || []).filter(a => a[4] === 'z').slice(0, 3).map(a => [a[0], 'Entró al Zoom']), M.temas.filter(t => t[0] === id).slice(-6).map(t => [enLima(t[2]), 'Le escribiste: ' + minus(t[1])])).sort((a, b) => a[0] < b[0] ? 1 : -1).slice(0, 6);
  const preg = h('input', {class: 'campo', maxlength: 400, placeholder: '¿Qué te preguntó?', 'aria-label': 'Algo que te preguntó y toca resolver'});
  return h('section', {class: 'seccion panel'}, h('h2', {}, 'En el motor'), h('p', {}, cab),
    enSus30(n) && x && x.e === 'dentro' ? h('div', {class: 'metas'}, bolas('Clases', Math.min(5, n.clases), 0, 5), h('p', {class: 'apoyo chico'}, 'Día ' + n.dia + ' de 30, hasta el ' + fecha(n.vence) + '. ' + deLaBotella(n))) : null,
    x && x.e === 'dentro' ? h('div', {class: 'ajustes'}, sel((esM(id) ? 'Lo' : 'La') + ' invitas', [['', 'Según su ciudad'], ['oficina', 'A la oficina'], ['zoom', 'Solo al Zoom']], x.d || '', 'donde'), donde(id) === 'zoom' ? null : sel('En qué horario', [['', 'Cuando más viene']].concat(FRANJAS), x.h || '', 'horario'), sel('Le hablas', (D.personas[id].trato ? [] : [['', 'Falta decidir']]).concat([['tú', 'De tú'], ['usted', 'De usted']]), D.personas[id].trato || '', 'trato')) : null,
    h('div', {class: 'acciones', style: 'margin-top:12px'}, !x || x.e === 'fuera' ? accion(x ? 'Que entre' : 'Entra', () => estado_(id, 'dentro'), {fuerte: true, dice: 'Entra al motor.'}) : x.e === 'pausa' ? accion('Ya vuelve', () => estado_(id, 'dentro'), {fuerte: true, dice: 'Vuelve, sin la bienvenida.'}) : null, !x ? accion('No va', () => estado_(id, 'fuera', 'no_hace_negocio'), {dice: 'Queda fuera.'}) : x.e === 'dentro' ? h('button', {class: 'boton', type: 'button', onclick: sale}, 'Sacar del motor') : null,
      x && x.e === 'dentro' && enSus30(n) && x.bv !== false && n.dia > 10 && !n.pasos.bv1 ? h('button', {class: 'boton', type: 'button', onclick: ev => { ev.currentTarget.disabled = true; const f = filaEnvio({p: id, c: 'bv:1', t: 'bv', k: 1, paso: 'bv1'}, {alTerminar: () => { pintar(); pintarHoja(); }}); hueco.replaceChildren(f); f.open = true; }}, 'Mandarle igual la bienvenida') : null), hueco,
    linea.length ? h('ul', {class: 'niveles'}, linea.map(([f, t]) => h('li', {}, h('span', {class: 'apoyo num'}, fechaCorta(f) + ' '), t))) : null,
    x && x.e === 'dentro' ? h('form', {class: 'campo-evento', style: 'margin-top:12px', onsubmit: async ev => { ev.preventDefault(); if (!preg.value.trim()) return; try { await preguntar(id, preg.value); preg.value = ''; aviso.textContent = 'Quedó en la bandeja.'; contar(); } catch (e) { aviso.textContent = mensajeError(e); } }}, preg, h('button', {class: 'boton', type: 'submit'}, 'A la bandeja')) : null);
}

/* ---------- TABLERO: la conversión se mide por actividad (vino) y por resultados (vendió o afilió) ---------- */
const deLaBotella = n => { const t = n.test || {}; return n.botella ? 'Ya tiene su botella.' : n.estado === 'logro' ? (n.ey ? 'Completó sus clases: su botella va con su Empiece Ya.' : t.e === 'aprobado' ? 'Aprobó su test: falta que recoja su botella.' : t.e === 'vencido' ? 'Se le venció el test.' : 'Completó sus clases: le falta su test' + (t.hasta ? ', hasta el ' + fecha(t.hasta) : '') + '.') : alcanza(n) ? 'Le faltan ' + (5 - n.clases) + ' para su botella.' : 'Ya no llega a las 5 clases.'; };
function comoFue(i){                                        // de los que van: quién tuvo resultados, quién solo vino y quién nada
  const fin = finDe(i), ini = mas(fin, -13), ids = van(), con = id => { const v = volDe(id, i); return ppvDe(id, i) > 0 || (v.todo || {}).ppv > 0; }, afil = id => (((D.afil || {})[i] || {})[id] || []).length, vn = id => visitas(id).some(a => a[0] >= ini && a[0] <= fin);
  return {ini, fin, n: ids.length, vendio: ids.filter(con), afilio: D.afil && D.afil[i] ? ids.filter(afil) : null, vino: fin >= M.cfg.desde ? ids.filter(vn) : null, resultado: ids.filter(id => con(id) || afil(id)), solo: ids.filter(id => !con(id) && !afil(id) && vn(id)), nada: ids.filter(id => !con(id) && !afil(id) && !vn(id))};
}
function vistaTablero(){
  const pl = plan(), hoyN = pl.filter(m => m.d === M.hoy).length, casos = casosDe().length, gr = delGrupo().tocan(), tomar = porTomar().length, c = comoFue(D.ind), ids = van(), por = n => (n / (c.n || 1) * 100).toFixed(1) + '%', sig = pl.find(m => m.d > M.hoy);
  const cuadro = (n, t, s, v, ancho) => h('a', {class: 'cuadro' + (ancho ? ' ancho' : ''), href: '#' + v}, h('strong', {class: 'num'}, n), h('span', {}, t), s ? h('small', {}, s) : null);
  const quienes = (cls, t, xs) => h('details', {class: 'bloque con-color'}, h('summary', {}, h('span', {}, h('i', {class: cls}), h('b', {}, t)), h('span', {class: 'cuantos'}, h('strong', {class: 'num'}, xs.length))), h('div', {class: 'resto suma'}, xs.length ? xs.map(id => h('button', {class: 'boton', type: 'button', onclick: () => abrirHoja('persona', id)}, nom(id))) : 'Nadie todavía.'));
  const sems = []; for (let l = M.lunes; l >= lunesDe(M.cfg.desde) && sems.length < 8; l = mas(l, -7)) sems.push(l);
  const porSemana = l => { const fin = mas(l, 6), vs = Object.entries(M.asis).flatMap(([id, as]) => as.filter(a => a[4] !== 'z' && a[0] >= l && a[0] <= fin).map(() => id)), inv = new Set(M.envios.filter(v => v.e === 'enviado' && v.c === 'oficina:' + l).map(v => v.p)); return {l, n: vs.length, gente: new Set(vs).size, inv: inv.size, de: [...inv].filter(id => vs.includes(id)).length}; }, ws = sems.map(porSemana), tope = Math.max(1, ...ws.map(w => w.n));
  const nuevos = ids.map(id => [id, nuevo(id)]).filter(([, n]) => n && (enSus30(n) || n.estado === 'logro' && !n.botella)).sort((a, b) => a[1].vence < b[1].vence ? -1 : 1);
  const pers = [3, 2, 1, 0].map(i => D.ind - i).map(i => [i, comoFue(i)]);
  return [h('section', {class: 'seccion'}, h('h2', {}, 'Hoy'), h('div', {class: 'cuadros tres-c'},
      cuadro(hoyN, hoyN === 1 ? 'mensaje por enviar' : 'mensajes por enviar', hoyN ? mayus(lista(ORDEN.map(t => [t, pl.filter(m => m.d === M.hoy && m.t === t).length]).filter(x => x[1]).map(([t, n]) => n + ' ' + DE_TIPO[t]))) + '.' : sig ? 'Lo siguiente, el ' + conDia(sig.d) : '', 'enviar', true), cuadro(casos, 'por decidir', gr ? 'Y ' + plural(gr, 'mensaje', 'mensajes') + ' para el grupo.' : '', 'bandeja'), cuadro(tomar, tomar === 1 ? 'asistencia por tomar' : 'asistencias por tomar', '', 'asistencia'))),
    h('section', {class: 'seccion'}, h('h2', {}, 'Cómo va tu equipo'), h('p', {class: 'apoyo'}, 'De las ' + c.n + ' personas que van, en el ' + P(D.ind) + ' (hasta el ' + fecha(D.periodo.hasta) + ').'),
      h('div', {class: 'pila', role: 'img', 'aria-label': c.resultado.length + ' vendieron o afiliaron, ' + c.solo.length + ' solo vinieron y ' + c.nada.length + ' todavía nada'}, c.resultado.length ? h('span', {class: 's-entregado', style: 'width:' + por(c.resultado.length)}) : null, c.solo.length ? h('span', {class: 's-camino', style: 'width:' + por(c.solo.length)}) : null),
      quienes('s-entregado', 'Vendieron o afiliaron', c.resultado), quienes('s-camino', 'Solo vinieron', c.solo), quienes('s-nada', 'Todavía nada', c.nada),
      h('div', {class: 'tres', style: 'margin-top:16px'}, [[c.vino ? c.vino.length : '—', 'vinieron a la oficina'], [c.vendio.length, 'vendieron'], [c.afilio ? c.afilio.length : '—', 'afiliaron']].map(([n, t]) => h('div', {}, h('strong', {class: 'num'}, n), h('span', {}, t))))),
    Facturas.enTablero(),
    h('section', {class: 'seccion'}, h('h2', {}, 'Visitas a la oficina'), h('p', {class: 'apoyo'}, 'Cada asistencia es una visita.' + (ws.some(w => w.n) ? '' : ' Se cuentan desde el ' + fecha(M.cfg.desde) + ': todavía no hay ninguna anotada.')),
      ws.some(w => w.n || w.inv) ? h('div', {class: 'metas', style: 'margin-top:12px'}, ws.map(w => h('div', {class: 'semana-v'}, h('div', {class: 'meta'}, h('span', {}, semanaTxt(w.l).replace(/ al /, '–')), h('span', {class: 'riel', role: 'img', 'aria-label': plural(w.n, 'visita', 'visitas')}, h('span', {class: 'lleno', style: 'width:' + (w.n / tope * 100).toFixed(1) + '%'})), h('span', {class: 'cuanto num'}, plural(w.n, 'visita', 'visitas'))), w.inv ? h('p', {class: 'apoyo chico'}, 'Invitaste a ' + w.inv + ' y ' + (w.de === 1 ? 'vino 1' : 'vinieron ' + w.de) + '.') : null))) : null),
    nuevos.length ? h('section', {class: 'seccion'}, h('h2', {}, 'En sus primeros 30 días (' + nuevos.length + ')'), h('div', {class: 'filas'}, nuevos.map(([id, n]) => { const e = D.empiece.find(x => x.p === id && !x.gano_antes), f = e && e.hoy.f[0], fx = f && Object.assign({}, f); if (fx) delete fx.n; return h('div', {class: 'fila'}, h('div', {class: 'item-cab'}, btnPersona(id), h('span', {class: 'item-que'}, enSus30(n) ? 'día ' + n.dia + ' de 30' : 'terminó sus 30 días')), h('div', {class: 'metas'}, donde(id) === 'zoom' ? null : bolas('Clases', Math.min(5, n.clases), 0, 5)), donde(id) === 'zoom' ? h('p', {class: 'apoyo chico'}, 'Solo por Zoom, desde ' + (ciudad(id) || 'fuera') + '.') : h('p', {class: 'apoyo chico'}, deLaBotella(n)), e ? h('p', {class: 'chico'}, 'Empiece Ya: ' + (e.n ? 'ya ganó el nivel ' + ROMANO[e.n] : mil(e.hoy.ppv) + ' puntos y ' + plural(e.hoy.af.length, 'afiliado', 'afiliados')) + (fx ? '. Le ' + faltaVerbo(fx) + ' ' + faltaTxt(fx).replace(' en ventas personales', '') + (e.n ? ' para el ' + ROMANO[f.n] : '') : '') + '.') : null); }))) : null,
    h('section', {class: 'seccion'}, h('h2', {}, 'Período a período'), h('p', {class: 'apoyo'}, 'Los mismos ' + c.n + ' que van hoy.'), h('table', {class: 'tabla num'}, h('thead', {}, h('tr', {}, ['Período', 'Vendieron', 'Afiliaron', 'Vinieron'].map(t => h('th', {}, t)))), h('tbody', {}, pers.map(([i, x]) => h('tr', {}, h('td', {}, P(i) + (i === D.ind ? ' (va)' : '')), h('td', {}, x.vendio.length), h('td', {}, x.afilio ? x.afilio.length : '—'), h('td', {}, x.vino ? x.vino.length : '—'))))))];
}

/* ---------- arranque y avisos ---------- */
const delGrupo = () => { try { return Grupo; } catch (e) { return {cargar: async () => {}, vista: () => null, tocan: () => 0}; } };            // grupo.js: si no cargó, lo demás sigue
function cuentas(){ if (!M || !D) return {}; try { return {enviar: plan().filter(m => m.d === M.hoy && !envioDe(m)).length, bandeja: casosDe().length + delGrupo().tocan(), asistencia: porTomar().length}; } catch (e) { return {}; } }
function contar(){ const c = cuentas(); document.querySelectorAll('.pestanas [data-cuenta]').forEach(x => { const n = c[x.dataset.cuenta] || 0; x.textContent = n || ''; x.classList.toggle('oculto', !n); }); }
function repinta(){ if (!D || !M && !falla) return; if (Motor.vistas[ruta().v] && !app.querySelector('.bloque[open] .resto')) pintar(); else contar(); }       // no le cierra el mensaje que está leyendo
async function cargar(forzar){
  if (pidiendo) return; pidiendo = true;
  const partes = Promise.all([Facturas.cargar(), delGrupo().cargar()]);                                        // si fallan, el motor sigue sin esa parte
  if (!M && !forzar) { M = leer(K_M, sessionStorage); if (M) repinta(); }
  try { const x = await rpc('me_datos'); await partes; M = x; falla = ''; reglas = null; pideReglas = null; guardarM(); } catch (e) { falla = e.status === 401 ? '' : mensajeError(e); }
  pidiendo = false;
  if (D) { if (forzar && Motor.vistas[ruta().v]) pintar(); else repinta(); if (ruta().hoja && ['persona', 'evento'].includes(ruta().hoja.tipo)) pintarHoja(); }
}
const conDatos = f => () => M ? [falla ? h('p', {class: 'aviso-error', role: 'alert'}, falla) : null, f()] : falla ? h('div', {class: 'aviso-error', role: 'alert'}, h('p', {}, falla), h('p', {style: 'margin-top:8px'}, h('button', {class: 'boton', type: 'button', onclick: () => cargar(true)}, 'Reintentar'))) : h('p', {class: 'cargando', role: 'status'}, 'Armando la semana…');
return {
  vistas: {tablero: conDatos(vistaTablero), enviar: conDatos(vistaEnviar), bandeja: conDatos(vistaBandeja), asistencia: conDatos(vistaAsistencia), equipo: conDatos(vistaEquipo),
    facturas: conDatos(() => [Facturas.chips('facturas'), Facturas.vistas.facturas()]), declaraciones: conDatos(() => [Facturas.chips('declaraciones'), Facturas.vistas.declaraciones()])},
  util: {get M(){ return M; }, numero, donde, mas, sem, lunesDe, enLima, diaUi, cuandoEs, saluda, deTu, dentro, van, accion, caso, visto, oculto, filaEnvio, contar, porDecidir: () => casosDe().length + delGrupo().tocan(),
    evento, horaUi, aLas, notaDe, lugarTxt, enOficinaE, campoEvento, alto, enIphone, enTelefono, compartible, compartir},
  cargar, contar, cuentas, enFicha, hojaEvento, reporteEnviado, plan, armar,
  /* ¿Va en el motor? null mientras no se sabe. En pausa: tampoco se la nombra en el mensaje de otros */
  va: id => M ? dentro(id) : null, enPausa: id => !!M && (me(id) || {}).e === 'pausa',
  anotarReporte: (rep, id, texto, e, original) => anotar({p: id, c: claveRep(rep), t: 'reporte', rep}, texto, e || 'enviado', original),
  avisado: (id, tema, en) => { if (M) { M.temas.push([id, tema, en]); guardarM(); } },
  noVaReporte: (rep, id) => !!M && M.envios.some(v => v.p === id && v.c === claveRep(rep) && v.e === 'no_va'),
  quitar: async (rep, id) => { const v = M.envios.find(y => y.p === id && y.c === claveRep(rep)); if (v) { await rpc('me_enviar_deshacer', {p_id: v.id}); M.envios = M.envios.filter(y => y !== v); guardarM(); contar(); } },
  get listo(){ return !!M; }
};
})();

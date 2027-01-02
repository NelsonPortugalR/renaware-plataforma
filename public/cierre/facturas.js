/* Motor de equipo · Las facturas y las declaraciones del equipo. Se carga después de motor.js y usa sus piezas (Motor.util) con los datos de me_facturas().
   La primera vez, cómo sacar su RUC; si ya facturó, su descripción; si no factura, un recordatorio a la semana siguiente. A quien le facturamos nosotros,
   primero la factura y después el aviso de cuándo le pagan. Y la declaración del mes y la anual, según el último dígito de su RUC.
   Las frases de la primera vez son las que Nelson aprobó en diciembre de 2026: [a|b] es «tú» o «usted». Si esto no carga, el motor sigue igual. */
'use strict';
const Facturas = (() => {
const U = Motor.util, K_F = 'rw_cierre_facturas', PORTAL = 'https://renaware-facturacion.pages.dev', CHIPS = [['bandeja', 'Pendientes'], ['facturas', 'Facturas'], ['declaraciones', 'Declaraciones']];
let F = null, falla = '', recien = null;

/* ---------- qué tiene cada quien ---------- */
/* f: [id, semana, neto, total, detracción, descripción, cuántas veces se le dijo, cuándo fue la última, qué se le dijo] */
const hoy = () => U.M.hoy;
const soles = v => 'S/ ' + Number(v || 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const de = id => (F && F.p[id]) || {}, aj = id => de(id).s || {}, pend = id => de(id).f || [];
const suma = fs => Math.round(fs.reduce((s, f) => s + Number(f[2]), 0) * 100) / 100;
const semDe = f => Number(String(f[1]).split('/')[0]);
const semanas = fs => (fs.length === 1 ? 'semana ' : 'semanas ') + lista(fs.map(f => String(semDe(f))));
const conDetr = fs => fs.some(f => Number(f[4]) > 0);
const tipo = id => { const x = de(id), s = aj(id); return s.emite === 'nosotros' ? 'nosotros' : s.primera || !x.n && !x.r && !s.ruc_en ? 'primera' : 'ya'; };
const recibe = id => D.personas[aj(id).avisar_a] ? aj(id).avisar_a : id;
const va = id => { const e = aj(id).escribir; return e !== false && (e === true || U.dentro(id)); };         // los del motor y los que Nelson agregó
const alcanza = id => pend(id).length > 0 && suma(pend(id)) >= (F.cfg.monto_minimo || 0);
const todos = () => F && D ? Object.keys(F.p).filter(id => D.personas[id]) : [];
const nuestras = () => todos().filter(id => tipo(id) === 'nosotros' && pend(id).length).sort((a, b) => suma(pend(b)) - suma(pend(a)));
const porAvisar = () => todos().filter(id => tipo(id) !== 'nosotros' && va(id) && alcanza(id));
const elegibles = () => todos().filter(id => tipo(id) !== 'nosotros' && !va(id) && aj(id).escribir == null && alcanza(id)).sort((a, b) => suma(pend(b)) - suma(pend(a)));
const avisos = id => Math.max(0, ...pend(id).map(f => f[6] || 0));
const ultimo = id => pend(id).map(f => f[7]).filter(Boolean).sort().pop() || null;
const recuerda = id => pend(id).every(f => f[6] && f[8] === tipo(id));                                      // ya se le dijo todo: lo que va es un recordatorio

/* ---------- cuándo le toca ---------- */
const mayor = (...xs) => xs.sort().pop(), menor = (...xs) => xs.sort()[0];
const rango = (a, b) => { const xs = []; for (let d = a; d <= b && xs.length < 40; d = U.mas(d, 1)) xs.push(d); return xs; };
/* Las comisiones salen con el PDF de la semana, que Rena Ware manda los viernes en la tarde o, si es feriado, el siguiente día útil (Nelson, 1/1/2027: mejor esperarlo).
   Desde ese viernes todos esperan al nuevo, y sus mensajes salen al día siguiente del que le toca llegar, o el día en que se carga, si llega después */
const semCuadro = n => (n - 1) % 52 + 1, cuadro = () => F.cuadro || {};
const igual = () => !!F.cuadro && U.oculto('igual:' + F.cuadro.n);                                          // «Que salgan igual», sin esperarlo
const espera = () => !!cuadro().hasta && hoy() >= U.mas(cuadro().hasta, 9) && !igual();
const conElNuevo = () => mayor(U.mas(cuadro().llega || hoy(), 1), U.mas(hoy(), 1));
const abre = () => espera() ? conElNuevo() : mayor('0', cuadro().sale || '0', cuadro().en ? U.enLima(cuadro().en) : '0');
const llegoDespues = t => !!cuadro().en && new Date(cuadro().en) > new Date(t);
/* Desde qué día se le puede hablar; null si dijo que ya la emitió y toca comprobarlo con el PDF que sigue. A quien ya factura se le recuerda recién con el siguiente: antes no se sabe si ya la emitió */
function desde(id){
  const s = aj(id), u = ultimo(id), fs = pend(id);
  if (s.dijo_en && !llegoDespues(s.dijo_en)) return null;
  if (!u || fs.some(f => !f[6])) return abre();
  const d = U.enLima(u), sinSaber = tipo(id) === 'ya' && fs.some(f => f[8] === 'ya') && !llegoDespues(u) && !igual();
  return mayor(U.mas(d, F.cfg.espera || 5), U.mas(U.lunesDe(d), 7), abre(), sinSaber ? conElNuevo() : '');
}
const finDeposito = f => U.mas(f, {0: 3, 1: 4, 2: 3, 3: 2, 4: 6, 5: 5, 6: 4}[U.sem(f)]);                     // el viernes de esa semana o el miércoles de la otra
/* La declaración: qué día vence la suya y si todavía la debe */
const meses = () => Object.keys(F.venc || {}).sort();
const nomMes = k => MESES[Number(k.slice(5, 7)) - 1];
const vence = (id, k) => { const d = de(id).d, v = (F.venc || {})[k] || {}, g = d == null ? null : Object.keys(v).find(x => x.split('-').includes(d)); return g ? v[g] : null; };
const debe = (id, k) => { const x = de(id), b = aj(id).baja; return !!x.i && x.i <= k && !(b && b.slice(0, 7) < k) && !(x.dm || {})[k]; };
const antesDe = id => aj(id).antes === true || (de(id).pri || '9') < F.cfg.anual.anio + '-01';
const venceAnual = id => { const d = de(id).d; return d == null ? null : ((antesDe(id) ? F.cfg.anual.ampliado : F.cfg.anual.general) || {})[d] || null; };
const debeAnual = id => Number(de(id).an) > 0 && !de(id).da && !aj(id).primera;                                                 // facturó ese año: la presenta aunque ya no facture o haya dado de baja su RUC
/* Dos avisos: unos días antes y la víspera. Si la víspera cae domingo, el sábado */
function ventanas(f, [a, b]){ let v = U.mas(f, -b); if (!U.sem(v)) v = U.mas(v, -1); return [[U.mas(f, -a), U.mas(v, -1)], [v, f]]; }
const msgMes = (id, k, n) => ({p: recibe(id), c: 'declara:' + k + (n > 1 ? ':2' : '') + (recibe(id) === id ? '' : ':' + id), t: 'declara', que: 'mensual', k, n, f: vence(id, k), de: [id]});
const msgAnual = (id, n) => ({p: recibe(id), c: 'anual:' + F.cfg.anual.anio + (n > 1 ? ':2' : '') + (recibe(id) === id ? '' : ':' + id), t: 'declara', que: 'anual', n, f: venceAnual(id), de: [id]});
/* Lo que emitimos nosotros y todavía no se le dice, una vez por cada día en que se emitió */
function emitidas(id, es){
  const g = new Map(), r = recibe(id); (de(id).x || []).filter(x => !x[6]).forEach(x => g.set(x[1], (g.get(x[1]) || []).concat([x])));
  return [...g].filter(([f]) => finDeposito(f) >= hoy()).map(([f, xs]) => {
    const base = 'emitida:' + f + (r === id ? '' : ':' + id); let c = base, k = 2;
    while (es.some(v => v.c === c)) { if (es.some(v => v.c === c && v.e === 'no_va')) return null; c = base + ':' + k++; }
    return {p: r, c, t: 'factura', que: 'emitida', o: 0, f, xs, de: [id]};
  }).filter(Boolean);
}
const tocaSegundo = (id, es) => { const s = aj(id); return !!s.ruc_en && tipo(id) === 'ya' && va(id) && pend(id).length > 0 && entre(s.ruc_en, hoy()) <= 10 && !((de(id).ult || '') >= s.ruc_en) && !es.some(v => v.c === 'ruc:' + id); };
const msgSegundo = id => ({p: recibe(id), c: 'ruc:' + id, t: 'factura', que: 'segundo', o: 1, de: [id]});

/* ---------- para el plan de Enviar ---------- */
let grupos = null;
function deQuienes(r){
  if (!grupos || grupos.F !== F || grupos.D !== D) { grupos = {F, D, m: new Map()}; todos().forEach(id => { const k = recibe(id); grupos.m.set(k, (grupos.m.get(k) || []).concat([id])); }); }
  return grupos.m.get(r) || [];
}
const chats = () => { if (!F || !D) return []; deQuienes(''); return [...grupos.m.keys()]; };
/* pronto: lo que acaba de pasar, va hoy mismo. declara: con su fecha. pide: las comisiones pendientes, un mensaje por semana */
function poner(fase, r, pon, es){
  if (!F) return;
  const ids = deQuienes(r), h0 = hoy(), hecho = c => es.some(v => v.c === c), noVa = c => es.some(v => v.c === c && v.e === 'no_va');
  if (!ids.length) return;
  if (fase === 'pronto') {
    const d = U.sem(h0) ? h0 : U.mas(h0, 1);
    ids.forEach(id => { emitidas(id, es).forEach(m => pon(m, [d], true)); if (tocaSegundo(id, es)) pon(msgSegundo(id), [d], true); });
  } else if (fase === 'declara') {
    const dos = (f, av, hacer) => { if (!f || f < h0) return; const [a, b] = ventanas(f, av), m1 = hacer(1), m2 = hacer(2); if (h0 <= a[1] && !hecho(m1.c)) pon(m1, rango(mayor(h0, a[0]), a[1])); if (!hecho(m2.c) && !noVa(m1.c)) pon(m2, rango(mayor(h0, b[0]), b[1]), true); };
    ids.forEach(id => { if (va(id)) meses().forEach(k => { if (debe(id, k)) dos(vence(id, k), F.cfg.mensual.avisos, n => msgMes(id, k, n)); }); if (debeAnual(id)) dos(venceAnual(id), F.cfg.anual.avisos, n => msgAnual(id, n)); });
  } else {
    const xs = ids.filter(id => va(id) && tipo(id) !== 'nosotros' && alcanza(id)).map(id => [id, desde(id)]).filter(x => x[1]);
    for (const l of [U.M.lunes, U.mas(U.M.lunes, 7)]) {
      const fin = U.mas(l, 5), c = 'factura:' + l, tocan = xs.filter(x => x[1] <= fin);
      if (!tocan.length || hecho(c)) continue;
      const base = mayor(l, menor(...tocan.map(x => x[1]))), rec = tocan.filter(x => x[1] <= base).every(x => recuerda(x[0])), ini = mayor(h0, base);
      let ult = U.mas(cuadro().hasta || fin, 8); while (ult < ini) ult = U.mas(ult, 7);                        // hasta el jueves: el viernes ya toca el PDF que sigue
      const tope = menor(fin, ult);
      const d = rec ? menor(tope, mayor(ini, U.mas(base, U.numero(r) % 3))) : ini;                             // los recordatorios se reparten en tres días, de lunes a miércoles si no hubo que esperar: no salen todos juntos y alcanzan el pago de esa semana
      if (pon({c, t: 'factura', que: 'pide', o: rec ? 3 : 2, de: orden(tocan.filter(x => x[1] <= d).map(x => x[0]), r)}, rango(d, tope).concat(rango(ini, U.mas(d, -1)), rango(U.mas(tope, 1), fin)))) break;
    }
  }
}
const orden = (ids, r) => ids.slice().sort((a, b) => (b === r) - (a === r) || suma(pend(b)) - suma(pend(a)));
/* El mensaje de esta semana para alguien, aunque todavía no le toque: para mandarlo cuando él quiera */
const pideAhora = r => ({p: r, c: 'factura:' + U.M.lunes, t: 'factura', que: 'pide', de: orden(deQuienes(r).filter(id => va(id) && tipo(id) !== 'nosotros' && alcanza(id)), r)});

/* ---------- los textos ---------- */
function hola(r){                                          // «Buenos días estimada Rosa! », con su saludo de siempre
  const s = U.saluda(r), q = /buen[oa]s (días|tardes|noches)/i, n = /^buen/i.test(s) ? s.replace(q, '').trim() : s.split(q)[0].replace(/[,\s]+$/, '');
  return mayus(saludoDeHora()) + ' ' + n.replace(/^Estimad/, 'estimad') + '! ';
}
const comision = (fs, su, {nueva, sem} = {}) => { const p = fs.length > 1; return su + (p ? 's ' : ' ') + (nueva ? p ? 'primeras ' : 'primera ' : '') + (p ? 'comisiones' : 'comisión') + ': ' + soles(suma(fs)) + ' + IGV' + (sem && !p ? ' de la semana ' + semDe(fs[0]) : ''); };
const cada = fs => fs.map(f => 'Semana ' + semDe(f) + ': ' + soles(f[2]) + ' + IGV\n' + f[5]).join('\n\n');
const detalle = (fs, su) => fs.length > 1 ? 'Va una factura por cada semana, con esta descripción:\n\n' + cada(fs) : 'La descripción para ' + su + ' factura es:\n' + fs[0][5];
const enDic = () => hoy().slice(5, 7) === '12' ? ' Es importante hacerlo antes del 31 de diciembre, porque Rena Ware no paga comisiones de años anteriores.' : '';
const conVideo = id => aj(id).apoyo !== false && ((de(id).n || 0) < 3 || !de(id).ult || entre(de(id).ult, hoy()) > 90);      // a quien factura seguido no hace falta
const ayudo = varios => varios ? '[Avísame|Avíseme] si tienen dudas sobre cómo facturar o si desean que los apoye facturando 🙌🏼' : '[Avísame si tienes|Avíseme si tiene] dudas sobre cómo facturar o si [deseas|desea] que [te|le] apoye facturando 🙌🏼';
const siEmitio = (id, la, otro) => igual() && !llegoDespues(ultimo(id)) ? 'Si ya ' + la + (otro ? ' emitió, me avisan' : ' [emitiste|emitió], me [avisas|avisa]') + ' para anotarlo. ' : '';
const dijo = id => { const s = aj(id); return !!s.dijo_en && llegoDespues(s.dijo_en) && !(ultimo(id) > s.dijo_en); };                                     // dijo que la emitió y el cuadro la sigue mostrando
/* Qué le falta a quien factura por primera vez. Si ya tiene RUC, es de otro negocio: falta dejarlo listo */
const falta = (id, su, det) => (det ? 'faltan ' : 'falta ') + (de(id).r ? 'dejar listo' + (det ? 's ' : ' ') : '') + su + ' RUC' + (det ? ' y ' + su + ' cuenta de detracciones' : '');
/* Lo de quien recibe el mensaje */
function suyo(id){
  const fs = pend(id), p = fs.length > 1, la = p ? 'las' : 'la', det = conDetr(fs), rec = recuerda(id), ayuda = aj(id).apoyo !== false;
  const otra = avisos(id) % 2 === 0;                       // el recordatorio se dice de dos maneras: así no llega el mismo texto cada semana
  if (tipo(id) === 'primera' && rec && otra) return '[Tu|Su]' + (p ? 's comisiones siguen listas' : ' comisión sigue lista') + ' para cobrar: ' + soles(suma(fs)) + ' + IGV, solo ' + falta(id, '[tu|su]', det) + '.' + enDic() + '\n\nSi algún paso [se te complica|se le complica], ' + (U.dentro(id) && U.donde(id) === 'oficina' ? '[te|' + (esM(id) ? 'lo' : 'la') + '] esperamos en la oficina y lo vemos ' + 'juntos' : 'me [avisas|avisa] en cuál y lo vemos') + '. Y la factura, si [deseas|desea], [te|se] ' + la + ' hacemos nosotros 💪🏼';
  if (tipo(id) === 'primera') return rec
    ? '[Te|Le] recuerdo ' + comision(fs, '[tu|su]') + ', solo ' + falta(id, '[tu|su]', det) + ' para poder cobrar' + la + '.' + enDic() + '\n\n[Te|Le] dejo otra vez el video con los pasos, si en alguno [te complicas|se complica] me [avisas|avisa] y lo vemos.\n\nY apenas ' + (det ? 'los' : 'lo') + ' [tengas|tenga], si [deseas|desea] [te|se] ' + la + ' facturamos nosotros 🙌🏼'
    : 'Felicitaciones por ' + comision(fs, '[tu|su]', {nueva: !de(id).n}) + '.\n\nPara cobrar' + la + ', [te|le] paso un video con los pasos para sacar [tu|su] RUC y poder emitir [tu|su]' + (p ? 's facturas' : ' factura') + '.' + enDic() + '\n\nApenas [tengas|tenga] [tu|su] RUC' + (det ? ' y [tu|su] cuenta de detracciones' : '') + ' me [avisas|avisa] para [indicarte|indicarle] cómo facturar, o si [deseas|desea] [te|se] ' + la + ' facturamos nosotros 🙌🏼';
  if (dijo(id)) return 'En el cuadro de Rena Ware [tu|su] comisión todavía sale pendiente: ' + soles(suma(fs)) + ' + IGV de la' + (p ? 's' : '') + ' ' + semanas(fs) + '.\n\nSi ya ' + la + ' [emitiste|emitió], [envíame|envíeme] el PDF y lo reviso con ellos 🙌🏼';
  return rec
    ? (otra ? '[Tu|Su]' + (p ? 's comisiones siguen pendientes' : ' comisión sigue pendiente') + ': ' + soles(suma(fs)) + ' + IGV' + (p ? '' : ' de la semana ' + semDe(fs[0])) + '. Con ' + (p ? 'las facturas' : 'la factura') + ' ya ' + la + ' [cobras|cobra].' : '[Te|Le] recuerdo [tu|su]' + (p ? 's comisiones pendientes' : ' comisión pendiente') + ': ' + soles(suma(fs)) + ' + IGV' + (p ? '' : ' de la semana ' + semDe(fs[0])) + ', solo ' + (p ? 'faltan las facturas' : 'falta la factura') + ' para que ' + la + ' [cobres|cobre].') + enDic() + '\n\n' + detalle(fs, '[tu|su]') + '\n\n' + siEmitio(id, la) + (ayuda ? 'Si [deseas|desea] que ' + la + ' facturemos nosotros, me [avisas|avisa] 🙌🏼' : 'Cualquier duda me [avisas|avisa] 🙌🏼')
    : 'Felicitaciones por ' + comision(fs, '[tu|su]', {sem: true}) + '.' + enDic() + '\n\n' + detalle(fs, '[tu|su]') + '\n\n' + (conVideo(id) ? '[Te|Le] paso también el video con los pasos para facturar. ' : '') + (ayuda ? ayudo() : 'Cualquier duda me [avisas|avisa] 🙌🏼');
}
/* Lo de otra persona, que se le dice a quien la ayuda */
function ajeno(id, primero){
  const fs = pend(id), p = fs.length > 1, la = p ? 'las' : 'la', det = conDetr(fs), rec = recuerda(id), sabe = aj(id).sabe_ruc, ayuda = aj(id).apoyo !== false, o = esM(id) ? 'o' : 'a';
  const abre = rec ? (primero ? '[Te|Le] recuerdo ' : 'Y [te|le] recuerdo también ') + (p ? 'las comisiones ' : 'la comisión ') + (tipo(id) === 'ya' ? 'pendiente' + (p ? 's ' : ' ') : '') + deQuien(id) + ': ' + soles(suma(fs)) + ' + IGV' + (tipo(id) === 'ya' && !p ? ' de la semana ' + semDe(fs[0]) : '') : 'Felicitaciones ' + (primero ? '' : 'también ') + aQuien(id) + ' por ' + comision(fs, 'su', {nueva: tipo(id) === 'primera' && !de(id).n, sem: tipo(id) === 'ya'});
  if (tipo(id) === 'primera') {
    if (rec) return abre + ', solo ' + falta(id, 'su', det || sabe) + ' para poder cobrar' + la + '.' + enDic() + (sabe ? '\n\n[Apóyal|Apóyel]' + o + ' con eso, y apenas los tenga me avisan 💪🏼' : '\n\n[Te|Le] dejo otra vez el video con los pasos, si en alguno se complica me avisan y lo vemos.\n\nY apenas ' + (det ? 'los' : 'lo') + ' tenga, si desean se ' + la + ' facturamos nosotros 🙌🏼');
    return abre + '.\n\n' + (sabe ? 'Para cobrar' + la + ' necesita su RUC y su cuenta de detracciones. [Tú ya sabes|Usted ya sabe] cómo se sacan, [apóyal|apóyel]' + o + ' con eso.' + enDic() + '\n\nApenas los tenga me avisan para indicarle cómo facturar 🙌🏼'
      : 'Para cobrar' + la + ', [te|le] paso un video con los pasos para que saque su RUC y pueda emitir su' + (p ? 's facturas' : ' factura') + '.' + enDic() + '\n\nApenas ' + (det ? 'tenga su RUC y su cuenta de detracciones' : 'lo tenga') + ' me avisan para indicarle cómo facturar, o si desean se ' + la + ' facturamos nosotros 🙌🏼');
  }
  return abre + (rec ? ', solo ' + (p ? 'faltan las facturas' : 'falta la factura') + ' para que ' + la + ' cobre' : '') + '.' + enDic() + '\n\n' + detalle(fs, 'su') + '\n\n' + (rec ? siEmitio(id, la, true) + 'Si desean que ' + la + ' facturemos nosotros, me avisan 🙌🏼' : ayuda ? ayudo(true) : 'Cualquier duda me avisan 🙌🏼');
}
function segundo(m){                                       // avisó que ya tiene su RUC
  const id = m.de[0], fs = pend(id), p = fs.length > 1, la = p ? 'las' : 'la', otro = id !== m.p, su = otro ? 'su' : '[tu|su]', det = fs.filter(f => Number(f[4]) > 0), C = F.cliente || {};
  const quien = otro ? 'Felicitaciones ' + aQuien(id) + ', que ya ' + (de(id).r ? 'puede facturar' : 'tiene su RUC') + '!' : 'Felicitaciones, ya [tienes tu|tiene su] RUC!';
  const cliente = 'Cliente: Rena Ware del Perú, RUC ' + (C.ruc || '[falta]');
  return hola(m.p) + quien + (aj(id).sabe_ruc ? '' : ' [Te|Le] paso un video con los pasos para facturar.') + '\n\n'
    + (p ? 'Va una factura por cada semana:\n\n' + cada(fs) + '\n\n' + cliente + (det.length ? '\nLa' + (det.length > 1 ? 's' : '') + ' de la' + (det.length > 1 ? 's' : '') + ' ' + semanas(det) + ' lleva' + (det.length > 1 ? 'n' : '') + ' detracción: comisión mercantil, 10%' : '')
      : mayusT(su) + ' factura va así:\n\nDescripción: ' + fs[0][5] + '\nMonto sin IGV: ' + soles(fs[0][2]) + (det.length ? '\nDetracción: sí, comisión mercantil, 10%' : '') + '\n' + cliente)
    + '\n\n' + (otro ? 'Hay que emitir' + la : '[Emíte|Emíta]' + la) + ' y ' + (otro ? 'enviar' : '[envía|envíe]') + (p ? ' los PDF' : ' el PDF') + ', con ' + su + 's números de cuenta, a ' + (C.correo || 'asesoresrw@renaware.com') + '. ' + ayudo(otro);
}
const mayusT = t => t === '[tu|su]' ? '[Tu|Su]' : mayus(t);
/* Qué días deben pagarle, con su número: «entre el miércoles 6 y viernes 8» */
const pagan = f => String((F.cfg.deposito || {})[U.sem(f)] || 'en los próximos días').replace(/lunes|martes|miércoles|jueves|viernes/g, d => { for (let i = 1; i < 8; i++) { const x = U.mas(f, i); if (DIAS[U.sem(x)] === d) return d + ' ' + dia(x).getDate(); } return d; });
function emitida(m){
  const id = m.de[0], otro = id !== m.p;
  return hola(m.p) + (otro ? 'La comisión ' + deQuien(id) + ' fue de ' : 'Felicitaciones, [tu|su] comisión fue de ') + soles(suma(m.xs)) + ' + IGV. Ya lo facturamos: ' + pagan(m.f) + ' deben ' + (otro ? 'depositarle' : '[depositarte|depositarle]') + '.\n\n[Recuerda|Recuerde] separar el 18% que Rena Ware deposita adicional a ' + (otro ? 'sus' : '[tus|sus]') + ' comisiones para el IGV 🙌🏼';
}
const cuandoVence = f => entre(hoy(), f) <= 1 ? U.cuandoEs(f) : 'el ' + conDia(f);
const contador = id => de(id).k === 'externa' ? '[tu|su] contador' : 'el contador', alContador = id => de(id).k === 'externa' ? 'a [tu|su] contador' : 'al contador';
const esPrimera = (id, k) => (aj(id).ruc_en || '').slice(0, 7) === k, parecePrimera = (id, k) => !aj(id).ruc_en && de(id).pri === k;      // la primera después de sacar su RUC
function mensual(m){
  const id = m.de[0], otro = id !== m.p, mes = nomMes(m.k), cero = !(de(id).m || {})[m.k], la = otro ? 'la declaración de ' + mes + ' ' + deQuien(id) : '[tu|su] declaración de ' + mes, con = otro ? 'su contador' : contador(id);
  if (m.n > 1) return hola(m.p) + mayus(cuandoVence(m.f)) + ' vence ' + la + '.\n\nSi ya ' + (otro ? 'la presentó' : 'la [presentaste|presentó]') + ', me [avisas|avisa] para anotarlo. Si falta, hoy mismo hay que escribirle ' + (otro ? 'a su contador' : alContador(id)) + ' para presentarla' + (cero ? ', aunque sea en cero, y evitar la multa' : ' y pagar el impuesto a tiempo') + ' 💪🏼';
  return hola(m.p) + '[Te|Le] recuerdo que ' + la + ' vence el ' + conDia(m.f) + '.\n\n' + (esPrimera(id, m.k) ? 'Es la primera y la más importante, porque ahí queda fijado ' + (otro ? 'su' : '[tu|su]') + ' régimen. ' : '')
    + (cero ? 'Si en ' + mes + ' no ' + (otro ? 'facturó' : '[facturaste|facturó]') + ', igual se presenta, en cero, así ' + (otro ? 'evita' : '[evitas|evita]') + ' una multa. [Coordina|Coordine] con ' + con + ' unos días antes.'
      : '[Coordina|Coordine] con ' + con + ' unos días antes para presentarla y pagar el impuesto a tiempo: el IGV, que es el 18% que Rena Ware ' + (otro ? 'le' : '[te|le]') + ' depositó aparte de ' + (otro ? 'su' : '[tu|su]') + ' comisión, y la renta del mes.') + '\n\nMe [avisas|avisa] apenas esté lista 🙌🏼';
}
function anual(m){
  const id = m.de[0], otro = id !== m.p, a = F.cfg.anual.anio, la = 'declaración anual de ' + a, sigue = U.dentro(id) && !aj(id).baja && entre(de(id).ult || '2026-01-01', hoy()) < 120, con = otro ? 'su contador' : contador(id);
  if (m.n > 1) return hola(m.p) + mayus(cuandoVence(m.f)) + ' vence ' + (otro ? 'la ' + la + ' ' + deQuien(id) : '[tu|su] ' + la) + '.\n\nSi ya ' + (otro ? 'la presentó' : 'la [presentaste|presentó]') + ', me [avisas|avisa] para anotarlo. Si falta, hoy mismo hay que escribirle ' + (otro ? 'a su contador' : alContador(id)) + ' para presentarla a tiempo y evitar la multa 💪🏼';
  return hola(m.p) + '[Te|Le] recuerdo ' + (otro ? 'la ' + la + ' ' + deQuien(id) + ': como ese año facturó, le toca presentarla' : '[tu|su] ' + la + ': como ese año [facturaste|facturó], [te|le] toca presentarla') + (sigue ? '' : ', aunque ya no ' + (otro ? 'esté' : '[estés|esté]') + ' facturando') + '. ' + (otro ? 'Su' : '[Tu|Su]') + ' fecha es el ' + conDia(m.f) + '.\n\n[Coordina|Coordine] desde ahora con ' + con + ', así ' + (otro ? 'junta sus' : '[juntas tus|junta sus]') + ' facturas de gastos y ' + (otro ? 'paga' : '[pagas|paga]') + ' lo justo.\n\nMe [avisas|avisa] apenas esté lista 🙌🏼';
}
const urlVideo = r => SB_URL + '/storage/v1/object/public/entrenamientos/' + String(r).split('/').map(encodeURIComponent).join('/');
const video = k => { const v = (F.videos || {})[k]; return v ? Object.assign({}, v, {url: urlVideo(v.ruta)}) : null; };
/* Lo que Nelson debe saber antes de mandarlo */
function ojo(m){
  const out = [], no = U.M.envios.filter(v => v.p === m.p && v.t === 'factura').pop();
  if (m.que === 'pide' || m.que === 'segundo') {
    if (no && no.e === 'no_va' && no.c !== m.c) out.push('El ' + cuando(no.en) + ' marcaste que no iba.');
    m.de.forEach(id => {
      const t = suma(pend(id)), q = m.de.length > 1 ? nom(id) + ': ' : '', s = aj(id);
      if (s.nota) out.push(q + punto(s.nota));
      if (tipo(id) === 'primera' && t < (F.cfg.monto_chico || 0)) out.push(q + (q ? 'son' : 'Son') + ' menos de S/ ' + F.cfg.monto_chico + ': para cobrarlos tendría que sacar RUC y declarar cada mes. Quizá no le conviene.');
      if (dijo(id)) out.push(q + (q ? 'dijo' : 'Dijo') + ' que ya la emitió, y sigue en el PDF de la semana ' + semCuadro(F.cuadro.n) + '.');
      if (avisos(id) >= 4) out.push(q + (q ? 'ya' : 'Ya') + ' van ' + avisos(id) + ' avisos.');
    });
  }
  if (m.que === 'mensual' && (esPrimera(m.de[0], m.k) || parecePrimera(m.de[0], m.k))) out.push((esPrimera(m.de[0], m.k) ? 'Es' : 'Emitió su primera factura en ' + nomMes(m.k) + ', así que puede ser') + ' su primera declaración: ahí se elige el régimen. Confirma con el contador que vaya en Régimen MYPE Tributario.');
  if (m.t === 'declara' && de(m.de[0]).ap) out.push('Su RUC no está cargado: la fecha sale de su DNI.');
  return out.join(' ');
}
function armar(m){
  const vs = new Set(); let B;
  if (m.que === 'pide') {
    B = m.de.map((id, i) => id === m.p ? suyo(id) : ajeno(id, !i)); B[0] = hola(m.p) + B[0];
    m.de.forEach(id => { if (tipo(id) === 'primera') { if (!aj(id).sabe_ruc && !(id === m.p && recuerda(id) && avisos(id) % 2 === 0)) vs.add('primero'); } else if (!recuerda(id) && id === m.p && conVideo(id)) vs.add('segundo'); });
  } else B = [{segundo, emitida, mensual, anual}[m.que](m)];
  if (m.que === 'segundo' && !aj(m.de[0]).sabe_ruc) vs.add('segundo');
  return {B: B.flatMap(b => enBurbujas(adaptar(b, !U.deTu(m.p)))), archivos: [...vs].map(video).filter(Boolean), nota: ojo(m)};
}
const temaDe = m => ({pide: 'Comisión por facturar', segundo: 'Cómo facturar', emitida: 'Ya la facturamos', mensual: 'Declaración de ' + (m.k ? nomMes(m.k) : ''), anual: 'Declaración anual ' + F.cfg.anual.anio}[m.que]);
const veces = id => { const n = avisos(id); return n ? (n + 1) + '.º aviso' : ''; };
const facturo = (id, k) => { const v = (de(id).m || {})[k]; return v ? 'facturó ' + soles(v) : 'va en cero'; };
function porque(m){
  const id = m.de[0], q = id === m.p ? '' : 'Por ' + conArt(nom(id)) + ' · ';
  if (m.que === 'pide') return m.de.map(x => (x === m.p ? '' : 'Por ' + conArt(nom(x)) + ': ') + soles(suma(pend(x))) + ' · ' + (tipo(x) === 'primera' ? 'nunca ha facturado' : semanas(pend(x))) + (veces(x) ? ' · ' + veces(x) : '')).join('. ');
  if (m.que === 'segundo') return q + 'Ya tiene su RUC: le toca cómo facturar';
  if (m.que === 'emitida') return q + 'La facturamos el ' + fechaCorta(m.f) + ' · ' + soles(suma(m.xs));
  return q + 'Vence el ' + U.diaUi(m.f) + ' ' + MESES[dia(m.f).getMonth()].slice(0, 3) + (m.que === 'mensual' ? ' · ' + facturo(id, m.k) : ' · anual ' + F.cfg.anual.anio);
}

/* ---------- guardar ---------- */
const guardarF = () => guardar(K_F, F, sessionStorage);
async function recarga(){ F = await rpc('me_facturas'); falla = ''; guardarF(); }
const repintar = () => { pintar(); pintarHoja(); U.contar(); };
async function ajusta(id, p){ await rpc('me_facturacion_guardar', {p_persona: id, p}); await recarga(); }
/* De qué facturas habló: con eso la siguiente vez sale como recordatorio */
const datos = m => m.que === 'emitida' ? {x: m.xs.map(x => x[0])} : m.t === 'factura' ? {f: Object.fromEntries(m.de.flatMap(id => pend(id).map(f => [f[0], tipo(id)])))} : null;
function dicho(m, en){
  if (m.que === 'emitida') m.xs.forEach(x => { x[6] = true; });
  else if (m.t === 'factura') m.de.forEach(id => { const t = tipo(id); pend(id).forEach(f => { f[6] = (f[6] || 0) + 1; f[7] = en; f[8] = t; }); });
  guardarF();
}
async function cargar(){ if (!F) F = leer(K_F, sessionStorage); try { await recarga(); } catch (e) { falla = e.status === 401 ? '' : mensajeError(e); } }

/* ---------- piezas ---------- */
/* Fecha y número de una factura que ya salió. Sin número también vale */
function formEmitida(id, f, {nuestra} = {}){
  const d = h('input', {class: 'campo', type: 'date', value: hoy(), max: hoy(), required: true, 'aria-label': 'Fecha de la factura de la semana ' + semDe(f)}), n = h('input', {class: 'campo', type: 'text', maxlength: 14, placeholder: 'E001-12', autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Número de la factura, si lo tienes'}), e = h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'});
  const b = h('button', {class: 'boton' + (nuestra ? ' fuerte' : ''), type: 'submit'}, nuestra ? 'Ya la emití' : 'Guardar'), no = nuestra ? null : h('button', {class: 'boton', type: 'button', onclick: () => hacer(() => rpc('me_facturacion_guardar', {p_persona: id, p: {dijo: true}}))}, 'No sé qué día');
  const hacer = async g => { b.disabled = true; if (no) no.disabled = true; e.textContent = ''; try { await g(); await recarga(); repintar(); } catch (y) { e.textContent = mensajeError(y); b.disabled = false; if (no) no.disabled = false; } };
  return h('form', {class: 'emitida', onsubmit: ev => { ev.preventDefault(); hacer(async () => { await rpc('me_factura_emitida', {p_ids: [f[0]], p_fecha: d.value, p_numero: n.value.trim() || null}); if (nuestra) recien = id; }); }}, nuestra ? null : h('p', {class: 'chico'}, 'La de la semana ' + semDe(f) + ':'), h('label', {}, h('span', {class: 'apoyo chico'}, 'Fecha'), d), h('label', {}, h('span', {class: 'apoyo chico'}, 'N.º (opcional)'), n), h('div', {class: 'acciones'}, b, no), e);
}
/* «¿Cambió algo?»: lo que la saca de la lista o le cambia el mensaje */
function cambios(m){
  if (!m.de) return null;
  const bloque = id => {
    const hueco = h('div', {}), bs = [], t = tipo(id), x = de(id);
    if (m.que === 'emitida') bs.push(copiaCorreo(() => correo(id, m.xs.map(y => [y[5], y[3], y[2]]))), U.accion('No, todavía no la emití', async () => { await rpc('me_factura_deshacer', {p_ids: m.xs.map(y => y[0])}); await recarga(); }));
    else if (m.t === 'factura') {
      if (t === 'primera') bs.push(U.accion('Ya tiene su RUC', () => ajusta(id, {ruc_en: hoy()})));
      pend(id).forEach(f => bs.push(h('button', {class: 'boton', type: 'button', onclick: () => hueco.replaceChildren(formEmitida(id, f))}, 'Ya emitió la de la semana ' + semDe(f))));
      bs.push(U.accion('Le facturamos nosotros', () => ajusta(id, {emite: 'nosotros'})), U.accion('No recordarle más', () => ajusta(id, {escribir: false})));
    } else {
      bs.push(yaDeclaro(id, m.que === 'anual' ? null : m.k));
      if (m.que === 'mensual' && x.i) bs.push(U.accion('Dio de baja su RUC', () => ajusta(id, {baja: hoy()})));
    }
    return h('div', {class: 'de-quien'}, m.de.length > 1 ? h('p', {class: 'chico'}, nom(id)) : null, h('div', {class: 'acciones'}, bs), hueco);
  };
  return h('details', {class: 'ajuste cambios'}, h('summary', {}, '¿Cambió algo?'), m.de.map(bloque));
}
const yaDeclaro = (id, k, fuerte) => U.accion(k ? 'Ya declaró' : 'Ya la presentó', async () => { await rpc('me_declaro', k ? {p_persona: id, p_tipo: 'mensual', p_anio: Number(k.slice(0, 4)), p_mes: Number(k.slice(5, 7))} : {p_persona: id, p_tipo: 'anual', p_anio: F.cfg.anual.anio}); await recarga(); }, {fuerte});
const noDeclaro = (id, k) => h('button', {class: 'enlace', type: 'button', onclick: async ev => { const b = ev.currentTarget; b.disabled = true; try { await rpc('me_declaro', Object.assign({p_persona: id, p_si: false}, k ? {p_tipo: 'mensual', p_anio: Number(k.slice(0, 4)), p_mes: Number(k.slice(5, 7))} : {p_tipo: 'anual', p_anio: F.cfg.anual.anio})); await recarga(); repintar(); } catch (e) { b.disabled = false; b.textContent = mensajeError(e); } }}, 'Quitar');
const copia = (t, que) => h('button', {class: 'boton', type: 'button', 'aria-label': 'Copiar ' + que, onclick: ev => copiar(t, ev.currentTarget)}, 'Copiar');
const conDatos = f => () => !F ? falla ? h('div', {class: 'aviso-error', role: 'alert', style: 'margin-top:18px'}, h('p', {}, falla), h('p', {style: 'margin-top:8px'}, h('button', {class: 'boton', type: 'button', onclick: async () => { await cargar(); repintar(); }}, 'Reintentar'))) : h('p', {class: 'cargando', role: 'status'}, 'Buscando las facturas…') : [falla ? h('p', {class: 'aviso-error', role: 'alert'}, falla) : null, f()];
/* Las tres partes de la bandeja */
function chips(v){
  const n = {bandeja: U.porDecidir(), facturas: F ? nuestras().length + sinAvisar().length : 0, declaraciones: F ? urgentes().length : 0};
  return h('nav', {class: 'subpestanas', 'aria-label': 'De la bandeja'}, CHIPS.map(([id, t]) => h('a', {href: '#' + id, 'aria-current': id === v ? 'page' : null}, t + (n[id] ? ' (' + n[id] + ')' : ''))));
}
const sinAvisar = () => todos().flatMap(id => tipo(id) === 'nosotros' ? emitidas(id, U.M.envios.filter(v => v.p === recibe(id))) : []);

/* ---------- BANDEJA › FACTURAS ---------- */
const correo = (id, xs) => { const p = D.personas[id]; return mayus(saludoDeHora()) + ',\n\nAdjunto factura' + (xs.length > 1 ? 's' : '') + ' de comisiones de ' + p.nombre.toUpperCase() + (p.cod && p.cod.length < 8 ? ' (' + p.cod + ' WV08)' : '') + ':\n' + xs.map(([n, s, v]) => '- ' + (n ? /^\d+$/.test(n) ? 'E001-' + Number(n) : n.toUpperCase() : '[número]') + ' · semana ' + s + ' · ' + soles(v)).join('\n') + '\n\nGracias,\nNelson'; };      // el mismo que él manda con el PDF
function porEmitir(id){
  const x = de(id), fs = pend(id), p = D.personas[id], C = F.cliente || {}, forms = fs.map(f => formEmitida(id, f, {nuestra: true}));
  return h('li', {class: 'item alto'}, h('div', {class: 'item-cab'}, btnPersona(id, titulo(p.nombre)), h('span', {class: 'item-que num monto'}, soles(suma(fs)) + ' + IGV')),
    h('p', {class: 'apoyo chico num'}, 'RUC ' + (typeof x.r === 'string' ? x.r : 'sin cargar') + ' → Rena Ware del Perú, RUC ' + (C.ruc || '')),
    fs.map((f, i) => h('div', {class: 'por-emitir'}, h('p', {}, h('b', {}, 'Semana ' + semDe(f) + ': ' + soles(f[2])), h('small', {class: 'apoyo num'}, 'IGV ' + soles(f[3] - f[2]) + ' · total ' + soles(f[3]) + (Number(f[4]) ? ' · detracción ' + soles(f[4]) + ' (comisión mercantil, 10%)' : ''))), h('div', {class: 'resp'}, h('p', {class: 'chico'}, f[5]), copia(f[5], 'la descripción')), forms[i])),
    h('div', {class: 'acciones', style: 'margin-top:12px'}, copiaCorreo(() => correo(id, fs.map((f, i) => [forms[i].querySelector('[type=text]').value.trim(), f[1], f[2]]))), U.accion('Que la haga ' + (esM(id) ? 'él' : 'ella'), () => ajusta(id, {emite: 'ella'}))));
}
const copiaCorreo = g => { const b = h('button', {class: 'boton', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(g()); b.textContent = 'Copiado ✓'; } catch (e) { b.textContent = 'No se pudo copiar'; } setTimeout(() => { b.textContent = 'Copiar el correo'; }, 1800); }}, 'Copiar el correo'); return b; };
const estadoDe = id => { const u = ultimo(id), s = aj(id); return (u ? 'le escribiste el ' + cuando(u) + (avisos(id) > 1 ? ' (' + avisos(id) + ' veces)' : '') : 'sin avisar') + (s.dijo_en && !llegoDespues(s.dijo_en) ? '; dijo que ya la emitió' : ''); };
/* Mientras se espera el PDF: qué semana falta, cuándo le toca llegar y desde cuándo salen */
const manda = () => F.cfg.pdf_de || 'Rena Ware';
const pdfQueFalta = () => 'el PDF de ' + manda() + ' de la semana ' + semCuadro(cuadro().n + 1);
const seEspera = () => hoy() <= (cuadro().llega || '') ? ', que debe llegar ' + (cuadro().llega === hoy() ? 'hoy' : 'el ' + conDia(cuadro().llega)) + '. Salen desde el ' + conDia(conElNuevo()) + '.' : ', que todavía no llega.';
const enEspera = () => espera() ? new Set(porAvisar().map(recibe)).size : 0;
const avisoEnviar = () => { const n = F && D ? enEspera() : 0; return n ? h('p', {class: 'apoyo', style: 'margin-top:12px'}, 'Las comisiones de ' + plural(n, 'persona', 'personas') + ' esperan ' + pdfQueFalta() + seEspera()) : null; };
function filaElegir(id){
  const fs = pend(id), p = D.personas[id], fila = h('div', {class: 'fila'}), error = h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'});
  const si = h('button', {class: 'boton', type: 'button', onclick: async () => { si.disabled = true; try { await ajusta(id, {escribir: true}); const f = U.filaEnvio(pideAhora(recibe(id)), {alTerminar: repintar}); fila.replaceWith(f); f.open = true; U.contar(); } catch (e) { si.disabled = false; error.textContent = mensajeError(e); } }}, 'Escribirle');
  fila.append(h('div', {class: 'item-cab'}, btnPersona(id, titulo(p.nombre)), h('span', {class: 'item-que num monto'}, soles(suma(fs)))), h('p', {class: 'apoyo chico'}, mayus(semanas(fs)) + ' · ' + (tipo(id) === 'primera' ? 'nunca ha facturado' : 'ya facturó antes') + (p.pat ? ' · ' + (suyos(p.pat) ? 'afiliación tuya' : deQuien(p.pat)) : '') + (p.cel ? '' : ' · sin celular en la base')), h('div', {class: 'acciones', style: 'margin-top:8px'}, si, U.accion('No va', () => ajusta(id, {escribir: false}))), error);
  return fila;
}
function vistaFacturas(){
  const ns = nuestras(), av = sinAvisar(), C = F.cuadro || {}, rs = [...new Set(porAvisar().map(recibe))].map(pideAhora).filter(m => m.de.length).sort((a, b) => suma(b.de.flatMap(pend)) - suma(a.de.flatMap(pend))), el = elegibles(), total = xs => soles(xs.reduce((s, id) => s + suma(pend(id)), 0));
  const no = todos().filter(id => pend(id).length && tipo(id) !== 'nosotros' && (aj(id).escribir === false || va(id) && !alcanza(id))), hacemos = todos().filter(id => tipo(id) === 'nosotros').map(id => nom(id)).sort((a, b) => a.localeCompare(b)), fam = F.familia || [];
  const avisa = av.map(m => { const f = U.filaEnvio(m, {alTerminar: repintar}); if (recien && m.de[0] === recien) f.open = true; return f; }); recien = null;
  return [av.length ? h('section', {class: 'seccion'}, h('h2', {}, 'Ya facturadas: falta avisarles'), avisa) : null,
    h('section', {class: 'seccion'}, h('h2', {}, 'Por facturar nosotros' + (ns.length ? ' (' + ns.length + ')' : '')), h('p', {class: 'apoyo'}, ns.length ? 'Primero la factura, y su PDF a ' + ((F.cliente || {}).correo || 'Rena Ware') + '. Al marcarla sale su mensaje, con los días en que le pagan.' : 'Hoy no hay ninguna.' + (hacemos.length ? ' Les facturan ustedes a ' + lista(hacemos) + '.' : '') + ' Para agregar o quitar a alguien, entra a su ficha.'),
      ns.length ? h('ul', {class: 'lista'}, ns.map(porEmitir)) : null, fam.length ? h('p', {class: 'chico', style: 'margin-top:10px'}, 'De tu familia: ' + lista(fam.map(x => (D.personas[x[0]] ? nom(x[0]) : 'una persona') + ', ' + soles(x[2]) + ' de la ' + semanas([x]))) + '. Se marca en ', h('a', {href: PORTAL, target: '_blank', rel: 'noopener'}, 'Facturación'), '.') : null),
    h('section', {class: 'seccion'}, h('h2', {}, 'Les toca facturar (' + rs.length + ')'), h('p', {class: 'apoyo'}, rs.length ? total(porAvisar()) + ' + IGV entre todos. ' + (espera() ? 'Sus mensajes esperan ' + pdfQueFalta() + seEspera() + ' Si quieres mandar uno ahora, ábrelo.' : 'Sus mensajes salen solos en Enviar; si quieres mandar uno ahora, ábrelo.') : 'Nadie tiene comisiones pendientes.'), verMas('fac-les', rs.map(m => U.filaEnvio(m, {alTerminar: repintar, der: soles(suma(m.de.flatMap(pend))), det: m.de.map(x => (x === m.p ? '' : 'Por ' + conArt(nom(x)) + (m.de.length > 1 ? ', ' + soles(suma(pend(x))) : '') + ': ') + (tipo(x) === 'primera' ? 'nunca ha facturado' : semanas(pend(x))) + ' · ' + estadoDe(x)).map(mayus).join('. ')})), 12)),
    el.length ? h('section', {class: 'seccion', id: 'elegir'}, h('h2', {}, 'A quién más escribirle (' + el.length + ')'), h('p', {class: 'apoyo'}, 'No están en el motor y tienen ' + total(el) + ' + IGV por facturar. A quien elijas le sale su mensaje y, si no factura, el recordatorio de cada semana.'), h('div', {class: 'filas'}, verMas('fac-elegir', el.map(filaElegir), 8))) : null,
    no.length ? h('details', {}, h('summary', {}, 'A quienes no se les recuerda (' + no.length + ')'), h('div', {class: 'filas'}, no.map(id => h('div', {class: 'fila'}, h('div', {class: 'item-cab'}, btnPersona(id), h('span', {class: 'item-que num monto'}, soles(suma(pend(id))))), h('div', {class: 'item-pie', style: 'margin-top:4px'}, h('span', {class: 'apoyo'}, aj(id).escribir === false ? aj(id).nota || 'Marcaste que no va' : 'Son menos de S/ ' + F.cfg.monto_minimo), aj(id).escribir === false ? U.accion('Que sí vaya', () => ajusta(id, {escribir: U.dentro(id) ? null : true})) : null))))) : null,
    h('p', {class: 'apoyo chico', style: 'margin-top:20px'}, 'Lo pendiente sale del PDF que ' + manda() + ' manda cada semana' + (C.n ? '. El último cargado es el de la semana ' + semCuadro(C.n) + ', hasta el ' + fecha(C.hasta) : '') + '. Lo tuyo va aparte, en ', h('a', {href: PORTAL, target: '_blank', rel: 'noopener'}, 'Facturación'), '.')];
}

/* ---------- BANDEJA › DECLARACIONES ---------- */
/* El mes que se está declarando: desde 10 días antes de la primera fecha hasta la última */
const fechasDe = k => Object.values(F.venc[k] || {}).sort();
const mesEnCurso = () => meses().filter(k => { const f = fechasDe(k); return f.length && U.mas(f[0], -10) <= hoy() && hoy() <= f[f.length - 1]; }).pop() || null;
const urgentes = () => { const k = mesEnCurso(); return k ? todos().filter(id => va(id) && debe(id, k)) : []; };
const anualAbierta = () => { const f = Object.values(F.cfg.anual.general || {}).concat(Object.values(F.cfg.anual.ampliado || {})).sort(); return f.length && hoy() >= U.mas(f[0], -(F.cfg.anual.avisos[0] + 3)) && hoy() <= f[f.length - 1]; };
function filaDeclara(id, k){
  const f = k ? vence(id, k) : venceAnual(id), es = U.M.envios.filter(v => v.p === recibe(id) && v.e === 'enviado' && v.c.startsWith((k ? 'declara:' + k : 'anual:' + F.cfg.anual.anio)) && (recibe(id) === id || v.c.endsWith(':' + id))).pop(), hueco = h('div', {}), tarde = f && f < hoy();
  const msg = h('button', {class: 'boton', type: 'button', onclick: () => { const [, b] = ventanas(f, (k ? F.cfg.mensual : F.cfg.anual).avisos), n = hoy() >= b[0] ? 2 : 1, x = U.filaEnvio(k ? msgMes(id, k, n) : msgAnual(id, n), {alTerminar: repintar}); hueco.replaceChildren(x); x.open = true; }}, 'Mensaje');
  return h('div', {class: 'fila'}, h('div', {class: 'item-cab'}, btnPersona(id), h('span', {class: 'item-que num monto'}, k ? facturo(id, k) : soles(de(id).an))), h('p', {class: 'apoyo chico'}, [recibe(id) !== id ? 'Se le dice ' + aQuien(recibe(id)) : '', es ? 'le escribiste el ' + cuando(es.en) : '', tarde ? 'ya venció: falta que te confirme' : '', de(id).ap ? 'sin RUC cargado, la fecha sale de su DNI' : '', k && esPrimera(id, k) ? 'es su primera declaración' : k && parecePrimera(id, k) ? 'puede ser su primera declaración' : ''].filter(Boolean).map(mayus).join(' · ')), h('div', {class: 'acciones', style: 'margin-top:8px'}, yaDeclaro(id, k), tarde || !f ? null : msg,
    k ? null : h('label', {class: 'marca-guardar', style: 'margin:0'}, h('input', {type: 'checkbox', checked: antesDe(id), onchange: async ev => { ev.target.disabled = true; try { await ajusta(id, {antes: ev.target.checked}); repintar(); } catch (e) { ev.target.disabled = false; } }}), ' Ya facturaba en ' + (F.cfg.anual.anio - 1))), hueco);
}
function porFechas(ids, k, abierta){                        // un bloque por vencimiento; abierto el que sigue
  const g = new Map(); ids.forEach(id => { const f = (k ? vence(id, k) : venceAnual(id)) || ''; g.set(f, (g.get(f) || []).concat([id])); });
  const fs = [...g.keys()].sort(), sig = fs.find(f => f >= hoy());
  return fs.filter(Boolean).concat(g.has('') ? [''] : []).map(f => h('details', {class: 'bloque', open: abierta && f === sig}, h('summary', {}, h('span', {}, h('b', {}, f ? mayus(conDia(f)) : 'Sin fecha'), h('small', {}, f ? f < hoy() ? 'Ya venció' : entre(hoy(), f) === 0 ? 'Es hoy' : 'Faltan ' + plural(entre(hoy(), f), 'día', 'días') : 'Falta su RUC o su DNI')), h('span', {class: 'cuantos'}, h('strong', {class: 'num'}, g.get(f).length))), h('div', {class: 'filas'}, g.get(f).sort((a, b) => nom(a).localeCompare(nom(b))).map(id => filaDeclara(id, k)))));
}
const listas = (ids, k, t) => ids.length ? h('details', {}, h('summary', {}, t + ' (' + ids.length + ')'), h('div', {class: 'filas'}, ids.map(id => h('div', {class: 'fila'}, h('div', {class: 'item-cab'}, btnPersona(id), h('span', {class: 'item-que'}, (v => v === 'si' ? 'te avisó' : 'el ' + fechaCorta(v))(k ? de(id).dm[k] : de(id).da))), noDeclaro(id, k))))) : null;
function delMes(k){
  const fs = fechasDe(k), deben = todos().filter(id => debe(id, k)), van = deben.filter(va), otros = deben.filter(id => !va(id)), ya = todos().filter(id => (de(id).dm || {})[k]), calc = k > (F.cfg.mensual.oficial_hasta || '');
  return h('section', {class: 'seccion'}, h('h2', {}, 'Declaración de ' + nomMes(k)), h('p', {class: 'apoyo'}, 'Vence del ' + (fs[0].slice(0, 7) === fs[fs.length - 1].slice(0, 7) ? dia(fs[0]).getDate() : fecha(fs[0])) + ' al ' + fecha(fs[fs.length - 1]) + ', según el último número del RUC. ' + (van.length ? 'Su mensaje sale una semana antes y la víspera.' : 'Ya no falta nadie de los que van.')),
    calc ? h('p', {class: 'apoyo chico'}, 'Fechas calculadas con la regla de SUNAT: falta compararlas con su cronograma oficial.') : null, porFechas(van, k, true), listas(ya, k, 'Ya declararon'),
    otros.length ? h('details', {}, h('summary', {}, 'No están en el motor (' + otros.length + ')'), h('p', {class: 'apoyo chico'}, 'Tienen RUC, así que también declaran. A ellos no les sale mensaje solo: si quieres, mándaselo desde aquí.'), porFechas(otros, k, false)) : null);
}
function vistaDeclaraciones(){
  const ms = meses().filter(k => { const f = fechasDe(k); return f.length && hoy() <= U.mas(f[f.length - 1], 12) && U.mas(f[0], -25) <= hoy(); }), a = F.cfg.anual, deben = todos().filter(debeAnual), ya = todos().filter(id => de(id).da), fs = Object.values(a.general || {}).sort();
  return [ms.length ? ms.map(delMes) : h('section', {class: 'seccion'}, h('h2', {}, 'La del mes'), h('p', {class: 'apoyo'}, 'Todavía no toca ninguna.')),
    deben.length || ya.length ? h('section', {class: 'seccion'}, h('h2', {}, 'Declaración anual de ' + a.anio + ' (' + deben.length + ')'), h('p', {class: 'apoyo'}, 'La presenta todo el que facturó ese año, aunque ya no facture o no esté en el motor. Empieza el ' + fecha(fs[0]) + ', y su mensaje sale ' + Math.round(a.avisos[0] / 7) + ' semanas antes.'), h('p', {class: 'apoyo chico'}, 'Quien empezó a facturar en ' + a.anio + ' va en el primer cronograma. Si ya facturaba en ' + (a.anio - 1) + ', márcalo: le tocaría entre mayo y junio. Que lo confirme el contador.'), porFechas(deben, null, anualAbierta()), listas(ya, null, 'Ya la presentaron')) : null];
}

/* ---------- lo que sale en «Por decidir» ---------- */
function casos(pon){
  if (!F || !D) return;
  const ns = nuestras(), h0 = hoy(), C = F.cuadro || {}, k = mesEnCurso(), el = elegibles();
  if (ns.length) pon('facturar', -1, () => U.caso('alto', h('h3', {}, 'Por facturar nosotros'), plural(ns.reduce((s, id) => s + pend(id).length, 0), 'factura', 'facturas'), h('ul', {class: 'renglones'}, ns.map(id => h('li', {}, h('span', {}, btnPersona(id), h('small', {class: 'apoyo'}, mayus(semanas(pend(id))))), h('span', {class: 'num'}, soles(suma(pend(id))))))), [h('a', {class: 'boton fuerte', href: '#facturas'}, 'Facturar')]));
  if (espera() && h0 > (C.llega || U.mas(C.hasta, 9))) {                // antes de ese día no hay nada que decidir: lo dice Enviar
    const n = enEspera();
    pon('fpd:' + (C.n + 1), 1, () => U.caso('medio', h('h3', {}, 'Falta el PDF de ' + manda()), 'semana ' + semCuadro(C.n + 1), [h('p', {}, (C.llega ? 'Debía llegar el ' + conDia(C.llega) + '. ' : '') + 'Sin él no sé quién ya facturó ni si hay comisiones nuevas' + (n ? ', y ' + plural(n, 'mensaje espera', 'mensajes esperan') + ' por eso' : '') + '.'), h('p', {class: 'apoyo chico'}, 'El último cargado es el de la semana ' + semCuadro(C.n) + '. Claude lo busca en tu correo y lo carga solo. Si ya te llegó, pídele que lo cargue ahora.')],
      [n ? U.accion('Que salgan igual', () => U.visto('igual:' + C.n, U.mas(h0, 6))) : null, U.accion('Todavía no llega', () => U.visto('fpd:' + (C.n + 1), U.mas(h0, 1)))]));
  }
  const sg = (F.siguen || []).filter(x => D.personas[x[0]]);            // emitidas que Rena Ware no procesó: si no les llegó el PDF, no la pagan
  if (sg.length) pon('siguen:' + sg.map(x => x[1].slice(0, 6)).join('-').slice(0, 90), 0, () => U.caso('alto', h('h3', {}, 'Emitidas y sin pagar'), plural(sg.length, 'factura', 'facturas'), [h('ul', {class: 'renglones'}, sg.map(x => h('li', {}, h('span', {}, btnPersona(x[0]), h('small', {class: 'apoyo'}, 'Semana ' + semDe([0, x[2]]) + (x[5] ? ', ' + x[5] : '') + ', emitida el ' + fechaCorta(x[4]))), h('span', {class: 'num'}, soles(x[3]))))), h('p', {}, 'Salieron hace más de una semana y siguen en el PDF de la semana ' + semCuadro(C.n) + '. Puede que a Rena Ware no le haya llegado el PDF.')],
    [copiaCorreo(() => mayus(saludoDeHora()) + ',\n\nUna consulta, ¿estas facturas ya se llegaron a pagar? En el cuadro de la semana ' + semCuadro(C.n) + ' todavía aparecen pendientes:\n' + sg.map(x => { const p = D.personas[x[0]]; return '- ' + p.nombre.toUpperCase() + (p.cod && p.cod.length < 8 ? ' (' + p.cod + ' WV08)' : '') + ' · ' + (x[5] ? x[5] + ' · ' : '') + 'semana ' + x[2] + ' · ' + soles(x[3]) + ', emitida el ' + fecha(x[4]); }).join('\n') + '\n\nSi falta algún dato me avisan por favor.\n\nGracias,\nNelson'), U.accion('Ya las pagaron', async () => { await rpc('me_factura_pagada', {p_ids: sg.map(x => x[1])}); await recarga(); })]));
  if (k) { const fs = fechasDe(k), n = urgentes().length, ya = todos().filter(id => va(id) && (de(id).dm || {})[k]).length; if (n) pon('declara:' + k, 1, () => U.caso('azul', h('h3', {}, 'Declaración de ' + nomMes(k)), 'del ' + fechaCorta(fs[0]) + ' al ' + fechaCorta(fs[fs.length - 1]), h('p', {}, 'Le falta a ' + plural(n, 'persona', 'personas') + (ya ? ' y ya declararon ' + ya : '') + '. Su mensaje sale en Enviar una semana antes y la víspera; cuando te avisen que ya está, márcalo.'), [h('a', {class: 'boton fuerte', href: '#declaraciones'}, 'Ver quiénes'), U.accion('Listo', () => U.visto('declara:' + k, fs[fs.length - 1]))])); }
  if (anualAbierta()) { const n = todos().filter(debeAnual).length, fs = Object.values(F.cfg.anual.general).sort(); if (n) pon('anual:' + F.cfg.anual.anio, 1, () => U.caso('azul', h('h3', {}, 'Declaración anual de ' + F.cfg.anual.anio), 'desde el ' + fechaCorta(fs[0]), h('p', {}, 'Le falta a ' + plural(n, 'persona', 'personas') + ': a todo el que facturó ese año, aunque ya no facture.'), [h('a', {class: 'boton fuerte', href: '#declaraciones'}, 'Ver quiénes'), U.accion('Por ahora no', () => U.visto('anual:' + F.cfg.anual.anio, U.mas(h0, 7)))])); }
  if (el.length) pon('elegir:' + el.length, 3, () => U.caso('', h('h3', {}, 'Comisiones de quienes no están en el motor'), plural(el.length, 'persona', 'personas'), h('p', {}, 'Tienen ' + soles(el.reduce((s, id) => s + suma(pend(id)), 0)) + ' + IGV por facturar. Elige a quién le escribes; a los demás no les sale nada.'), [h('a', {class: 'boton', href: '#facturas', onclick: () => setTimeout(() => { const x = document.getElementById('elegir'); if (x) x.scrollIntoView(); }, 60)}, 'Elegir'), U.accion('Ahora no', () => U.visto('elegir:' + el.length, U.mas(h0, 14)))]));
}

/* ---------- en el tablero y en la ficha ---------- */
function enTablero(){
  if (!F) return null;
  const xs = porAvisar(), ns = nuestras(), k = meses().find(y => todos().some(id => va(id) && debe(id, y) && (vence(id, y) || '') >= hoy())), prox = k ? todos().filter(id => va(id) && debe(id, k) && (vence(id, k) || '') >= hoy()) : [], f = prox.map(id => vence(id, k)).sort()[0];
  return h('section', {class: 'seccion'}, h('h2', {}, 'Facturas y declaraciones'), h('div', {class: 'cuadros', style: 'margin-top:12px'}, h('a', {class: 'cuadro', href: '#facturas'}, h('strong', {class: 'num'}, 'S/ ' + mil(xs.reduce((s, id) => s + suma(pend(id)), 0))), h('span', {}, 'por cobrar'), h('small', {}, plural(xs.length, 'persona tiene', 'personas tienen') + ' su comisión sin facturar.')),
    h('a', {class: 'cuadro', href: '#facturas'}, h('strong', {class: 'num'}, ns.reduce((s, id) => s + pend(id).length, 0)), h('span', {}, 'por facturar nosotros'), ns.length ? h('small', {}, lista(ns.slice(0, 3).map(id => nom(id))) + (ns.length > 3 ? ' y más' : '')) : null),
    f ? h('a', {class: 'cuadro ancho', href: '#declaraciones'}, h('strong', {class: 'num'}, prox.length), h('span', {}, 'declaran ' + nomMes(k)), h('small', {}, 'La primera vence el ' + conDia(f) + '.')) : null));
}
function enFicha(id){
  if (!F || suyos(id) || !F.p[id]) return null;
  const x = de(id), s = aj(id), fs = pend(id), t = tipo(id), r = recibe(id), hueco = h('div', {}), k = meses().find(y => debe(id, y)), dec = k && vence(id, k), dentro_ = U.dentro(id);
  const sel = (rot, ops, v, f) => h('label', {class: 'ajusta'}, h('span', {class: 'apoyo chico'}, rot), h('select', {class: 'campo', onchange: async ev => { const q = ev.target; q.disabled = true; try { await ajusta(id, f(q.value)); repintar(); } catch (e) { q.disabled = false; hueco.replaceChildren(h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'}, mensajeError(e))); } }}, ops.map(([a, b]) => h('option', {value: a, selected: a === v}, b))));
  const otros = [...new Set(U.van().concat(s.avisar_a || []))].filter(y => y !== id && D.personas[y]).sort((a, b) => nom(a).localeCompare(nom(b)));
  const como = fs.length ? soles(suma(fs)) + ' + IGV por facturar, de la' + (fs.length > 1 ? 's' : '') + ' ' + semanas(fs) + '. ' + (t === 'nosotros' ? 'Le facturan ustedes.' : mayus(estadoDe(id)) + '.') : x.n ? 'Nada pendiente. Su última factura fue ' + (x.ult ? 'el ' + fechaLarga(x.ult) : 'hace tiempo') + '.' : 'Nada pendiente.';
  return h('section', {class: 'seccion panel'}, h('h2', {}, 'Sus facturas'), h('p', {}, como), s.nota ? h('p', {class: 'apoyo chico'}, s.nota) : null,
    fs.length ? h('div', {class: 'por-emitir-lista'}, fs.map(f => h('div', {class: 'resp'}, h('p', {class: 'chico'}, h('b', {class: 'num'}, soles(f[2])), ' · ' + f[5]), copia(f[5], 'la descripción de la semana ' + semDe(f))))) : null,
    h('div', {class: 'ajustes'}, sel('La factura', [['ella', 'La hace ' + (esM(id) ? 'él' : 'ella')], ['sola', 'La hace ' + (esM(id) ? 'él' : 'ella') + ', sin ofrecerle ayuda'], ['nosotros', 'La hacemos nosotros']], s.emite === 'nosotros' ? 'nosotros' : s.apoyo === false ? 'sola' : 'ella', v => ({emite: v === 'nosotros' ? 'nosotros' : 'ella', apoyo: v === 'sola' ? false : null})),
      sel('El mensaje va', [['', esM(id) ? 'A él' : 'A ella']].concat(otros.map(y => [y, mayus(aQuien(y))])), r === id ? '' : r, v => ({avisar_a: v})),
      sel('Le recuerdas', dentro_ ? [['', 'Sí'], ['no', 'No']] : [['', 'Por elegir'], ['si', 'Sí'], ['no', 'No']], s.escribir === false ? 'no' : s.escribir === true && !dentro_ ? 'si' : '', v => ({escribir: v === 'si' ? true : v === 'no' ? false : null}))),
    h('div', {class: 'acciones', style: 'margin-top:12px'}, t === 'primera' ? U.accion('Ya tiene su RUC', () => ajusta(id, {ruc_en: hoy()})) : null, t !== 'nosotros' ? fs.map(f => h('button', {class: 'boton', type: 'button', onclick: () => hueco.replaceChildren(formEmitida(id, f))}, 'Ya emitió la de la semana ' + semDe(f))) : fs.length ? h('a', {class: 'boton fuerte', href: '#facturas'}, 'Facturar') : null,
      x.i && !s.baja ? U.accion('Dio de baja su RUC', () => ajusta(id, {baja: hoy()})) : s.baja ? U.accion('No lo dio de baja', () => ajusta(id, {baja: ''})) : null), hueco,
    dec ? h('div', {class: 'item-pie'}, h('span', {class: 'apoyo'}, 'Su declaración de ' + nomMes(k) + (dec < hoy() ? ' venció el ' : ' vence el ') + conDia(dec) + '.'), yaDeclaro(id, k)) : null,
    debeAnual(id) && venceAnual(id) ? h('div', {class: 'item-pie'}, h('span', {class: 'apoyo'}, 'La anual de ' + F.cfg.anual.anio + ' vence el ' + conDia(venceAnual(id)) + '.'), yaDeclaro(id, null)) : null, s.baja ? h('p', {class: 'apoyo chico', style: 'margin-top:8px'}, 'Dio de baja su RUC el ' + fechaLarga(s.baja) + ': ya no declara cada mes, pero la anual sí.') : null);
}
return {vistas: {facturas: conDatos(vistaFacturas), declaraciones: conDatos(vistaDeclaraciones)}, cargar, chats, poner, armar, temaDe, porque, cambios, datos, dicho, casos, chips, enTablero, enFicha, avisoEnviar, get listo(){ return !!F; }};
})();

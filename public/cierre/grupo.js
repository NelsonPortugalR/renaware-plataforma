/* Motor de equipo · Lo que va al grupo de WhatsApp. Se carga después de motor.js y usa sus piezas (Motor.util) con los datos de me_grupo_datos().
   Cuándo toca cada aviso lo decide la base (me__grupo): cada actividad del horario, el último día del puntaje adicional, y el ranking y los ganadores
   de cada cierre. Aquí se arma el texto, con la forma de hablar de Nelson en el grupo, y su imagen (laminas.js). Lo envía él. Si esto no carga, el motor sigue igual. */
'use strict';
const Grupo = (() => {
const U = Motor.util, K_G = 'rw_cierre_grupo', K_B = 'rw_me_grupo_', FALTA = '[falta el enlace]';
let G = null, falla = '', laminas = null;
const abiertos = new Set();                                  // al guardar un enlace se pinta de nuevo: el que estaba leyendo sigue abierto

/* ---------- qué toca y cuándo ---------- */
/* La hora de Lima según la base, más lo que va corriendo la página: «2027-01-04T13:05» */
const ahora = () => new Date(new Date(G.ahora + ':00Z').getTime() + Math.max(0, Date.now() - G.t0)).toISOString().slice(0, 16);
const marca = a => G.envios.find(v => v.c === a.c);
const ev = a => a.ev ? U.evento(a.ev) : null;
const sirve = a => a.hasta > ahora() && (!a.ev || (ev(a) || {}).activo);
const tocan = () => G ? G.avisos.filter(a => sirve(a) && a.desde <= ahora() && !marca(a)) : [];
const luego = () => G ? G.avisos.filter(a => sirve(a) && a.desde > ahora() && !marca(a)) : [];
/* El texto se escribe para el momento en que sale: si lo adelanta, igual dice «mañana» y saluda como toca */
const cuandoSale = a => a.desde > ahora() ? a.desde : ahora();
const dice = (f, t) => { const n = entre(t, f); return n <= 0 ? 'hoy ' + DIAS[U.sem(f)] : (n === 1 ? 'mañana ' : 'el ') + U.diaUi(f); };
const parte = t => { const h = Number(t.slice(11, 13)); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'; };
/* Saluda una vez por la mañana, una por la tarde y una por la noche: el segundo mensaje va directo */
const saludo = t => G.envios.some(v => v.e === 'enviado' && U.enLima(v.en) === t.slice(0, 10) && parte(t) === parte('xxxx-xx-xxT' + new Date(v.en).toLocaleTimeString('en-GB', {timeZone: 'America/Lima'}))) ? '' : parte(t) + ' equipo!!!';
const abre = (t, x, aparte) => { const s = saludo(t); return s ? s + (aparte ? '\n\n' : ' ') + mayus(x) : mayus(x); };

/* ---------- los textos de las actividades ----------
   C: cuándo, H: a qué hora, L: dónde, N: qué haremos, Q: con quién, E: el enlace. Varios por actividad, para que no llegue el mismo cada semana */
const LLAMEN = 'Lo mejor siempre es una llamada a sus ';
const TEXTOS = [
  [/desayuno/i, [x => `Nos vemos ${x.C} a partir de ${x.H.replace(/^a /, '')} ${x.L}, tenemos desayuno y capacitación${x.N}\n\nCompartan la invitación con sus clientes y prospectos 💪🏼💪🏼`,
    x => `${x.C} ${x.H} es nuestra reunión ${x.L}, con desayuno y capacitación${x.N}\n\nLos(as) esperamos!!! 🥳🥳`,
    x => `Les comparto la invitación para ${x.C} ${x.H} ${x.L}, tenemos desayuno y capacitación${x.N}\n\n${LLAMEN}prospectos, y después les pasan la invitación 💪🏼💪🏼`]],
  [/taller de cocina/i, [x => x.Z ? `${x.C} ${x.H} tenemos taller de cocina por Zoom${x.Q}${x.N}\n\nEs por aquí: ${x.E}\n\nCompartan el enlace con sus clientes 💪🏼💪🏼` : `${x.C} ${x.H} tenemos taller de cocina y entrenamiento en productos ${x.L}${x.N}\n\nCompartan la invitación con sus clientes: prueban recetas sin aceite y conocen las promociones 💪🏼💪🏼`,
    x => x.Z ? `Les comparto el enlace para el taller de cocina de ${x.C} ${x.H}${x.Q}${x.N}:\n${x.E}\n\nInviten a sus clientes, los(as) esperamos!!! 🥳🥳` : `Los(as) esperamos ${x.C} ${x.H} ${x.L}, tenemos taller de cocina y entrenamiento en productos${x.N}\n\nInviten a sus clientes, es una buena forma de que conozcan los productos 🥳🥳`,
    x => x.Z ? `${x.C} ${x.H} nos conectamos al taller de cocina por Zoom${x.Q}${x.N}\n\n${x.E}\n\nUna llamada a sus clientes ahora, y más tarde les recuerdan con el enlace 💪🏼💪🏼` : `Nos vemos ${x.C} ${x.H} en el taller de cocina, ${x.L}${x.N}\n\n${LLAMEN}clientes, y después les pasan la invitación 💪🏼💪🏼`]],
  [/charla/i, [x => `${x.C} ${x.H} tenemos la charla de la oportunidad ${x.L}${x.N}, vengan con sus invitados!!!\n\n${LLAMEN}prospectos, y después les pasan la invitación 💪🏼💪🏼`,
    x => `Para quienes tienen a alguien interesado en el negocio, ${x.C} ${x.H} es la charla de la oportunidad ${x.L}${x.N}\n\nLes comparto la invitación, los(as) esperamos!!! 🥳🥳`,
    x => `Los(as) esperamos ${x.C} ${x.H} ${x.L} con sus prospectos, es la charla de la oportunidad${x.N}\n\nAhí les contamos cómo funciona el negocio, los ingresos y el entrenamiento, sin compromiso 🙌🏻🙌🏻`]],
  [/lanzamiento/i, [x => `${x.C} ${x.H} es el lanzamiento del nuevo concurso ${x.L}${x.N}\n\nComienza un nuevo periodo, con nuevos premios, los(as) esperamos!!! 🥳🥳`,
    x => `Comienza un nuevo periodo!!! Nos vemos ${x.C} ${x.H} ${x.L} para el lanzamiento del nuevo concurso${x.N}\n\nVengan para que sepan desde el primer día qué pueden ganar 💪🏼💪🏼`]],
  [/campo/i, [x => `${x.C} ${x.H} salimos a campo${x.L ? ', nos encontramos ' + x.L : ''}${x.N}\n\nMe confirman porfa quiénes van, vamos juntos!!! 💪🏼💪🏼`,
    x => `${x.C} toca salida a campo, nos encontramos ${x.H}${x.L ? ' ' + x.L : ''}${x.N}\n\nQuienes se animan me confirman por aquí porfa 💪🏼💪🏼`]],
  [/m[oó]dulo/i, [x => `${x.C} estaremos en módulos desde ${x.H.replace(/^a /, '')}${x.L ? ', ' + x.L : ''}${x.N}\n\nMe confirman porfa quiénes van y en qué horario 💪🏼💪🏼`,
    x => `${x.C} es día de módulos, comenzamos ${x.H}${x.L ? ' ' + x.L : ''}${x.N}\n\nQuienes van me confirman por aquí porfa 💪🏼💪🏼`]]];
const ZOOM = [x => `${x.C} ${x.H} tenemos capacitación por Zoom${x.Q}${x.N}\n\nEs por aquí: ${x.E}\n\nNos vemos ahí equipo!!! 💪🏼💪🏼`, x => `Les comparto el enlace para la capacitación de ${x.C} ${x.H}${x.Q}${x.N}:\n${x.E}\n\nLos(as) esperamos!!! 💪🏼💪🏼`,
  x => `${x.LUN ? x.C + ' comenzamos la semana con capacitación por Zoom ' + x.H : 'Nos conectamos ' + x.C + ' ' + x.H + ' por Zoom'}${x.Q}${x.N}\n\n${x.E}\n\nEntren unos minutos antes 🙌🏻🙌🏻`];
const ZOOM_SUYO = [x => `${x.C} ${x.H} tenemos nuestra capacitación por Zoom${x.N}\n\nEs por aquí: ${x.E}\n\nInviten también a sus prospectos, los(as) espero!!! 🙌🏻🙌🏻`, x => `Nos vemos ${x.C} ${x.H} por Zoom${x.N}\n\n${x.E}\n\nTraigan sus dudas, y compartan el enlace con sus prospectos 💪🏼💪🏼`,
  x => `Les comparto el enlace para nuestro Zoom de ${x.C} ${x.H}${x.N}:\n${x.E}\n\nLos(as) espero!!! 🥳🥳`];
const OTRA = [x => `${x.C} ${x.H} tenemos ${x.T}${x.Z ? ' por Zoom' : x.L ? ' ' + x.L : ''}${x.Q}${x.N}${x.Z ? '\n\nEs por aquí: ' + x.E : ''}\n\nLos(as) esperamos!!! 🥳🥳`];
const suyo = e => /nelson/i.test(e.quien || '');
const quien = e => String(e.quien || '').replace(/ y\/o /i, ' y ');
function invita(a){
  const e = ev(a), t = cuandoSale(a), z = e.modo === 'zoom', fijo = TEXTOS.find(([r]) => r.test(e.t)), xs = fijo ? fijo[1] : z ? (/capacitaci/i.test(e.t) ? suyo(e) ? ZOOM_SUYO : ZOOM : OTRA) : OTRA, van = Math.max(0, Math.round(entre('2027-01-04', U.lunesDe(e.f)) / 7)), i = (/lanzamiento/i.test(e.t) ? van >> 1 : van) % xs.length;      // el lanzamiento es cada dos semanas
  const raro = /campo|m[oó]dulo/i.test(e.t), x = {C: dice(e.f, t), H: U.aLas(e.h), L: raro && !e.lugar ? '' : U.lugarTxt(e), N: U.notaDe(e), Q: e.quien && !suyo(e) ? ', con ' + quien(e) : '', E: e.enlace || FALTA, Z: z, LUN: U.sem(e.f) === 1, T: minus(e.t)};
  return abre(t, xs[i](x), i % 2 === 1);
}
const ultimo = a => abre(cuandoSale(a), 'Con fuerza hoy!!! Último día del ' + a.pct + '% de puntaje adicional\n\nSi tienen una venta por cerrar, hoy es el día, cualquier duda me avisan 💪🏼💪🏼💪🏼', true);

/* ---------- las imágenes ---------- */
const nb = t => t.replace(/ /g, '\u00a0');
/* Lo que dice la invitación de cada actividad. Las frases del taller y de la charla son las que Nelson aprobó para sus estados */
const LAMINA = [[/desayuno/i, () => ({detalle: 'Desayunamos y aprendemos juntos.'})], [/taller de cocina/i, e => ({titulo: 'Taller de cocina', foto: true, detalle: e.modo === 'zoom' ? 'Recetas sin aceite, resuelves tus dudas y conoces los productos.' : 'Pruebas recetas sin aceite, resuelves tus dudas y conoces las promociones.'})],
  [/charla/i, () => ({clase: 'noche', detalle: 'Cómo funciona el negocio, los ingresos y el entrenamiento. Sin compromiso.'})], [/lanzamiento/i, () => ({detalle: 'Los premios del nuevo periodo y cómo ganarlos.'})],
  [/campo/i, () => ({sello: 'Vamos juntos', titulo: 'Salida a campo'})], [/m[oó]dulo/i, e => ({sello: 'Vamos juntos', titulo: 'Día de módulos', hora: nb('Desde ' + U.horaUi(e.h))})]];
function deInvitacion(e){
  const x = (LAMINA.find(([r]) => r.test(e.t)) || [0, () => ({})])[1](e), z = e.modo === 'zoom', calle = String(e.lugar || '').replace(/^oficina\s*·\s*/i, '').replace(/\bOf\. ?/i, 'oficina ');
  return Object.assign({sello: 'Te esperamos', titulo: e.t, clase: !x.foto && e.h >= '18:00' ? 'noche' : '', cuando: mayus(conDia(e.f)), hora: nb(U.horaUi(e.h)), pie: z ? [e.quien ? 'Con ' + quien(e) : 'Por Zoom', 'El enlace va en el mensaje'] : [calle, /cayma 628/i.test(calle) ? 'A media cuadra de la Av. Ejército' : '']}, x, e.nota ? {detalle: punto(mayus(e.nota.trim()))} : {});
}
const dibuja = async (f, d) => { if (!laminas) laminas = import('./laminas.js').catch(e => { laminas = null; throw new Error('No se pudo preparar la imagen. Revisa tu conexión.'); }); return (await laminas)[f](d); };
const blob = (c, tipo) => new Promise((r, x) => c.toBlob(b => b ? r(b) : x(new Error('No se pudo preparar la imagen.')), tipo, .93));
/* hace: el lienzo (o la dirección del volante que ya existe). En el teléfono se comparte con su texto; en la computadora se copia y se pega en WhatsApp */
function imagen(nombre, hace, texto){
  const caja = h('div', {class: 'lamina'}, h('p', {class: 'apoyo chico', role: 'status'}, 'Preparando la imagen…')); let lista = null;
  const arma = async () => {
    const x = await hace(), b = typeof x === 'string' ? await (await fetch(x)).blob() : await blob(x, 'image/jpeg'), ext = /png/.test(b.type) ? 'png' : 'jpg';
    return {f: new File([b], nombre.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() + '.' + ext, {type: b.type || 'image/jpeg'}), url: URL.createObjectURL(b), x};
  };
  const pinta = async () => {
    try { lista = await arma(); } catch (e) { caja.replaceChildren(h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'}, mensajeError(e)), h('button', {class: 'boton', type: 'button', onclick: () => { caja.replaceChildren(h('p', {class: 'apoyo chico', role: 'status'}, 'Preparando la imagen…')); pinta(); }}, 'Reintentar')); return; }
    const aviso_ = h('p', {class: 'apoyo chico', role: 'status'}), tel = U.enTelefono() && U.compartible(), bs = [];
    if (tel) { const b = h('button', {class: 'boton', type: 'button', onclick: async () => { const t = texto(); if (pendiente(t)) { aviso_.textContent = 'Falta el enlace del Zoom: ponlo arriba.'; return; } try { if (await U.compartir(lista.f, t) === 'pegar') aviso_.textContent = 'El texto ya está copiado: pégalo junto a la imagen.'; } catch (e) { if (e.name !== 'AbortError') aviso_.textContent = 'No se pudo compartir. Toca la imagen para abrirla y guárdala.'; } }}, U.enIphone() ? 'Compartir imagen' : 'Compartir imagen y texto'); bs.push(b); }
    else if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) { const b = h('button', {class: 'boton', type: 'button', onclick: async () => { try { await navigator.clipboard.write([new ClipboardItem({'image/png': aPng(lista.x)})]); b.textContent = 'Copiada ✓'; } catch (e) { b.textContent = 'No se pudo copiar'; } setTimeout(() => { b.textContent = 'Copiar imagen'; }, 1800); }}, 'Copiar imagen'); bs.push(b); }
    if (!U.enIphone()) bs.push(h('a', {class: 'boton', href: lista.url, download: lista.f.name}, 'Descargar'));
    caja.replaceChildren(h('a', {href: lista.url, target: '_blank', rel: 'noopener', 'aria-label': 'Ver la imagen en grande'}, h('img', {src: lista.url, alt: nombre})), h('div', {}, h('div', {class: 'acciones'}, bs), aviso_));
  };
  pinta();
  return caja;
}
async function aPng(x){ if (typeof x !== 'string') return blob(x, 'image/png'); const i = await createImageBitmap(await (await fetch(x)).blob()), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return blob(c, 'image/png'); }

/* ---------- el ranking y los ganadores del cierre ---------- */
async function elReporte(id){ if (!reps[id]) { const x = await rpc('ci_reportes', {p_id: id}); if (!x) throw new Error('No encuentro el reporte de cierre.'); reps[id] = x; } return reps[id]; }
function deRanking(a, rep){
  return con(rep.datos.t, () => ['ppv', 'gpv', 'af'].map(k => {
    const xs = ranking(k).filter(x => !suyos(x.id)).slice(0, 10), t = RANKING[k][1];
    if (!xs.length) return null;
    return {t: mayus(t), texto: rankingGrupo(k).split('\n\n')[0], nombre: 'Top ' + xs.length + ' ' + t + ' P' + D.periodo.n, d: {sello: 'Periodo ' + D.periodo.n, titulo: xs.length > 1 ? 'Top ' + xs.length : 'Primer lugar', sub: 'en ' + t, filas: xs.map(x => ({p: xs.findIndex(y => y.n === x.n) + 1, n: corto(x.id), v: k === 'af' ? plural(x.n, 'afiliado', 'afiliados') : mil(x.n) + ' puntos'})), pie: 'Gran trabajo equipo!!'}};
  }).filter(Boolean));
}
/* Ascensos, Empiece Ya y premios, juntos por premio. En la imagen van los nombres; en el texto, con @ para etiquetar */
function deGanadores(a, rep){
  return con(rep.datos.t, () => {
    const g = ganadores(), gs = [], de = (uno, varios_, xs) => { if (xs.length) gs.push({t: xs.length > 1 ? varios_ : uno, xs}); }, pr = new Map();
    de('Ascendió', 'Ascendieron', (D.subieron || []).filter(x => !suyos(x.p)).map(x => ({n: corto(x.p), d: TITULOS[x.a], s: ' a ' + TITULOS[x.a]})));
    de('Ganó su Empiece Ya', 'Ganaron su Empiece Ya', g.ey.filter(x => !suyos(x.p)).sort((x, y) => y.n - x.n).map(x => ({n: corto(x.p), d: 'Nivel ' + ROMANO[x.n], s: ' (nivel ' + ROMANO[x.n] + ')'})));
    g.pr.filter(([c, f]) => !(c.pide || {}).asciende_a && !suyos(f.p)).forEach(([c, f]) => { const p = elPremio(c.corto || c.premio).replace(/ \+ IGV$/, ''); pr.set(p, (pr.get(p) || []).concat([{n: corto(f.p)}])); });
    pr.forEach((xs, p) => de('Ganó ' + p, 'Ganaron ' + p, xs));
    const lineas = gs.map(x => x.t + ': ' + lista(x.xs.map(y => y.n + ' @' + (y.s || '')))).join('\n'), n = D.periodo.n;
    return {n: gs.length, uno: felicitaciones(), nombre: 'Ganadores P' + n, d: {sello: 'Periodo ' + n, titulo: gs.length === 1 && gs[0].xs.length === 1 ? 'Felicitaciones!' : 'Felicitaciones a nuestros ganadores!', grupos: gs, pie: 'Comienza un nuevo periodo!!'},
      texto: abre(cuandoSale(a), 'Cerramos el periodo ' + n + ', felicitaciones a cada uno(a) de ustedes por su esfuerzo!!!' + (lineas ? '\n\n' + lineas : '') + '\n\nY como siempre, cuando termina un periodo, comienza otro, que trae nuevas oportunidades!!! 🥳🥳', true)};
  });
}

/* ---------- cada aviso ---------- */
const pendiente = t => t.includes(FALTA);
const titulo_ = a => a.t === 'evento' ? ev(a).t : a.t === 'extra' ? 'Último día del ' + a.pct + ' % adicional' : a.t === 'ranking' ? 'Ranking del ' + P(a.ind) : 'Ganadores del ' + P(a.ind);
function detalle(a){
  const e = ev(a), t = ahora();
  if (!e) return a.t === 'extra' ? mayus(dice(a.desde.slice(0, 10), t)) : a.t === 'ranking' ? 'Ventas personales, puntos de grupo y afiliados' : 'Ascensos, Empiece Ya y premios, con su imagen';
  return [mayus(dice(e.f, t)) + ', ' + U.horaUi(e.h), e.quien ? 'con ' + quien(e) : '', e.modo !== 'zoom' && !U.enOficinaE(e) ? e.lugar : '', e.modo === 'zoom' && !e.enlace ? 'falta el enlace' : ''].filter(Boolean).join(' · ');
}
/* Un texto con su imagen. La clave guarda lo que Nelson cambie, solo por ese día */
function pieza(a, k, x){
  const K = K_B + a.c + k + '_' + cuandoSale(a).slice(0, 10), e = ev(a), error = h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'}); let t = leer(K) || x.texto;
  if (e && e.enlace) t = t.split(FALTA).join(e.enlace);
  const area = h('textarea', {class: 'campo crece', rows: 4, 'aria-label': 'Mensaje para el grupo' + (x.t ? ': ' + x.t : ''), oninput: () => { guardar(K, area.value); error.textContent = ''; U.alto(area); }}, t);
  const listo = f => () => { if (pendiente(area.value)) { error.textContent = 'Falta el enlace del Zoom: ponlo arriba.'; return; } f(); };
  const copia_ = h('button', {class: 'boton', type: 'button', onclick: listo(() => copiar(area.value, copia_))}, 'Copiar');
  const nodo = h('div', {class: 'pieza-grupo'}, x.t ? h('h4', {}, x.t) : null, area, h('div', {class: 'burbuja-pie'}, copia_, h('button', {class: 'boton', type: 'button', onclick: listo(() => window.open('https://wa.me/?text=' + encodeURIComponent(area.value), '_blank', 'noopener'))}, 'Abrir en WhatsApp')), error, x.hace ? imagen(x.nombre, x.hace, () => area.value) : null);
  return {nodo, area, original: x.texto, olvida: () => { try { localStorage.removeItem(K); } catch (y) {} }};
}
async function piezas(a){
  const e = ev(a);
  if (a.t === 'evento') { const f = G.flyers[e.f + '-' + e.h.replace(':', '')]; return [pieza(a, '', {texto: invita(a), nombre: e.t + ' ' + U.diaUi(e.f), hace: () => f ? SB_URL + '/storage/v1/object/public/entrenamientos/' + f.ruta.split('/').map(encodeURIComponent).join('/') : dibuja('invitacion', deInvitacion(e))})]; }
  if (a.t === 'extra') return [pieza(a, '', {texto: ultimo(a), nombre: 'Ultimo dia del ' + a.pct + ' por ciento', hace: () => dibuja('ultimoDia', {sello: 'Último día', pct: a.pct, que: 'de puntaje adicional', cuando: 'Hoy ' + conDia(a.desde.slice(0, 10)), pie: 'Cada venta de hoy suma más'})})];
  const rep = await elReporte(a.rep);
  if (a.t === 'ranking') { const t = cuandoSale(a); return deRanking(a, rep).map((x, i) => pieza(a, ':' + i, {t: x.t, texto: i ? x.texto : abre(t, x.texto, true), nombre: x.nombre, hace: () => dibuja('top', x.d)})); }
  const g = deGanadores(a, rep), p = pieza(a, '', {texto: g.texto, nombre: g.nombre, hace: g.n ? () => dibuja('ganadores', g.d) : null});
  if (g.uno.length) p.nodo.append(h('details', {}, h('summary', {}, 'Uno por uno, para etiquetar (' + g.uno.length + ')'), g.uno.map(t => h('div', {style: 'margin-top:10px'}, h('div', {class: 'burbuja'}, t), h('div', {class: 'burbuja-pie'}, h('button', {class: 'boton', type: 'button', onclick: y => copiar(t, y.currentTarget)}, 'Copiar'))))));
  return [p];
}
function fila(a, der){
  const e = ev(a), zoom = e && e.modo === 'zoom', caja = h('details', {class: 'bloque'}, h('summary', {}, h('span', {}, h('b', {}, titulo_(a)), h('small', {}, detalle(a))), h('span', {class: 'cuantos'}, der || '')));
  const abrir = async () => {
    if (caja.open) abiertos.add(a.c); else { abiertos.delete(a.c); return; }
    if (caja.dataset.listo) return; caja.dataset.listo = '1';
    const cuerpo = h('div', {class: 'resto'}, h('p', {class: 'apoyo'}, 'Armando el mensaje…')), error = h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'}); caja.append(cuerpo);
    let ps; try { ps = await piezas(a); } catch (x) { cuerpo.replaceChildren(h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'}, mensajeError(x))); delete caja.dataset.listo; caja.addEventListener('toggle', () => cuerpo.remove(), {once: true}); return; }
    const fin = async est => {
      si.disabled = no.disabled = true; error.textContent = '';
      try {
        const t = ps.map(p => p.area.value.trim()).join('\n\n'), o = ps.map(p => p.original.trim()).join('\n\n'), r = await rpc('me_grupo_anotar', {p_clave: a.c, p_estado: est, p_texto: est === 'enviado' ? t : null, p_borrador: est === 'enviado' && o !== t ? o : null, p_evento: a.ev || null});
        G.envios = G.envios.filter(v => v.c !== a.c).concat([{id: r.id, c: a.c, ev: a.ev || null, e: est, en: r.en}]); ps.forEach(p => p.olvida()); abiertos.delete(a.c); guardarG();
        aviso.textContent = est === 'enviado' ? 'Anotado.' : 'Esta vez no va.'; pintar();
      } catch (x) { si.disabled = no.disabled = false; error.textContent = mensajeError(x); }
    };
    const si = h('button', {class: 'boton fuerte', type: 'button', onclick: () => fin('enviado')}, 'Ya lo envié'), no = h('button', {class: 'boton', type: 'button', onclick: () => fin('no_va')}, 'No va esta vez');
    cuerpo.replaceChildren(...[zoom && !e.enlace ? h('div', {class: 'destaca', style: 'margin:0 0 12px'}, h('p', {}, 'Falta el enlace de este Zoom.'), U.campoEvento(e, 'enlace')) : null, ...ps.map(p => p.nodo),
      e ? h('details', {class: 'ajuste'}, h('summary', {}, e.nota ? (zoom ? 'El tema: ' : 'Qué haremos: ') + e.nota : zoom ? 'Agregar el tema' : 'Agregar qué haremos'), U.campoEvento(e, 'nota')) : null, zoom && e.enlace ? h('details', {class: 'ajuste'}, h('summary', {}, 'Cambiar el enlace'), U.campoEvento(e, 'enlace')) : null,
      h('div', {class: 'acciones', style: 'margin-top:12px'}, si, no), error].filter(Boolean));
    ps.forEach(p => U.alto(p.area));
  };
  caja.addEventListener('toggle', abrir); if (abiertos.has(a.c)) caja.open = true;
  return caja;
}

/* ---------- en la bandeja ---------- */
const guardarG = () => guardar(K_G, G, sessionStorage);
async function cargar(){ if (!G) G = leer(K_G, sessionStorage); try { const x = await rpc('me_grupo_datos'); G = Object.assign(x, {t0: Date.now()}); falla = ''; guardarG(); } catch (e) { falla = e.status === 401 ? '' : mensajeError(e); } }
/* El ranking y los ganadores salen con el reporte de cierre, el viernes después de las 2: se avisa desde unos días antes */
function delCierre(){ const L = V || D, f = L && U.mas(L.periodo.hasta, 2); return L && L.periodo.abierto && f >= ahora().slice(0, 10) && entre(ahora(), f) <= 7 && !G.avisos.some(a => a.t === 'ranking' && a.ind === L.ind) ? f : null; }
const desdeQue = a => a.desde.slice(11) >= '13:00' ? 'desde la 1 p. m.' : 'en la mañana';
function vista(){
  if (!G) return falla ? h('section', {class: 'seccion'}, h('h2', {}, 'Para el grupo'), h('p', {class: 'aviso-error', role: 'alert'}, falla)) : null;
  const ya = tocan(), sig = luego(), dias = [...new Set(sig.map(a => a.desde.slice(0, 10)))], hoyE = G.envios.filter(v => U.enLima(v.en) === ahora().slice(0, 10)), ci = delCierre(), de = v => (G.avisos.find(a => a.c === v.c) || {}), nom_ = v => v.ev && U.evento(v.ev) ? U.evento(v.ev).t : de(v).t ? titulo_(de(v)) : /^extra/.test(v.c) ? 'Último día del puntaje adicional' : /^ranking/.test(v.c) ? 'Ranking' : 'Ganadores';
  if (!ya.length && !sig.length && !hoyE.length && !ci) return null;
  const dia_ = f => entre(ahora(), f) === 0 ? 'Más tarde' : entre(ahora(), f) === 1 ? 'Mañana ' + U.diaUi(f) : mayus(conDia(f));
  return h('section', {class: 'seccion', id: 'para-grupo'}, h('h2', {}, 'Para el grupo'), h('p', {class: 'apoyo'}, ya.length ? 'Toca uno, revisa el texto y mándalo con su imagen.' : sig.length ? 'Por ahora ninguno. Lo siguiente, ' + (dias[0] === ahora().slice(0, 10) ? 'hoy ' + desdeQue(sig[0]) : (entre(ahora(), dias[0]) === 1 ? 'mañana ' : 'el ') + U.diaUi(dias[0]) + ' ' + desdeQue(sig[0])) + ': ' + minus(titulo_(sig[0])) + '.' : 'Por ahora ninguno.'), falla ? h('p', {class: 'chico', role: 'alert', style: 'color:var(--alto)'}, falla) : null,
    ya.map(a => fila(a)),
    sig.length || ci ? h('details', {open: abiertos.has('luego'), ontoggle: x => { if (x.target === x.currentTarget) abiertos[x.target.open ? 'add' : 'delete']('luego'); }}, h('summary', {}, 'Lo que sigue para el grupo' + (sig.length ? ' (' + sig.length + ')' : '')), dias.map(f => [h('h3', {class: 'sub'}, dia_(f)), sig.filter(a => a.desde.slice(0, 10) === f).map(a => fila(a, desdeQue(a)))]), ci ? h('p', {class: 'apoyo chico', style: 'margin-top:14px'}, 'El ' + conDia(ci) + ', con el reporte de cierre del ' + P((V || D).ind) + ', salen el ranking y los ganadores.') : null) : null,
    hoyE.length ? h('details', {}, h('summary', {}, 'Hoy ya marcaste ' + hoyE.length), h('div', {class: 'filas'}, hoyE.slice().reverse().map(v => h('div', {class: 'fila'}, h('div', {class: 'item-cab'}, h('strong', {}, nom_(v)), h('span', {class: 'item-que'}, v.e === 'no_va' ? 'No va' : 'Enviado, ' + cuandoHora(v.en).replace(/^.*, /, ''))), h('button', {class: 'enlace', type: 'button', onclick: async x => { const b = x.currentTarget; b.disabled = true; try { await rpc('me_grupo_deshacer', {p_id: v.id}); G.envios = G.envios.filter(y => y !== v); guardarG(); pintar(); } catch (e) { b.disabled = false; b.textContent = mensajeError(e); } }}, 'Deshacer'))))) : null);
}
return {cargar, vista, tocan: () => { try { return tocan().length; } catch (e) { return 0; } }, get listo(){ return !!G; },
  avisos: () => G.avisos.filter(sirve), texto: a => a.t === 'evento' ? invita(a) : a.t === 'extra' ? ultimo(a) : '', lamina: a => deInvitacion(ev(a)), cierre: async a => { const r = await elReporte(a.rep); return {ranking: deRanking(a, r), ganadores: deGanadores(a, r)}; }};
})();

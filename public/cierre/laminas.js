/* Motor de equipo · Las imágenes que van al grupo: la invitación de cada actividad, el TOP 10, los ganadores y el último día del puntaje adicional.
   Se dibujan en el teléfono, con el estilo de las piezas que Nelson aprobó en diciembre de 2026: crema, marino y dorado. Reciben datos y devuelven
   un lienzo; no saben nada de la página. Los títulos usan «Equipo Titulo», que es Playfair Display con las cifras alineadas (ver fuentes/LICENCIA.txt). */
const W = 1080, MARINO = '#0c1230', CREMA = '#fbf5ea', ORO = '#f0bf62', ORO2 = '#c9973a', LADO = 70;
const T = px => 'italic 900 ' + px + 'px "Equipo Titulo", serif', X = (px, peso = 800) => peso + ' ' + px + 'px "Red Hat Display", sans-serif', CUR = px => 'italic 500 ' + px + 'px "Red Hat Display", sans-serif';
const DE = f => new URL('fuentes/' + f, import.meta.url).href;

let letras = null, ollas = null;
/* Las tipografías y la foto se piden una sola vez, la primera que hacen falta */
export function preparar(conFoto){
  if (!letras) letras = Promise.all([['Equipo Titulo', 'equipo-titulo.woff2', {style: 'italic', weight: '900'}], ['Red Hat Display', 'red-hat-display-latin-800-normal.woff2', {weight: '800'}],
    ['Red Hat Display', 'red-hat-display-latin-700-normal.woff2', {weight: '700'}], ['Red Hat Display', 'red-hat-display-latin-500-italic.woff2', {style: 'italic', weight: '500'}]]
    .map(([n, f, d]) => new FontFace(n, 'url("' + DE(f) + '")', d).load().then(x => document.fonts.add(x)))).catch(() => { letras = null; throw new Error('No se pudo preparar la imagen. Revisa tu conexión e intenta de nuevo.'); });
  if (conFoto && !ollas) ollas = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => { ollas = null; r(null); }; i.src = DE('ollas.webp'); });      // sin la foto, la invitación sale igual
  return Promise.all([letras, conFoto ? ollas : null]).then(x => x[1]);
}

/* ---------- piezas ---------- */
function lienzo(alto){ const e = document.createElement('canvas'); e.width = W; e.height = Math.round(alto); return [e, e.getContext('2d')]; }
const aire = (c, px) => { if ('letterSpacing' in c) c.letterSpacing = px + 'px'; };
const ancho = (c, t) => c.measureText(t).width;
function degradado(c, x0, y0, x1, y1, ...pasos){ const g = c.createLinearGradient(x0, y0, x1, y1); pasos.forEach(([p, k]) => g.addColorStop(p, k)); return g; }
const dorado = (c, x, y, w, alto) => degradado(c, x, y, x + w, y + alto * .3, [0, '#fbe0a3'], [.55, ORO], [1, '#f7d693']);
function caja(c, x, y, w, alto, r){ c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + alto, r); c.arcTo(x + w, y + alto, x, y + alto, r); c.arcTo(x, y + alto, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function fondo(c, alto, clase){
  if (clase === 'noche') { c.fillStyle = MARINO; c.fillRect(0, 0, W, alto); const g = c.createRadialGradient(W / 2, alto * .3, 0, W / 2, alto * .3, 900); g.addColorStop(0, '#1b2655'); g.addColorStop(1, 'rgba(12,18,48,0)'); c.fillStyle = g; }
  else c.fillStyle = clase === 'oro' ? degradado(c, 0, 0, W * .3, alto, [0, '#fbe3ad'], [.6, '#f3c872'], [1, '#ecb655']) : degradado(c, 0, 0, 0, alto, [0, CREMA], [.55, '#f7efe1'], [1, '#efe6d8']);
  c.fillRect(0, 0, W, alto);
}
function cabecera(c, y, clase){
  const a = 'Rena Ware', b = 'Representante independiente';
  c.textAlign = 'left'; c.fillStyle = clase === 'noche' ? CREMA : MARINO; c.font = X(40); aire(c, -.3); const wa = ancho(c, a); c.font = CUR(25); aire(c, 0); const x = (W - wa - 43 - ancho(c, b)) / 2;
  c.fillText(b, x + wa + 43, y - 4); c.font = X(40); aire(c, -.3); c.fillText(a, x, y);
  c.fillStyle = clase === 'oro' ? MARINO : ORO2; c.fillRect(x + wa + 20, y - 32, 3, 37); aire(c, 0);
}
function sello(c, t, y, clase){                              // la etiqueta redonda de arriba; y es su borde
  c.font = X(38); aire(c, -.3); const w = ancho(c, t) + 64, x = (W - w) / 2;
  caja(c, x, y, w, 76, 38); c.fillStyle = clase === 'oro' ? MARINO : dorado(c, x, y, w, 76); c.fill();
  c.fillStyle = clase === 'oro' ? CREMA : MARINO; c.textAlign = 'center'; c.fillText(t, W / 2, y + 51); aire(c, 0);
}
function partir(c, t, w){ const out = []; let l = ''; for (const p of String(t).split(' ')) { const x = l ? l + ' ' + p : p; if (l && ancho(c, x) > w) { out.push(l); l = p; } else l = x; } if (l) out.push(l); return out; }
function parejo(c, t, w){                                    // los mismos renglones, pero de largo parecido
  const n = partir(c, t, w).length; if (n < 2) return partir(c, t, w);
  let a = w / n * .8, b = w; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (partir(c, t, m).length > n) a = m; else b = m; }
  return partir(c, t, b);
}
/* El tamaño más grande con el que el texto cabe en esos renglones */
function queQuepa(c, t, letra, {max, min, renglones = 1, w = W - 2 * LADO, junta = 0}){
  for (let px = max; ; px -= 2) { c.font = letra(px); aire(c, px * junta); const ls = parejo(c, t, w); if (px <= min || ls.length <= renglones && ls.every(l => ancho(c, l) <= w)) return {px, ls}; }
}
const TIT = {junta: -.02};
function estrella(c, x, y, r){ c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .27 : r; c[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * q, y - Math.cos(a) * q); } c.closePath(); c.fill(); }
/* Puntitos dorados en los bordes. Salen del nombre: la misma lámina siempre queda igual */
function fiesta(c, alto, semilla){
  let s = 7; for (const k of semilla) s = (s * 31 + k.charCodeAt(0)) >>> 0;
  const azar = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < Math.round(alto / 15); i++) { const lado = azar() < .5, x = azar() * 92, y = azar() * alto; c.globalAlpha = .25 + azar() * .7; c.fillStyle = ORO; c.beginPath(); c.arc(lado ? x : W - x, y, 2 + azar() * 5, 0, 7); c.fill(); }
  c.globalAlpha = 1;
}

/* ---------- la invitación de una actividad ----------
   {clase: 'noche' | null, sello, titulo, detalle, foto: true, cuando: 'Martes 5 de enero', hora: '9:30 a. m.', pie: ['Av. …', 'A media cuadra…']} */
export async function invitacion(d){
  const img = await preparar(d.foto), alto = 1350, noche = d.clase === 'noche', tinta = noche ? CREMA : MARINO, [e, c] = lienzo(alto), pie = (d.pie || []).filter(Boolean);
  fondo(c, alto, d.clase); cabecera(c, 104, d.clase); c.textAlign = 'center';
  // de abajo hacia arriba: el lugar, la caja con el día y la hora, y lo demás al centro del espacio que queda
  const p1 = pie[0] ? queQuepa(c, pie[0], X, {max: 50, min: 30, junta: -.016}) : null, p2 = pie[1] ? queQuepa(c, pie[1], p => X(p, 700), {max: 37, min: 26}) : null;
  const y2 = alto - 78, y1 = p2 ? y2 - 56 : y2, hc = 250, yc = (p1 ? y1 - 92 : y2) - hc, a = 150, b = yc - 34;
  const ti = queQuepa(c, d.titulo, T, Object.assign({max: img ? 108 : 124, min: 64, renglones: img ? 2 : 3}, TIT)), st = ti.px * 1.05;
  const de = d.detalle ? queQuepa(c, d.detalle, p => X(p, 700), {max: 44, min: 32, renglones: 3, w: 900, junta: -.011}) : null, sd = de ? de.px * 1.26 : 0;
  const hi = img ? Math.min(330, b - a - 76 - 34 - ti.ls.length * st - (de ? 26 + de.ls.length * sd : 0) - 20) : 0, conImg = hi > 170;
  const suma = 76 + 34 + ti.ls.length * st + (de ? 26 + de.ls.length * sd : 0) + (conImg ? 20 + hi : 0), y0 = a + Math.max(0, (b - a - suma) / 2);
  if (conImg) {                                              // primero la foto, con una luz detrás para que no se le note el borde: los textos van encima
    const yi0 = y0 + suma - hi, wi = Math.min(820, hi * img.width / img.height), h2 = wi * img.height / img.width, yi = yi0 + (hi - h2) / 2, g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, '#fff'); g.addColorStop(.5, 'rgba(255,255,255,.96)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.save(); c.translate(W / 2, yi + h2 / 2); c.scale(wi * .68, h2 * .86); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
    c.globalCompositeOperation = 'multiply'; c.drawImage(img, (W - wi) / 2, yi, wi, h2); c.globalCompositeOperation = 'source-over';
  }
  const pinta = (q, letra, y, junta = 0) => { c.font = letra(q.px); aire(c, q.px * junta); c.fillText(q.ls[0], W / 2, y); aire(c, 0); };
  c.fillStyle = tinta; if (p1) pinta(p1, X, y1, -.016); if (p2) { c.globalAlpha = .88; pinta(p2, p => X(p, 700), y2); c.globalAlpha = 1; }
  caja(c, 60, yc, 960, hc, 44); c.fillStyle = noche ? dorado(c, 60, yc, 960, hc) : MARINO; c.fill();
  c.fillStyle = noche ? MARINO : ORO; pinta(queQuepa(c, d.cuando, X, {max: 47, min: 32, w: 880}), X, yc + 78);
  c.fillStyle = noche ? MARINO : CREMA; pinta(queQuepa(c, d.hora, T, Object.assign({max: 122, min: 70, w: 880}, TIT)), T, yc + 196, TIT.junta);
  let y = y0; sello(c, d.sello, y, d.clase); y += 76 + 34;
  c.fillStyle = tinta; c.font = T(ti.px); aire(c, ti.px * TIT.junta); ti.ls.forEach(l => { c.fillText(l, W / 2, y + st * .79); y += st; });
  if (de) { y += 26; c.font = X(de.px, 700); aire(c, de.px * -.011); de.ls.forEach(l => { c.fillText(l, W / 2, y + sd * .76); y += sd; }); }
  aire(c, 0);
  return e;
}

/* ---------- el TOP 10 ----------
   {sello: 'Periodo 26', titulo: 'Top 10', sub: 'en ventas personales', filas: [{p: 1, n: 'Rosa Pérez', v: '1,359 puntos'}], pie}. p es el puesto: quienes empatan llevan el mismo */
export async function top(d){
  await preparar(); const alto = 1350, [e, c] = lienzo(alto), n = d.filas.length, paso = Math.min(104, 800 / n), y0 = 452 + (1246 - 452 - paso * n) / 2, k = paso / 80;
  fondo(c, alto); cabecera(c, 104); sello(c, d.sello, 150); c.textAlign = 'center'; c.fillStyle = MARINO;
  const t = queQuepa(c, d.titulo, T, Object.assign({max: 128, min: 70}, TIT)); c.fillText(t.ls[0], W / 2, 352);
  const s = queQuepa(c, d.sub, p => X(p, 700), {max: 46, min: 30}); c.fillText(s.ls[0], W / 2, 420); aire(c, 0);
  d.filas.forEach((x, i) => {
    const y = y0 + i * paso, m = y + paso / 2, puesto = x.p || i + 1, primero = puesto < 4, r = 27 * Math.min(1.16, k);
    if (i === 0) { caja(c, 46, y + 4, W - 92, paso - 8, 26); c.fillStyle = MARINO; c.fill(); } else if (i > 1) { c.fillStyle = 'rgba(12,18,48,.13)'; c.fillRect(LADO + 8, y - 1, W - 2 * LADO - 16, 2); }
    c.beginPath(); c.arc(LADO + 38, m, r, 0, 7); c.fillStyle = primero ? dorado(c, LADO, m - r, 76, r * 2) : MARINO; c.fill();
    c.textAlign = 'center'; c.fillStyle = primero ? MARINO : ORO; c.font = T(Math.round(r * 1.16)); c.fillText(puesto, LADO + 37, m + r * .4);
    c.textAlign = 'right'; c.fillStyle = i ? MARINO : ORO; c.font = X(Math.round(Math.min(40, 36 * k))); aire(c, -.4); const wv = ancho(c, x.v); c.fillText(x.v, W - LADO - 16, m + 13);
    c.textAlign = 'left'; c.fillStyle = i ? MARINO : CREMA; const q = queQuepa(c, x.n, X, {max: Math.round(Math.min(46, 42 * k)), min: 24, w: W - 2 * LADO - 110 - wv - 40, junta: -.012}); c.fillText(q.ls[0], LADO + 94, m + 14); aire(c, 0);
  });
  if (d.pie) { c.textAlign = 'center'; c.fillStyle = MARINO; const q = queQuepa(c, d.pie, T, Object.assign({max: 50, min: 30}, TIT)); c.fillText(q.ls[0], W / 2, 1308); aire(c, 0); }
  return e;
}

/* ---------- los ganadores ----------
   {sello: 'Periodo 26', titulo, grupos: [{t: 'Ganaron su Empiece Ya', xs: [{n: 'Rosa Pérez', d: 'Nivel I'}]}], pie}. Si son muchos, la lámina crece; nunca se corta un nombre */
export async function ganadores(d){
  await preparar(); const n = d.grupos.reduce((s, g) => s + g.xs.length, 0), [, c0] = lienzo(10), k = n <= 4 ? 1.3 : n <= 7 ? 1.08 : n <= 12 ? .92 : .8;
  const ti = queQuepa(c0, d.titulo, T, Object.assign({max: 112, min: 64, renglones: 2, w: 900}, TIT)), st = ti.px * 1.05, hg = 62 * k, hx = x => (x.d ? 108 : 70) * k, entre = 34 * k;
  const alt = d.grupos.reduce((s, g) => s + hg + g.xs.reduce((a, x) => a + hx(x), 0), 0) + entre * (d.grupos.length - 1), arriba = 292 + ti.ls.length * st + 44, abajo = 128, alto = Math.max(1350, arriba + alt + abajo + 40), [e, c] = lienzo(alto);
  fondo(c, alto, 'noche'); fiesta(c, alto, d.sello + d.titulo + n); cabecera(c, 104, 'noche'); sello(c, d.sello, 150, 'noche');
  let y = 270; c.textAlign = 'center'; c.fillStyle = ORO; c.font = T(ti.px); aire(c, ti.px * TIT.junta); ti.ls.forEach(l => { c.fillText(l, W / 2, y + st * .79); y += st; }); aire(c, 0);
  y = arriba + Math.max(0, (alto - abajo - arriba - alt) / 2);
  d.grupos.forEach((g, i) => {
    const q = queQuepa(c, g.t, X, {max: Math.round(36 * k), min: 24, w: 760}), w = ancho(c, q.ls[0]); c.fillStyle = ORO; c.fillText(q.ls[0], W / 2, y + hg * .5);
    c.fillStyle = 'rgba(240,191,98,.5)'; c.fillRect(W / 2 - w / 2 - 92, y + hg * .32, 66, 2); c.fillRect(W / 2 + w / 2 + 26, y + hg * .32, 66, 2); y += hg;
    g.xs.forEach(x => {
      c.fillStyle = CREMA; const a = queQuepa(c, x.n, X, {max: Math.round(56 * k), min: 30, w: 860, junta: -.014}); c.fillText(a.ls[0], W / 2, y + 50 * k); aire(c, 0);
      if (x.d) { c.fillStyle = '#f7d693'; const b = queQuepa(c, x.d, CUR, {max: Math.round(36 * k), min: 22, w: 860}); c.fillText(b.ls[0], W / 2, y + 92 * k); }
      y += hx(x);
    });
    if (i < d.grupos.length - 1) y += entre;
  });
  if (d.pie) { c.fillStyle = CREMA; const q = queQuepa(c, d.pie, T, Object.assign({max: 50, min: 30, w: 880}, TIT)); c.fillText(q.ls[0], W / 2, alto - 66); aire(c, 0); }
  return e;
}

/* ---------- el último día del puntaje adicional ----------
   {sello: 'Último día', pct: 15, que: 'de puntaje adicional', cuando: 'Hoy miércoles 13 de enero', pie} */
export async function ultimoDia(d){
  await preparar(); const alto = 1350, [e, c] = lienzo(alto);
  fondo(c, alto, 'oro'); cabecera(c, 104, 'oro'); sello(c, d.sello, 196, 'oro'); c.fillStyle = MARINO;
  estrella(c, 148, 838, 54); estrella(c, 936, 872, 38); estrella(c, 146, 316, 30); estrella(c, 930, 268, 40); c.textAlign = 'center';
  const a = queQuepa(c, d.pct + '%', T, {max: 430, min: 200, w: 860, junta: -.03}); c.fillText(a.ls[0], W / 2, 690);
  const b = queQuepa(c, d.que, T, Object.assign({max: 104, min: 60, renglones: 2}, TIT)); let y = 690 + 128; b.ls.forEach(l => { c.fillText(l, W / 2, y); y += b.px * 1.05; }); aire(c, 0);
  caja(c, 60, 986, 960, 158, 44); c.fill(); c.fillStyle = ORO; const q = queQuepa(c, d.cuando, X, {max: 60, min: 36, w: 880, junta: -.014}); c.fillText(q.ls[0], W / 2, 986 + 98); aire(c, 0);
  if (d.pie) { c.fillStyle = MARINO; const p = queQuepa(c, d.pie, x => X(x, 700), {max: 42, min: 28}); c.fillText(p.ls[0], W / 2, 1240); }
  return e;
}

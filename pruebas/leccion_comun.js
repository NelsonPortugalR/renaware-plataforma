// Lo común de las pruebas de las lecciones en tarjetas (public/lecciones/<clave>/): el sitio servido desde public/,
// Supabase simulado, un Entrenamientos de mentira en /asesores/ y las ayudas para moverse por las tarjetas como en un
// celular. Lo usan prueba_leccion.js (Círculo de influencia), prueba_leccion_frase.js (La frase de oro),
// prueba_leccion_modulo.js (El módulo), prueba_leccion_taller.js (Taller de cocina) y prueba_leccion_primero.js
// (Primero, la cita).
const {chromium} = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');

const SB = 'https://kiexpdaaoegbtesqmaff.supabase.co';
const PRIMERO = 'bb8d52fd-2367-446c-ab63-7e8709fb71a5';   // «Primero, la cita» en ent_lecciones
const CIRCULO = '1073598c-ba3f-4ced-a397-8a99ee4e4680';   // «Círculo de influencia» en ent_lecciones
const FRASE = 'bc7ed0d0-4975-4e6f-bffe-7bd237a29e7e';     // «La frase de oro»
const MODULO = '685dfe96-8da0-48ee-ace5-5e3cdbd57ccc';    // «El módulo»
const TALLER = '821cd176-028c-483b-9b97-1b520e9406d6';    // «Taller de cocina» (módulo «Haz la presentación»)
const RAIZ = path.join(__dirname, '..', 'public');
const TIPOS = {'.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.js': 'text/javascript'};
const PLATAFORMA_FALSA = '<!DOCTYPE html><meta charset="utf-8"><title>Entrenamientos</title><p id="app">Entrenamientos</p>';

// clave: la carpeta de la lección en public/lecciones/; leccion: su id en ent_lecciones.
function prueba(clave, leccion) {
  const P = {SB, PRIMERO, CIRCULO, FRASE, MODULO, TALLER, LECCION: leccion, SALIDA: process.argv[2] || null, fallas: 0, llamadas: [], errores: [], ESC: {}, SITIO: '', URL_LECCION: ''};
  if (P.SALIDA) fs.mkdirSync(P.SALIDA, {recursive: true});
  P.ok = (c, t, extra) => {
    console.log((c ? '✔ ' : '✗ ') + t + (!c && extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));
    if (!c) P.fallas++;
  };

  // ---------- el sitio, servido desde public/ ----------
  const srv = http.createServer((req, res) => {
    let ruta = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
    if (ruta.endsWith('/')) ruta += 'index.html';
    const f = path.join(RAIZ, ruta);
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no existe'); return; }
    res.writeHead(200, {'content-type': TIPOS[path.extname(f)] || 'application/octet-stream'});
    fs.createReadStream(f).pipe(res);
  });

  // ---------- Supabase simulado ----------
  // ESC: lo que responde la base en cada caso. recursos: los materiales de la lección que se prueba; completada: la
  // plataforma ya la tiene completada; falla: ent_datos se cae; fraseOculta: «La frase de oro» oculta a las asesoras;
  // tallerOculto y primeroOculto: lo mismo con «Taller de cocina» y con «Primero, la cita». Los módulos vienen como
  // los manda ent_datos: a la asesora no le llegan las lecciones ocultas; a la oficina, sí. «El Facebook» y «La
  // presentación en casa» traen un video: el de otra lección no debe salir en esta.
  function datos(tok) {
    const oficina = tok === 'tok-adm';
    const recursos = id => (id === leccion ? P.ESC.recursos || [] : []);
    const lecciones = [
      {id: PRIMERO, titulo: 'Primero, la cita', orden: 1, activo: !P.ESC.primeroOculto, recursos: recursos(PRIMERO)},
      {id: CIRCULO, titulo: 'Círculo de influencia', orden: 2, activo: true, recursos: recursos(CIRCULO)},
      {id: FRASE, titulo: 'La frase de oro', orden: 3, activo: !P.ESC.fraseOculta, recursos: recursos(FRASE)},
      {id: MODULO, titulo: 'El módulo', orden: 4, activo: true, recursos: recursos(MODULO)},
      {id: 'facebook', titulo: 'El Facebook', orden: 5, activo: true, recursos: [{id: 'x1', tipo: 'video', ruta: 'otra/video.mp4', activo: true}]}];
    const presentacion = [
      {id: 'presentacion', titulo: 'La presentación en casa', orden: 1, activo: true, recursos: [{id: 'x2', tipo: 'video', ruta: 'otra/presentacion.mp4', activo: true}, {id: 'x3', tipo: 'guia', ruta: 'otra/guia.pdf', activo: true}]},
      {id: 'oficina', titulo: 'La presentación en la oficina', orden: 2, activo: true, recursos: []},
      {id: TALLER, titulo: 'La presentación grupal (taller de cocina)', orden: 3, activo: !P.ESC.tallerOculto, recursos: recursos(TALLER)},
      {id: 'service', titulo: 'El service (taller de cocina)', orden: 4, activo: true, recursos: []},
      {id: 'guiones', titulo: 'Guiones de venta de productos', orden: 5, activo: true, recursos: []}];
    return {rol: oficina ? 'admin' : 'asesor', archivos_base: SB + '/storage/v1/object/public/entrenamientos/',
      modulos: [{id: 'm2', titulo: 'Consigue citas', lecciones: lecciones.filter(l => oficina || l.activo)},
                {id: 'm4', titulo: 'Haz la presentación', lecciones: presentacion.filter(l => oficina || l.activo)}]};
  }
  async function manejar(route, request) {
    const u = request.url();
    const json = (st, d) => route.fulfill({status: st, contentType: 'application/json', body: JSON.stringify(d)});
    if (u.startsWith(SB + '/rest/v1/rpc/')) {
      const fn = u.split('/rpc/')[1].split('?')[0];
      const b = JSON.parse(request.postData() || '{}');
      P.llamadas.push({fn, b});
      if (!['tok-ase', 'tok-adm'].includes(b.p_token)) return json(400, {message: 'Sesion invalida'});
      if (fn === 'ent_progreso_marcar') {
        if (b.p_token === 'tok-adm') return json(200, {ok: true, progreso: null});
        return json(200, {ok: true, progreso: P.ESC.completada || b.p_estado === 'completado' ? 'completado' : 'visto'});
      }
      if (fn === 'ent_datos') return P.ESC.falla ? json(500, {message: 'se cayó algo'}) : json(200, datos(b.p_token));
      return json(404, {message: 'sin simular: ' + fn});
    }
    if (u.startsWith(SB + '/storage/')) return route.fulfill({status: 404, body: ''});
    if (u.startsWith(P.SITIO + '/asesores/')) {
      return route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: PLATAFORMA_FALSA + '<a id="ir" href="/lecciones/' + clave + '/">Empezar la lección</a>'});
    }
    if (u.startsWith(P.SITIO + '/')) return route.continue();
    return route.abort();
  }
  P.rpcs = fn => P.llamadas.filter(c => c.fn === fn);

  P.celular = {viewport: {width: 360, height: 640}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light'};
  P.abrir = async (browser, opciones, {sesion = null, esc = {}, url} = {}) => {
    P.ESC = esc;
    P.llamadas = [];
    const ctx = await browser.newContext(Object.assign({locale: 'es-PE'}, opciones));
    if (sesion) await ctx.addInitScript(k => { try { localStorage.setItem(k[0], JSON.stringify(k[1])); } catch (e) {} },
      sesion === 'oficina' ? ['rw_ent_admin', 'tok-adm'] : ['rw_asesor_token', 'tok-ase']);
    await ctx.route('**/*', manejar);
    const page = await ctx.newPage();
    page.on('pageerror', e => P.errores.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) P.errores.push('console: ' + m.text()); });
    await page.goto(url || P.URL_LECCION, {waitUntil: 'domcontentloaded'});
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    return {ctx, page};
  };

  // ---------- moverse por las tarjetas ----------
  P.cuenta = page => page.textContent('#cuenta');
  P.siguiente = async page => { await page.click('#sigue'); await page.waitForTimeout(750); };
  P.foto = async (page, nombre) => { if (P.SALIDA) await page.screenshot({path: path.join(P.SALIDA, nombre + '.png')}); };
  // Dónde está la pantalla: qué tarjeta, si quedó bien acomodada y cuánto se bajó dentro de ella.
  P.estado = page => page.evaluate(() => {
    const d = document.getElementById('deck');
    const i = Math.round(d.scrollLeft / d.clientWidth);
    const c = d.querySelectorAll('.card')[i];
    return {tarjeta: i + 1, desfase: Math.round(d.scrollLeft - i * d.clientWidth), bajado: Math.round(c.scrollTop), alto: c.clientHeight, largo: c.scrollHeight};
  });
  P.irA = async (page, n) => {   // n desde 1; salta sin animación
    await page.evaluate(i => { const d = document.getElementById('deck'); d.scrollTo({left: i * d.clientWidth, behavior: 'auto'}); }, n - 1);
    await page.waitForTimeout(300);
  };
  P.alFondoDe = async (page, n) => {
    await page.evaluate(i => { const c = document.querySelectorAll('#deck .card')[i]; c.scrollTo({top: c.scrollHeight, behavior: 'auto'}); }, n - 1);
    await page.waitForTimeout(300);
  };
  P.arribaDe = async (page, n) => {
    await page.evaluate(i => { document.querySelectorAll('#deck .card')[i].scrollTo({top: 0, behavior: 'auto'}); }, n - 1);
    await page.waitForTimeout(200);
  };
  P.elegir = async (page, picks, trozo) => {
    const btn = page.locator('#' + picks + ' .opt', {hasText: trozo});
    P.ok(await btn.count() === 1, 'hay una opción con «' + trozo + '»', await btn.count());
    await btn.click();
  };
  // Arrastre con el dedo, como en el teléfono (dx < 0: el dedo va a la izquierda y se pasa a la siguiente).
  P.dedo = async (cdp, dx, dy, pasos) => {
    const x0 = 180 - dx / 2, y0 = 330 - dy / 2;
    pasos = pasos || 8;
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: x0, y: y0}]});
    for (let k = 1; k <= pasos; k++) {
      await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: x0 + dx * k / pasos, y: y0 + dy * k / pasos}]});
      await new Promise(r => setTimeout(r, 16));
    }
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  };
  // Que ninguna tarjeta se salga de lado.
  P.desbordes = page => page.evaluate(() => Array.from(document.querySelectorAll('#deck .card')).map((c, i) => {
    const r = c.getBoundingClientRect();
    const fuera = [];
    c.querySelectorAll('*').forEach(el => {
      if (el.closest('.rings')) return;
      const b = el.getBoundingClientRect();
      if (b.width && (b.right > r.right + 0.5 || b.left < r.left - 0.5)) fuera.push(el.tagName + '.' + (el.className.baseVal !== undefined ? el.className.baseVal : el.className));
    });
    return {i: i + 1, ancho: c.scrollWidth - c.clientWidth, fuera: fuera.slice(0, 4)};
  }).filter(m => m.fuera.length || m.ancho > 0));

  P.iniciar = async () => {
    await new Promise(r => srv.listen(0, '127.0.0.1', r));
    P.SITIO = 'http://127.0.0.1:' + srv.address().port;
    P.URL_LECCION = P.SITIO + '/lecciones/' + clave + '/';
    const chrome = fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined;
    P.browser = await chromium.launch({executablePath: chrome, args: ['--no-sandbox']});
    return P.browser;
  };
  P.terminar = async () => {
    await P.browser.close();
    srv.close();
    P.ok(P.errores.length === 0, 'sin errores de la página', P.errores);
    console.log(P.fallas ? `\n${P.fallas} comprobaciones fallaron.` : '\nTodo bien.');
    process.exit(P.fallas ? 1 : 0);
  };
  return P;
}

module.exports = {prueba, SB, PRIMERO, CIRCULO, FRASE, MODULO, TALLER};

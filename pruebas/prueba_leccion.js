// Pruebas de la lección en tarjetas «Círculo de influencia» (public/lecciones/circulo-de-influencia/) en un celular:
// Chromium real, el sitio servido desde public/ y Supabase simulado. Recorre la lección como una asesora (pasar de lado,
// la lista de 10, la estrella, las respuestas, las prácticas, el reto, la ayuda memoria) y su conexión con la
// plataforma: con la sesión de /asesores/ la marca vista y completada, muestra el video que la oficina sube a la
// lección y la flecha vuelve a Entrenamientos.
// Correr: node pruebas/prueba_leccion.js [carpeta_capturas]   (necesita playwright; si está global:
//         NODE_PATH=$(npm root -g) node pruebas/prueba_leccion.js)
const {chromium} = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');

const RAIZ = path.join(__dirname, '..', 'public');
const SALIDA = process.argv[2] || null;
if (SALIDA) fs.mkdirSync(SALIDA, {recursive: true});
const SB = 'https://kiexpdaaoegbtesqmaff.supabase.co';
const LECCION = '1073598c-ba3f-4ced-a397-8a99ee4e4680';
const N = 18;

let fallas = 0;
function ok(c, t, extra) {
  console.log((c ? '✔ ' : '✗ ') + t + (!c && extra !== undefined ? ' -> ' + JSON.stringify(extra) : ''));
  if (!c) fallas++;
}

// ---------- el sitio, servido desde public/ ----------
const TIPOS = {'.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.js': 'text/javascript'};
const srv = http.createServer((req, res) => {
  let ruta = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  if (ruta.endsWith('/')) ruta += 'index.html';
  const f = path.join(RAIZ, ruta);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('no existe'); return; }
  res.writeHead(200, {'content-type': TIPOS[path.extname(f)] || 'application/octet-stream'});
  fs.createReadStream(f).pipe(res);
});
let SITIO = '';
let URL_LECCION = '';

// ---------- Supabase simulado y Entrenamientos de mentira ----------
// ESC: lo que responde la base en cada caso. recursos: los materiales de la lección; completada: la plataforma ya la tiene
// completada; falla: ent_datos se cae.
let ESC = {};
let llamadas = [];
const PLATAFORMA_FALSA = '<!DOCTYPE html><meta charset="utf-8"><title>Entrenamientos</title><p id="app">Entrenamientos</p>'
  + '<a id="ir" href="/lecciones/circulo-de-influencia/">Empezar la lección</a>';
async function manejar(route, request) {
  const u = request.url();
  const json = (st, d) => route.fulfill({status: st, contentType: 'application/json', body: JSON.stringify(d)});
  if (u.startsWith(SB + '/rest/v1/rpc/')) {
    const fn = u.split('/rpc/')[1].split('?')[0];
    const b = JSON.parse(request.postData() || '{}');
    llamadas.push({fn, b});
    if (!['tok-ase', 'tok-adm'].includes(b.p_token)) return json(400, {message: 'Sesion invalida'});
    if (fn === 'ent_progreso_marcar') {
      if (b.p_token === 'tok-adm') return json(200, {ok: true, progreso: null});
      return json(200, {ok: true, progreso: ESC.completada || b.p_estado === 'completado' ? 'completado' : 'visto'});
    }
    if (fn === 'ent_datos') {
      if (ESC.falla) return json(500, {message: 'se cayó algo'});
      return json(200, {rol: b.p_token === 'tok-adm' ? 'admin' : 'asesor', archivos_base: SB + '/storage/v1/object/public/entrenamientos/',
        modulos: [{id: 'm2', titulo: 'Consigue citas', lecciones: [
          {id: 'otra', titulo: 'El módulo', recursos: [{id: 'x1', tipo: 'video', ruta: 'otra/video.mp4', activo: true}]},
          {id: LECCION, titulo: 'Círculo de influencia', recursos: ESC.recursos || []}]}]});
    }
    return json(404, {message: 'sin simular: ' + fn});
  }
  if (u.startsWith(SB + '/storage/')) return route.fulfill({status: 404, body: ''});
  if (u.startsWith(SITIO + '/asesores/')) return route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: PLATAFORMA_FALSA});
  if (u.startsWith(SITIO + '/')) return route.continue();
  return route.abort();
}
const rpcs = fn => llamadas.filter(c => c.fn === fn);

const errores = [];
async function abrir(browser, opciones, {sesion = null, esc = {}, url} = {}) {
  ESC = esc;
  llamadas = [];
  const ctx = await browser.newContext(Object.assign({locale: 'es-PE'}, opciones));
  if (sesion) await ctx.addInitScript(k => { try { localStorage.setItem(k[0], JSON.stringify(k[1])); } catch (e) {} },
    sesion === 'oficina' ? ['rw_ent_admin', 'tok-adm'] : ['rw_asesor_token', 'tok-ase']);
  await ctx.route('**/*', manejar);
  const page = await ctx.newPage();
  page.on('pageerror', e => errores.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text())) errores.push('console: ' + m.text()); });
  await page.goto(url || URL_LECCION, {waitUntil: 'domcontentloaded'});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return {ctx, page};
}
const cuenta = page => page.textContent('#cuenta');
async function siguiente(page) { await page.click('#sigue'); await page.waitForTimeout(750); }
async function foto(page, nombre) { if (SALIDA) await page.screenshot({path: path.join(SALIDA, nombre + '.png')}); }
// Dónde está la pantalla: qué tarjeta, si quedó bien acomodada y cuánto se bajó dentro de ella.
const estado = page => page.evaluate(() => {
  const d = document.getElementById('deck');
  const i = Math.round(d.scrollLeft / d.clientWidth);
  const c = d.querySelectorAll('.card')[i];
  return {tarjeta: i + 1, desfase: Math.round(d.scrollLeft - i * d.clientWidth), bajado: Math.round(c.scrollTop), alto: c.clientHeight, largo: c.scrollHeight};
});
async function irA(page, n) {   // n desde 1; salta sin animación
  await page.evaluate(i => { const d = document.getElementById('deck'); d.scrollTo({left: i * d.clientWidth, behavior: 'auto'}); }, n - 1);
  await page.waitForTimeout(300);
}
async function alFondoDe(page, n) {
  await page.evaluate(i => { const c = document.querySelectorAll('#deck .card')[i]; c.scrollTo({top: c.scrollHeight, behavior: 'auto'}); }, n - 1);
  await page.waitForTimeout(300);
}
async function arribaDe(page, n) {
  await page.evaluate(i => { document.querySelectorAll('#deck .card')[i].scrollTo({top: 0, behavior: 'auto'}); }, n - 1);
  await page.waitForTimeout(200);
}
async function elegir(page, picks, trozo) {
  const btn = page.locator('#' + picks + ' .opt', {hasText: trozo});
  ok(await btn.count() === 1, 'hay una opción con «' + trozo + '»', await btn.count());
  await btn.click();
}
// Arrastre con el dedo, como en el teléfono (dx < 0: el dedo va a la izquierda y se pasa a la siguiente).
async function dedo(cdp, dx, dy, pasos) {
  const x0 = 180 - dx / 2, y0 = 330 - dy / 2;
  pasos = pasos || 8;
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: x0, y: y0}]});
  for (let k = 1; k <= pasos; k++) {
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: x0 + dx * k / pasos, y: y0 + dy * k / pasos}]});
    await new Promise(r => setTimeout(r, 16));
  }
  await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
}

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  SITIO = 'http://127.0.0.1:' + srv.address().port;
  URL_LECCION = SITIO + '/lecciones/circulo-de-influencia/';
  const chrome = fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined;
  const browser = await chromium.launch({executablePath: chrome, args: ['--no-sandbox']});
  const celular = {viewport: {width: 360, height: 640}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light'};
  let ctx, page, e;

  /* ---------- Sin sesión, en un celular chico (360 x 640): la lección entera ---------- */
  ({ctx, page} = await abrir(browser, celular));
  const cdp = await ctx.newCDPSession(page);
  ok(await page.evaluate(() => document.fonts.check('800 20px Montserrat') && document.fonts.check('400 18px "Source Sans 3"')), 'las letras de la lección cargan desde el propio sitio');
  ok(await cuenta(page) === 'Tarjeta 1 de ' + N, 'empieza en la tarjeta 1 de ' + N, await cuenta(page));
  ok(await page.locator('.card').count() === N && (await page.textContent('#n-tarjetas')) === String(N), 'son ' + N + ' tarjetas y la portada lo dice');
  ok(await page.isHidden('#atras') && (await page.textContent('#sigue')) === 'Empezar', 'en la portada no hay «Atrás» y el botón dice «Empezar»');
  ok((await page.textContent('#deck')).includes('Pasa con el dedo o toca «Empezar».'), 'la portada dice que se pasa con el dedo o con el botón');
  ok(llamadas.length === 0, 'sin sesión no le habla a la plataforma', llamadas);
  ok(await page.getAttribute('.salir', 'href') === '/asesores/#entrenamientos&leccion=' + LECCION && await page.getAttribute('.salir', 'aria-label') === 'Volver a Entrenamientos',
    'la flecha de arriba lleva a esta lección en Entrenamientos');
  await foto(page, 'a01-portada');

  /* De lado se pasa; bajando, no */
  await dedo(cdp, -200, 6, 8); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(await cuenta(page) === 'Tarjeta 2 de ' + N && e.tarjeta === 2 && e.desfase === 0, 'deslizando el dedo hacia la izquierda se pasa a la tarjeta 2, bien acomodada', e);
  await dedo(cdp, 200, -4, 8); await page.waitForTimeout(1200);
  ok(await cuenta(page) === 'Tarjeta 1 de ' + N, 'deslizando hacia la derecha se vuelve a la 1', await cuenta(page));
  await irA(page, 5);
  await dedo(cdp, 0, -300, 10); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === 5 && e.desfase === 0 && e.bajado === 0, 'bajar con el dedo en una tarjeta corta no mueve nada ni cambia de tarjeta', e);
  await irA(page, 13);
  await dedo(cdp, 0, -260, 12); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === 13 && e.desfase === 0 && e.bajado > 150, 'en una tarjeta larga, bajar con el dedo baja dentro de ella', e);
  await dedo(cdp, -300, 0, 3); await page.waitForTimeout(1500);
  e = await estado(page);
  ok(e.tarjeta === 14 && e.desfase === 0, 'un latigazo de lado pasa solo a la siguiente (de la 13 a la 14)', e);
  await arribaDe(page, 13);
  await irA(page, 1);

  /* Los botones */
  for (let n = 2; n <= N; n++) {
    await siguiente(page);
    if (await cuenta(page) !== 'Tarjeta ' + n + ' de ' + N) { ok(false, '«Siguiente» lleva a la tarjeta ' + n, await cuenta(page)); break; }
  }
  ok(await cuenta(page) === 'Tarjeta ' + N + ' de ' + N, '«Siguiente» pasa una por una hasta la última', await cuenta(page));
  await page.click('#atras'); await page.waitForTimeout(750);
  ok(await cuenta(page) === 'Tarjeta ' + (N - 1) + ' de ' + N, '«Atrás» vuelve a la anterior', await cuenta(page));

  /* Las que deben caber en una sola pantalla */
  for (const n of [1, 2, 4, 5, 6, 7, 8, 9, 11, 12, 16]) {
    await irA(page, n);
    e = await estado(page);
    ok(e.largo <= e.alto, 'la tarjeta ' + n + ' cabe en una pantalla', e);
  }

  /* Lista de 10 */
  await irA(page, 3);
  await page.waitForTimeout(3600);
  const lluvia = await page.evaluate(() => Array.from(document.querySelectorAll('#lluvia li')).map(li => ({t: li.textContent, o: getComputedStyle(li).opacity})));
  ok(lluvia.length === 9 && lluvia.every(x => x.o === '1'), 'las 9 ideas terminan todas a la vista', lluvia.filter(x => x.o !== '1'));
  ok(lluvia.map(x => x.t).join('|') === 'Amistades|Colegas|Primos|Tíos|Familiares|Clientes|Vecinos|Iglesia|Padres del colegio de tus hijos', 'son las ideas de Nelson, en su orden');
  await foto(page, 'b02-lista');
  await page.fill('#nombre-1', 'Rosa');
  await page.press('#nombre-1', 'Enter');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.id) === 'nombre-2', 'Enter pasa al siguiente nombre');
  await page.fill('#nombre-2', 'Mi comadre Julia');
  await page.fill('#nombre-10', 'Tía Elena');
  ok((await page.textContent('#nombres-estado')) === 'Llevas 3 de 10.', 'cuenta los nombres escritos', await page.textContent('#nombres-estado'));
  e = await estado(page);
  ok(e.tarjeta === 3 && e.desfase === 0, 'escribir los nombres no mueve la tarjeta de lado', e);
  await page.evaluate(() => document.activeElement && document.activeElement.blur());

  /* La estrella y sus cinco puntas */
  await irA(page, 4); await foto(page, 'c01-estrella');
  const est = await page.evaluate(() => Array.from(document.querySelectorAll('.est')).map(c => ({
    on: c.querySelectorAll('.e-punta.on').length, ya: c.querySelectorAll('.e-punta.ya').length,
    nOn: Array.from(c.querySelectorAll('.e-n.on text')).map(t => t.textContent).join(''),
  })));
  ok(est.length === 6 && est[0].on === 5, 'la estrella completa enciende sus 5 puntas', est[0]);
  ok(est.slice(1).every((x, k) => x.on === 1 && x.ya === k && x.nOn === String(k + 1)), 'cada tarjeta enciende su punta, con su número, y deja marcadas las anteriores', est.slice(1));
  const frases = await page.evaluate(() => Array.from(document.querySelectorAll('.card .say.grande')).map(p => p.textContent));
  ok(frases.join('|') === [
    'Estoy trabajando en Rena Ware.',
    'Como soy nueva, me han dado regalos para entregar a mis conocidos y me gustaría darte uno a ti.',
    'Mi trabajo es dar a conocer nuestro sistema de cocina saludable.',
    'Solo por escuchar la presentación te entrego el regalo. Será rápido y es sin ningún compromiso. Además, participarás de un sorteo gratis.',
    'Dime, ¿te parece si te visito hoy mismo o mañana?'].join('|'), 'las 5 puntas dicen lo que dictó Nelson', frases);
  await irA(page, 8); await foto(page, 'c05-punta-4');
  await irA(page, 10);
  const corrido = await page.locator('.corrido li').allTextContents();
  ok(corrido[1].includes('para entregar a mis conocidos y me gustaría darte uno a ti') && corrido[3].includes('Será rápido y es sin ningún compromiso. Además, participarás de un sorteo gratis.'),
    'la estrella de corrido lleva las mismas frases', corrido);
  await alFondoDe(page, 10);
  for (let i = 0; i < 3; i++) await page.click('#voz-btn');
  ok((await page.textContent('#voz-estado')).startsWith('Listo: 3 de 3'), 'decirla en voz alta llega a 3 de 3', await page.textContent('#voz-estado'));

  /* Las respuestas: llegan cerradas y cada una se abre al tocarla */
  await irA(page, 13);
  ok(await page.locator('.obj').count() === 5 && await page.locator('.obj[open]').count() === 0, 'las 5 respuestas llegan cerradas', await page.locator('.obj[open]').count());
  ok(await page.isHidden('.obj:nth-of-type(1) .say'), 'la de «Estoy muy ocupada» no se ve hasta que la persona la abre');
  await page.click('.obj:nth-of-type(1) summary');
  ok(await page.isVisible('.obj:nth-of-type(1) .say') && (await page.textContent('.obj:nth-of-type(1) .say')).includes('antes de trabajar'), 'al tocarla, se abre con su respuesta');
  for (let k = 2; k <= 5; k++) await page.click('.obj:nth-of-type(' + k + ') summary');
  ok((await page.textContent('.obj:nth-of-type(3) .say')) === 'No te preocupes, el objetivo no es que compres. Mi trabajo es dar a conocer: con solo escuchar la presentación participarás en un sorteo, y te llevo tu regalo, sin compromiso.',
    '«Es caro» lleva la respuesta de Nelson', await page.textContent('.obj:nth-of-type(3) .say'));
  ok((await page.textContent('.obj:nth-of-type(4) .say')) === '¡Qué bueno que ya seas cliente nuestro! Como cliente, tu opinión vale el doble, así que te llevaré dos regalos y, de paso, te muestro las novedades, sin compromiso.',
    '«Ya tengo» lleva la respuesta de Nelson', await page.textContent('.obj:nth-of-type(4) .say'));
  const todo = await page.textContent('body');
  for (const viejo of ['regalo de aniversario', 'Tranquila, no es para comprar', 'te entrego un regalo', 'participas de un sorteo', 'ompadre', 'Si no se concreta', 'Aquí va el video'])
    ok(!todo.includes(viejo), 'no aparece «' + viejo + '»');

  /* Práctica 1: una punta por momento */
  await irA(page, 14);
  ok(await page.locator('#picks-1 .opt').count() === 3 && (await page.locator('#picks-1 .opt .letra').allTextContents()).join('') === 'ABC', 'la práctica abre con 3 opciones, cada una con su letra');
  await elegir(page, 'picks-1', 'comprarme un juego');
  ok(await page.locator('#picks-1 .opt.is-mal').count() === 1 && (await page.textContent('#picks-1 .opt.is-mal .fb')).includes('No es por ahí'), 'la opción equivocada queda marcada y dice por qué');
  await elegir(page, 'picks-1', 'Te cuento que estoy trabajando en Rena Ware.'); await page.waitForTimeout(1500);
  ok(await page.locator('#chat-1 .msg.yo').count() === 1 && await page.locator('#picks-1 .opt').count() === 3, 'la frase elegida entra a la conversación y llegan las 3 siguientes');
  e = await estado(page);
  ok(e.tarjeta === 14 && e.desfase === 0, 'la práctica no mueve la tarjeta de lado', e);
  await elegir(page, 'picks-1', 'me gustaría darte uno a ti'); await page.waitForTimeout(1500);
  await elegir(page, 'picks-1', 'Mi trabajo es dar a conocer'); await page.waitForTimeout(1500);
  await elegir(page, 'picks-1', 'Será rápido y es sin ningún compromiso'); await page.waitForTimeout(1500);
  await elegir(page, 'picks-1', 'hoy mismo o mañana'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-1 .msg.ella').last().textContent()).includes('estoy muy ocupada'), 'Rosa pone el pero de «estoy muy ocupada»');
  await elegir(page, 'picks-1', 'antes de que vayas a trabajar'); await page.waitForTimeout(1500);
  await elegir(page, 'picks-1', '¿A las 4 o a las 5?'); await page.waitForTimeout(1500);
  await elegir(page, 'picks-1', '¿estará tu esposo en casa, para que vea'); await page.waitForTimeout(1500);
  ok((await page.textContent('#picks-1 .fin h3')) === 'Cita cerrada' && (await page.textContent('#picks-1 .fin')).includes('Tuviste 1 tropiezo.'), 'termina en «Cita cerrada» y cuenta 1 tropiezo', await page.textContent('#picks-1 .fin'));
  ok(await page.locator('#chat-1 .msg.yo').count() === 8, 'la llamada tiene 8 momentos: las 5 puntas, el pero, la hora y la pregunta final', await page.locator('#chat-1 .msg.yo').count());
  await page.click('#picks-1 .fin button'); await page.waitForTimeout(900);
  ok(await page.locator('#chat-1 .msg').count() === 1 && await page.locator('#picks-1 .opt').count() === 3, '«Practicar otra vez» la reinicia');

  /* Práctica 2: tres casos, y otros tres al repetir */
  await irA(page, 15);
  ok((await page.textContent('#chat-2 .msg.ella')).includes('Patricia'), 'la ronda empieza con «Mándame por WhatsApp»');
  await elegir(page, 'picks-2', 'lo veas en vivo'); await page.waitForTimeout(1500);
  await elegir(page, 'picks-2', 'tu opinión vale el doble, así que te llevaré dos regalos'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-2 .msg.ella .who').last().textContent()) === 'Tu comadre Julia', 'el tercer caso es la comadre', await page.locator('#chat-2 .msg.ella .who').allTextContents());
  await elegir(page, 'picks-2', 'Para eso estamos los asesores'); await page.waitForTimeout(1500);
  ok((await page.textContent('#picks-2 .fin h3')) === 'Tres de tres' && (await page.textContent('#picks-2 .fin')).includes('Te salió a la primera.'), 'la ronda termina en «Tres de tres», sin tropiezos');
  await page.click('#picks-2 .fin button'); await page.waitForTimeout(900);
  ok((await page.textContent('#chat-2 .msg.ella .who')) === 'Tu tía Elena', 'la segunda vuelta trae otro caso', await page.textContent('#chat-2 .msg.ella .who'));
  await elegir(page, 'picks-2', 'el objetivo no es que compres'); await page.waitForTimeout(1500);
  ok(await page.locator('#chat-2 .msg.yo').count() === 1, 'y la respuesta de Nelson a «no tengo plata» es la correcta');

  /* Mantén el contacto y el reto: sin video subido, el reto no lo menciona */
  await irA(page, 16);
  ok((await page.textContent('#h-contacto')) === 'Mantén el contacto', 'la tarjeta se llama «Mantén el contacto»');
  await irA(page, 17); await foto(page, 'g02-reto-sin-video');
  ok(await page.isHidden('#video-paso') && (await page.textContent('#reto-pide')) === 'Marca cada llamada que hagas.', 'sin video en la lección, el reto no pide verlo');
  const rotulos = await page.locator('#reto label span').allTextContents();
  ok(rotulos.length === 10 && rotulos[0] === 'Rosa' && rotulos[1] === 'Mi comadre Julia' && rotulos[2] === 'Llamada 3' && rotulos[9] === 'Tía Elena', 'las 10 llamadas llevan los nombres escritos', rotulos);
  await page.check('#llamada-1'); await page.check('#llamada-2');
  ok((await page.textContent('#reto-estado')) === 'Llevas 2 de 10 llamadas.', 'cuenta las llamadas marcadas', await page.textContent('#reto-estado'));
  for (let k = 3; k <= 10; k++) await page.check('#llamada-' + k);
  ok((await page.textContent('#reto-estado')) === 'Reto cumplido: 10 de 10 llamadas.', 'con las 10 dice reto cumplido', await page.textContent('#reto-estado'));
  await page.uncheck('#llamada-10');

  /* Ayuda memoria y fin */
  await irA(page, 18);
  ok((await page.textContent('#sigue')) === 'Terminé la lección', 'en la última el botón dice «Terminé la lección»');
  const hoja = await page.textContent('.hoja');
  ok(hoja.includes('para entregar a mis conocidos y me gustaría darte uno a ti') && hoja.includes('Será rápido y es sin ningún compromiso. Además, participarás de un sorteo gratis.')
    && hoja.includes('El objetivo no es que compres') && hoja.includes('tu opinión vale el doble'), 'la ayuda memoria lleva las frases de Nelson');
  await page.click('#sigue'); await page.waitForTimeout(900);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await page.textContent('#sigue')) === 'Lección completada', 'al terminar aparece «Lección completada» y el botón queda así');
  ok(await page.getAttribute('#listo a[data-volver]', 'href') === '/asesores/#entrenamientos&leccion=' + LECCION && (await page.textContent('#listo a[data-volver]')) === 'Volver a Entrenamientos',
    'y ofrece «Volver a Entrenamientos»');
  ok(llamadas.length === 0, 'sin sesión, terminar no le habla a la plataforma', llamadas);
  await foto(page, 'h03-terminada');

  /* Nada se sale de su tarjeta ni se corta de lado */
  const medidas = await page.evaluate(() => Array.from(document.querySelectorAll('#deck .card')).map((c, i) => {
    const r = c.getBoundingClientRect();
    const fuera = [];
    c.querySelectorAll('*').forEach(el => {
      if (el.closest('.rings')) return;
      const b = el.getBoundingClientRect();
      if (b.width && (b.right > r.right + 0.5 || b.left < r.left - 0.5)) fuera.push(el.tagName + '.' + (el.className.baseVal !== undefined ? el.className.baseVal : el.className));
    });
    return {i: i + 1, ancho: c.scrollWidth - c.clientWidth, fuera: fuera.slice(0, 4)};
  }));
  ok(medidas.every(m => m.fuera.length === 0 && m.ancho <= 0), 'ninguna tarjeta se sale de lado', medidas.filter(m => m.fuera.length || m.ancho > 0));

  /* Lo guardado vuelve al recargar */
  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  ok(await page.inputValue('#nombre-2') === 'Mi comadre Julia' && await page.isChecked('#llamada-2') && !(await page.isChecked('#llamada-10')), 'los nombres y las llamadas marcadas vuelven al recargar');
  await irA(page, 18);
  ok(await page.isDisabled('#sigue'), 'la lección sigue completada al recargar');

  /* Sin haber llegado de Entrenamientos, la flecha abre Entrenamientos en esta lección */
  await page.click('.salir'); await page.waitForTimeout(600);
  ok(page.url() === SITIO + '/asesores/#entrenamientos&leccion=' + LECCION, 'la flecha, sin haber llegado de Entrenamientos, la abre en esta lección', page.url());
  await ctx.close();

  /* ---------- Asesora con sesión: la marca vista al abrir y completada al terminar ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora'}));
  await page.waitForTimeout(400);
  ok(rpcs('ent_progreso_marcar').length === 1 && JSON.stringify(rpcs('ent_progreso_marcar')[0].b) === JSON.stringify({p_token: 'tok-ase', p_leccion: LECCION, p_estado: 'visto'}),
    'al abrirla, la marca vista en la plataforma', rpcs('ent_progreso_marcar'));
  ok(rpcs('ent_datos').length === 1 && rpcs('ent_datos')[0].b.p_token === 'tok-ase', 'y busca el video de la lección con su sesión');
  ok(await page.isHidden('#video-paso'), 'la lección sin video: el reto no lo pide (el video de otra lección no cuenta)');
  ok(await page.isHidden('#listo') && (await page.textContent('#sigue')) === 'Empezar', 'todavía no está completada');
  await irA(page, 18);
  await page.click('#sigue'); await page.waitForTimeout(800);
  const fin = rpcs('ent_progreso_marcar').map(c => c.b.p_estado);
  ok(fin.join(',') === 'visto,completado', '«Terminé la lección» la marca completada en la plataforma', fin);
  await ctx.close();

  /* La terminó antes (en este u otro teléfono): la plataforma lo dice y la lección lo muestra */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {completada: true}}));
  await irA(page, 18);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await page.textContent('#sigue')) === 'Lección completada', 'si la plataforma ya la tiene completada, la lección también');
  await ctx.close();

  /* ---------- El video que la oficina sube a la lección sale en el reto ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'e1', tipo: 'enlace', url: URL_LECCION, activo: true},
    {id: 'v0', tipo: 'video', ruta: 't9/oculto.mp4', activo: false},
    {id: 'v1', tipo: 'video', titulo: 'Así se llama', ruta: 't9/video-reto.mp4', archivo: 'video-reto.mp4', portada: 't9/portada.jpg', content_type: 'video/mp4', activo: true},
    {id: 'v2', tipo: 'video', url: 'https://youtu.be/aaaaaaaaaaa', activo: true}]}}));
  await irA(page, 17);
  ok(await page.isVisible('#video-paso') && (await page.textContent('#video-paso h3')) === 'Mira este video ahora', 'con un video en la lección, el reto dice «Mira este video ahora»');
  const vid = await page.evaluate(() => { const v = document.querySelector('#video video'); return v && {src: v.getAttribute('src'), poster: v.getAttribute('poster'), controls: v.controls, inline: v.hasAttribute('playsinline')}; });
  ok(vid && vid.src === SB + '/storage/v1/object/public/entrenamientos/t9/video-reto.mp4' && vid.poster === SB + '/storage/v1/object/public/entrenamientos/t9/portada.jpg' && vid.controls && vid.inline,
    'es el primer video visible, subido como archivo: se ve ahí mismo, con su portada', vid);
  ok((await page.textContent('#reto-pide')) === 'Después de ver el video, marca cada llamada que hagas.', 'y la indicación pasa a «Después de ver el video…»');
  ok(await page.evaluate(() => { const c = document.getElementById('c-reto'); return c.scrollWidth <= c.clientWidth; }), 'el video no saca nada de lado');
  await foto(page, 'g03-reto-con-video');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [{id: 'v2', tipo: 'video', titulo: 'Video del reto', url: 'https://www.youtube.com/watch?v=bbbbbbbbbbb', activo: true}]}}));
  await irA(page, 17);
  const ifr = await page.evaluate(() => { const f = document.querySelector('#video iframe'); return f && {src: f.getAttribute('src'), clase: f.parentNode.className, titulo: f.title}; });
  ok(ifr && ifr.src === 'https://www.youtube-nocookie.com/embed/bbbbbbbbbbb?rel=0&playsinline=1' && /\bancho\b/.test(ifr.clase) && ifr.titulo === 'Video del reto', 'un video de YouTube también se ve ahí mismo', ifr);
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [{id: 'v3', tipo: 'video', url: 'https://drive.google.com/file/d/abc/view', activo: true}]}}));
  await irA(page, 17);
  ok(await page.getAttribute('#video a', 'href') === 'https://drive.google.com/file/d/abc/view' && (await page.textContent('#video a')) === 'Ver el video' && await page.getAttribute('#video a', 'target') === '_blank',
    'cualquier otro enlace de video se abre aparte con «Ver el video»');
  await ctx.close();

  /* La oficina ve el video, pero no lleva avance */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina', esc: {recursos: [{id: 'v1', tipo: 'video', ruta: 't9/video-reto.mp4', activo: true}]}}));
  await irA(page, 18); await page.click('#sigue'); await page.waitForTimeout(600);
  ok(rpcs('ent_progreso_marcar').length === 0 && rpcs('ent_datos').length === 1 && rpcs('ent_datos')[0].b.p_token === 'tok-adm' && await page.locator('#video video').count() === 1,
    'con la sesión de oficina muestra el video y no marca avance', llamadas);
  await ctx.close();

  /* Si la plataforma no responde, la lección funciona igual */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {falla: true}}));
  await siguiente(page);
  await irA(page, 17);
  ok(await cuenta(page) === 'Tarjeta 17 de ' + N && await page.isHidden('#video-paso'), 'si la plataforma no responde, la lección sigue y el reto no pide el video');
  await ctx.close();

  /* ---------- Llegando desde Entrenamientos, la flecha y «Volver» regresan con «atrás» ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', url: SITIO + '/asesores/#entrenamientos&leccion=' + LECCION}));
  await page.click('#ir'); await page.waitForTimeout(800);
  ok(page.url() === URL_LECCION, 'desde Entrenamientos se abre la lección', page.url());
  const largo = await page.evaluate(() => history.length);
  await page.click('.salir'); await page.waitForTimeout(800);
  ok(page.url() === SITIO + '/asesores/#entrenamientos&leccion=' + LECCION && await page.evaluate(() => history.length) === largo,
    'la flecha regresa con «atrás», sin sumar otra página al historial', page.url());
  await page.click('#ir'); await page.waitForTimeout(800);
  await irA(page, 18); await page.click('#sigue'); await page.waitForTimeout(600);
  await page.click('#listo a[data-volver]'); await page.waitForTimeout(800);
  ok(page.url() === SITIO + '/asesores/#entrenamientos&leccion=' + LECCION, '«Volver a Entrenamientos» también regresa', page.url());
  await ctx.close();

  /* ---------- Otras pantallas: angosta, oscura y ancha ---------- */
  ({ctx, page} = await abrir(browser, {viewport: {width: 320, height: 568}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light'}));
  ok(await page.evaluate(() => Array.from(document.querySelectorAll('#deck .card')).every(c => c.scrollWidth <= c.clientWidth)), 'en un celular de 320 px nada se sale de lado');
  await irA(page, 8); await foto(page, 'z-320-punta-4');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 390, height: 800}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark'}));
  await foto(page, 'i01-oscuro-portada');
  await irA(page, 6); await foto(page, 'i02-oscuro-punta-2');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 1280, height: 720}, deviceScaleFactor: 1, colorScheme: 'light'}));
  for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(750); }
  ok(await cuenta(page) === 'Tarjeta 5 de ' + N, 'en pantalla ancha las flechas del teclado pasan las tarjetas', await cuenta(page));
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(750);
  await foto(page, 'j01-ancho-estrella');
  await page.setViewportSize({width: 900, height: 700}); await page.waitForTimeout(500);
  e = await estado(page);
  ok(e.tarjeta === 4 && e.desfase === 0, 'al cambiar el tamaño de la ventana sigue en su tarjeta', e);
  await ctx.close();

  await browser.close();
  srv.close();
  ok(errores.length === 0, 'sin errores de la página', errores);
  console.log(fallas ? `\n${fallas} comprobaciones fallaron.` : '\nTodo bien.');
  process.exit(fallas ? 1 : 0);
})().catch(err => { console.error('ERROR DE LA PRUEBA', err); process.exit(1); });

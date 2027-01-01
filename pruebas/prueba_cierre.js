// Pruebas del «Cierre del período» (public/cierre/) en un celular: Chromium real, el sitio servido desde public/ y
// Supabase simulado. Todas las personas y cifras de aquí son inventadas.
// Recorre el tablero como Nelson: dónde actuar, Empiece Ya, premios, ascensos y pedidos; cambia el estado de un pedido,
// arma un mensaje y lo anota como enviado, mira un período cerrado, y prueba sin sesión, sin permiso y sin internet.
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
const [YO, ROSA, ANA, LUZ, PEDRO, IRIS, BETO, NORMA1, NORMA2, NIDIA] = Array.from({length: 10}, (_, i) => id(i + 1));
const persona = (nombre, pat, mas) => Object.assign({nombre, pat, t: 0}, mas);
const vol = (ind, ppv, gpv, todo) => Object.assign({ind, ppv, gpv, tov: gpv}, todo ? {todo} : {});
const PERSONAS = {
  [YO]: {nombre: 'Empresa de Prueba', t: 5, yo: true},
  [ROSA]: persona('ROSA DE PRUEBA UNO', YO, {t: 1, cel: '900000001', llaman: 'Rosa', nombrar: 'Rosa', trato: 'tú', gen: 'f', saludo: 'Rosa, buenos días 🙌🏻', despedida: 'Me avisas cualquier cosa Rosa 🤝'}),
  [ANA]: persona('ANA DE PRUEBA DOS', YO, {cel: '900000002', llaman: 'Sra. Ana', nombrar: 'la Sra. Ana', trato: 'usted', gen: 'f', saludo: 'Estimada Sra. Ana, buenos días 🙌🏻', despedida: 'Quedo atento, cualquier duda estimada Sra. Ana 🙌🏻', vol: [vol(26, 0, 0, {ppv: 0, gpv: 1148, tov: 1148}), vol(25, 1100, 2480)]}),
  [LUZ]: persona('LUZ DE PRUEBA TRES', ANA, {cel: '900000003', llaman: 'Luz', nombrar: 'Luz', trato: 'tú', gen: 'f', saludo: 'Luz, buenos días 🙌🏻', despedida: 'Me avisas cualquier cosa Luz 🤝', vol: [vol(25, 698, 698)]}),
  [PEDRO]: persona('PEDRO DE PRUEBA CUATRO', ANA, {cel: '900000004', llaman: 'Sr. Pedro', nombrar: 'el Sr. Pedro', trato: 'usted', gen: 'm', saludo: 'Estimado Sr. Pedro, buenos días 🙌🏻', despedida: 'Quedo atento, estimado Sr. Pedro 🙌🏻', vol: [vol(26, 0, 0, {ppv: 1148, gpv: 1148, tov: 1148})]}),
  [IRIS]: persona('IRIS DE PRUEBA CINCO', ROSA, {cel: '900000005'}),
  [BETO]: persona('BETO DE PRUEBA SEIS', ROSA, {llaman: 'Beto', nombrar: 'Beto', trato: 'tú', gen: 'm', va_a: ROSA, vol: [vol(25, 993, 993)]}),
  [NORMA1]: persona('NORMA PRIMERA SALAS INVENTO', YO, {llaman: 'Norma', nombrar: 'Norma Salas', trato: 'tú', gen: 'f', cel: '900000006'}),
  [NORMA2]: persona('NORMA SEGUNDA VEGA INVENTO', YO, {llaman: 'Norma', nombrar: 'Norma Vega', trato: 'usted', gen: 'f', cel: '900000007'}),
  [NIDIA]: persona('NIDIA DE PRUEBA SIETE', ROSA, {cel: '900000008'})};
const NIVELES = [{n: 1, ppv: 750, afiliados: 2}, {n: 2, ppv: 1500, afiliados: 3}, {n: 3, ppv: 750, gpv: 3500, afiliados: 4, asciende: true}];
const REGLAS = {avisos: {gpv_para_ascenso: 1250}, grupos: {2: 1, 3: 2, 4: 3}, ventas: {chica: 516, gourmet: 1074, grande: 1150, mediana: 750, chicos: [{nombre: 'una botella filtrante', puntos: 80}]},
  cargo_de: {gpv: 2000, ppv: 50, gpv_gracia: 1000}, ascenso_de: {A: {gpv: 3500, ppv: 750}, B: {gpv: 4000, ppv: 100}}, desactivacion: {ppv: 250, periodos: 13}, puntos_extra: [],
  ediciones: {una: {nombre: 'Edición de prueba', niveles: NIVELES, premios: {1: 'ollita de 1.5 L y 24 bisturís', 2: 'ollita de 1.5 L y multicooker', 3: 'todo'}}}};
const f1 = [{n: 1, ppv: 52, af: 2}, {n: 2, ppv: 802, af: 3}];
const PEDIDO = e => ({k: 'O1', n: 1, p: PEDRO, ind: 26, io: 25, f: '2026-12-22', pts: 1148, e, c: {observado: 'pendiente', entregado: 'segura', rechazado: 'no'}[e], cli: 'Pedro de Prueba Cuatro', cre: true, pro: true, fu: 'oficial',
  sos: e === 'observado' ? [{t: 'ey', p: PEDRO, n: 1}, {t: 'ascenso', p: ANA}] : undefined, nota: {t: 'Falta la respuesta de Créditos.', en: '2026-12-30T22:00:00Z', id: 1, e}});
function tablero(ind, e){
  const abierto = ind === 26, pen = e === 'observado', ent = e === 'entregado';
  const concurso = (x, filas) => Object.assign({cat: 'Personal', desde: '2026-12-24', hasta: '2027-01-06', ini: 26, fin: 26, computo: 'por_periodo', orden: 1, regla: '', filas}, x);
  const fila = (p, hoy, todo) => Object.assign({p, ok: false, ok_todo: false, firme: false, hoy}, todo ? {todo} : {});
  const av = (ppv, af, f, det) => ({ppv, gpv: ppv, af, ey: 0, f, parte: .4, det: det || [{ind, ppv, gpv: ppv, af, ey: 0}]});
  const J = {ind, actual: 26, vivo: 26, hoy: '2026-12-31', generado: '2026-12-31T23:00:00Z', yo: YO,
    periodo: {ind, n: ind % 26 + 1, anio: 2026 + Math.floor(ind / 26), desde: abierto ? '2026-12-24' : '2026-12-10', hasta: abierto ? '2027-01-06' : '2026-12-23', abierto, dia: abierto ? 8 : null, quedan: abierto ? 6 : null, entrega: abierto ? '2027-01-13' : '2026-12-30', corte: abierto ? '2027-01-08T11:00' : '2026-12-25T11:00', extra: false},
    periodos: [{ind: 26, n: 1, desde: '2026-12-24', hasta: '2027-01-06'}, {ind: 25, n: 26, desde: '2026-12-10', hasta: '2026-12-23'}],
    lecturas: {pedidos: {en: '2026-12-27T02:00:00Z', ind: 25}}, oficial: abierto ? null : {ind: 25, tov: 8816}, oficial_antes: {ind: ind - 1, tov: 7340, pagado: 2},
    totales: {entregado: ent ? 1148 : abierto ? 0 : 8816, camino: abierto ? 669 : 0, pendiente: pen && abierto ? 1148 : 0, caido: e === 'rechazado' ? 1148 : 0, antes: abierto ? 8816 : 7340, antes_igual: 4344, nuevos: 2, sin_codigo: 1, vendieron: 2},
    ritmo: {hoy: [], todo: [], antes: []}, pedidos: abierto ? [PEDIDO(e), {k: 'R2', r: 'R2', p: YO, ind: 26, io: 26, f: '2026-12-26', pts: 669, est: true, e: 'despachado', c: 'camino', cli: 'cliente de prueba', cre: false}] : [],
    nuevos: abierto ? [{p: IRIS, pat: ROSA, f: '2026-12-28', ok: false}, {p: NIDIA, pat: ROSA, f: '2026-12-29', ok: false}] : [],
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
    grupos: [{p: YO, t: 5, a: null, pide: null, ok: 0, lineas: [{linea: ANA, ok: false, caminos: [{p: ANA, tipo: 'ascender', f: {ppv: 0, gpv: 1020}}]}, {linea: ROSA, ok: false, caminos: [{p: ROSA, tipo: 'calificar', f: {ppv: 50, gpv: 1600}}]}]}],
    viajes: [], desactivar: {total: 3, callar: 1, avisar: [{p: NORMA1, ultimo: 25, ppv: 0, falta: 250}, {p: NORMA2, ultimo: 24, ppv: 0, falta: 250}]}, reafiliar: [], subieron: abierto ? [] : [{p: ROSA, a: 1}], por_cargar: [], cobrar: [],
    avisos: {[LUZ]: {en: '2026-12-30T12:00:00Z', tema: 'Inicio del período', id: 1}}, reglas: REGLAS, personas: PERSONAS, actuar: []};
  if (abierto) J.actuar = [
    pen ? {t: 'pedido', p: PEDRO, g: 1, esf: 0, hasta: '2027-01-06', d: PEDIDO(e)} : null,
    {t: 'codigo', p: IRIS, g: 1, esf: .03, hasta: '2027-01-06', d: {pat: ROSA, desde: '2026-12-28'}}, {t: 'codigo', p: NIDIA, g: 1, esf: .03, hasta: '2027-01-06', d: {pat: ROSA, desde: '2026-12-29'}},
    {t: 'desactivar', p: NORMA1, g: 1, esf: .25, hasta: '2027-01-06', d: {f: {ppv: 250}, ultimo: 25}}, {t: 'desactivar', p: NORMA2, g: 1, esf: .25, hasta: '2027-01-06', d: {f: {ppv: 250}, ultimo: 24}},
    {t: 'cargo', p: ROSA, g: 1, esf: 1.6, hasta: '2027-01-06', d: {f: {ppv: 50, gpv: 1600}, t: 1, sin: 2, antes: {ppv: 0, gpv: 2400}, promedia: true}},
    {t: 'ey', p: BETO, g: 2, esf: 1, hasta: '2027-01-06', d: {n: 1, f: {af: 2}, af: 0, ppv: 993, ed: 'una', tiene: 0}},
    {t: 'ascenso', p: ANA, g: 2, esf: 1.02, hasta: '2027-01-06', d: {f: J.ascensos[0].hoy.f, ft: pen ? {ppv: 0, gpv: 0} : undefined, gpv: J.ascensos[0].hoy.gpv, ppv: 1100, antes: {ppv: 1100, gpv: 2480}, ped: ['O1']}},
    {t: 'premio', p: YO, g: 2, esf: 2.1, hasta: '2027-01-06', d: {c: 'uno', f: {ppv: 623, af: 3}, hoy: av(1377, 1, {ppv: 623, af: 3})}},
    {t: 'ey', p: LUZ, g: 3, esf: 1.05, hasta: '2027-01-20', d: {n: 1, f: {ppv: 52, af: 2}, af: 0, ppv: 698, ed: 'una', tiene: 0}},
    {t: 'ey', p: PEDRO, g: 3, esf: 1.7, hasta: '2027-01-20', d: {n: 1, f: {ppv: ent ? 0 : 750, af: 2}, ft: pen ? {af: 2} : undefined, af: 0, ppv: ent ? 1148 : 0, ed: 'una', tiene: 0}}].filter(Boolean);
  return JSON.parse(JSON.stringify(J));
}

/* ---------- el sitio y Supabase simulado ---------- */
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html'; const f = path.join(RAIZ, u);
  if (!f.startsWith(RAIZ) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
const PERMITIDAS = ['ci_tablero', 'ci_marcar_pedido', 'ci_avisar'];

(async () => {
  await new Promise(r => srv.listen(0, r));
  const SITIO = 'http://127.0.0.1:' + srv.address().port, browser = await chromium.launch();
  const S = {estado: 'observado', modo: 'bien', llamadas: []}, errores = [];
  async function abrir({sesion = true, ancho = 360, oscuro = false, hash = ''} = {}){
    const ctx = await browser.newContext({viewport: {width: ancho, height: 740}, isMobile: ancho < 600, hasTouch: true, deviceScaleFactor: 2, colorScheme: oscuro ? 'dark' : 'light', locale: 'es-PE', timezoneId: 'America/Lima'});
    await ctx.route('https://fonts.g**/**', r => r.abort());
    await ctx.route(SB + '/**', async rt => {
      const u = new URL(rt.request().url()), fn = u.pathname.split('/rpc/')[1], a = rt.request().postDataJSON() || {};
      S.llamadas.push({fn: fn || u.pathname, a, aut: rt.request().headers().authorization});
      if (S.modo === 'sin-red') return rt.abort();
      if (S.modo === 'sin-permiso') return rt.fulfill({status: 400, json: {message: 'Solo el administrador puede ver el cierre'}});
      if (S.modo === 'falla') return rt.fulfill({status: 500, json: {message: 'Algo falló en la base'}});
      if (fn === 'ci_tablero') return rt.fulfill({json: tablero(a.p_ind || 26, S.estado)});
      if (fn === 'ci_marcar_pedido') { S.estado = a.p_estado || 'observado'; return rt.fulfill({json: {ok: true, id: 9}}); }
      if (fn === 'ci_avisar') return rt.fulfill({json: {ok: true, id: 10, en: '2026-12-31T23:30:00Z'}});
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
  ok(t.includes('Entra a la plataforma para ver el cierre') && S.llamadas.length === 0, 'sin sesión pide entrar y no consulta nada', t);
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
  ok(/669\s*puntos ya cuentan/.test(t) && /Por confirmar\s*1,148/.test(t) && /Así iba el P26\s*4,344/.test(t), 'separa lo que ya cuenta de lo que está por confirmar y lo compara con el período pasado');
  ok(t.includes('todavía no se ha leído'), 'avisa que el back office de este período no se ha leído');
  const cuadros = await page.locator('.cuadro').allInnerTexts();
  ok(/^2\s*a un paso de su Empiece Ya\s*6 ene: Beto\. 20 ene: Luz/.test(cuadros[0]), 'el primer cuadro dice quién está por terminar su Empiece Ya y cuándo', cuadros[0]);
  ok(/^1\s*a una venta de ascender\s*Sra\. Ana/.test(cuadros[1]) && /^1\s*pedido por resolver\s*1,148 puntos: Sr\. Pedro/.test(cuadros[3]), 'los otros dicen quién asciende y qué pedido hay que resolver', cuadros);
  ok(cuadros[4].includes('0') && cuadros[4].includes('Sra. Ana, 1,020; Rosa, 1,600'), 'el ancho dice qué grupos tiene más cerca de calificar', cuadros[4]);
  ok(['Se puede perder', 'Se cierra el 6 de enero', 'Sigue abierto después'].every((x, i, xs) => t.includes(x) && (!i || t.indexOf(x) > t.indexOf(xs[i - 1]))), 'ordena en: se puede perder, se cierra y sigue abierto');
  ok(t.includes('Si sale: completa los puntos de su Empiece Ya (nivel I) y la Sra. Ana asciende a Desarrollador de Equipo.'), 'el pedido observado dice qué depende de él');
  ok(t.includes('Afiliados sin código') && t.includes('Iris Prueba') && t.includes('Por desactivarse') && t.includes('Norma Salas') && t.includes('Norma Vega'), 'junta en una tarjeta lo que se repite y distingue a dos personas con el mismo nombre', t.slice(900, 2200));
  ok(t.includes('Se le dice a Rosa'), 'dice con quién hablar cuando a esa persona no se le escribe');
  ok(t.includes('Asciende si se confirma el pedido del Sr. Pedro (1,148).'), 'a quien asciende con lo pendiente le dice con qué pedido');
  ok(t.includes('Conserva su cargo con 1,600 puntos de grupo (mínimo 50 suyos).') && t.includes('Le escribiste el 30 dic'), 'muestra el cargo en riesgo y el último mensaje');
  ok(!/undefined|NaN|null|\[object/.test(t), 'no se escapa ningún dato vacío', (t.match(/.{30}(undefined|NaN|null|\[object).{30}/) || [])[0]);
  ok(await sinDesborde(page), 'nada se sale de la pantalla en un celular de 360'); await foto(page, '01-actuar');

  /* ---------- las otras pestañas ---------- */
  for (const [v, dice] of [
    ['empiece', ['Cierra el 6 de enero', 'Cierra el 20 de enero', 'Faltan 52 puntos en ventas personales y 2 afiliados para el nivel I.', 'Si se confirma lo pendiente, le faltan 2 afiliados.', '1 persona en cero', 'de la Sra. Ana']],
    ['premios', ['Solo cuenta este período.', 'Suma 2 períodos:', 'Dura 3 períodos:', 'Te faltan 623 puntos en ventas personales y 3 afiliados.', 'P26: 600 · P1: 500', 'Ya cumplió en el P1. Le falta repetirlo en el P2.', '1 persona no participa', 'Ver quién está por ascender']],
    ['ascensos', ['Le faltan 1,020 puntos de grupo.', 'P26: 2,480 · P1: 0', 'Es su tercer período sin calificar', 'Tus grupos calificados', 'En el P26 te pagaron como Líder', 'Por desactivarse', 'Otras 1 no tienen']],
    ['pedidos', ['Por resolver · 1,148', 'En camino · 669', '669 *', 'Puntos estimados', 'Vendiste tú', 'Afiliados del período · 2', 'Falta su código: todavía no suma.']]]) {
    await page.click('.pestanas a[href="#' + v + '"]'); await page.waitForTimeout(80); t = await txt(page);
    const faltan = dice.filter(x => !t.includes(x));
    ok(!faltan.length && await page.locator('.pestanas a[aria-current]').innerText() !== 'Actuar', 'la pestaña «' + v + '» dice lo suyo', faltan);
    ok(!/undefined|NaN|null|\[object/.test(t) && await sinDesborde(page), '«' + v + '» sin datos vacíos ni desborde', (t.match(/.{30}(undefined|NaN|null|\[object).{30}/) || [])[0]);
    await foto(page, '02-' + v);
  }

  /* ---------- mensaje ---------- */
  await page.click('.pestanas a[href="#actuar"]');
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
  await page.click('#btn-buscar'); await page.fill('#hoja input', 'véga'); t = await txt(page, '#hoja .filas');
  ok(t.includes('Norma Segunda Vega Invento') && !t.includes('Salas'), 'busca sin importar tildes ni mayúsculas', t); await page.click('#hoja .cerrar');

  /* ---------- cambiar el estado de un pedido valida o quita los puntos ---------- */
  await page.click('text=Cambiar estado'); await page.waitForSelector('#hoja .opciones');
  ok(await page.locator('#hoja .opciones [aria-pressed=true]').innerText() === 'Observado', 'muestra en qué estado está'); await foto(page, '04-pedido');
  S.llamadas.length = 0; await page.fill('#hoja textarea', 'Lo confirmó Créditos'); await page.click('#hoja .opciones >> text=Entregado'); await page.waitForSelector('#hoja.oculto', {state: 'attached'}); await page.waitForTimeout(150);
  ok(S.llamadas[0].fn === 'ci_marcar_pedido' && S.llamadas[0].a.p_clave === 'O1' && S.llamadas[0].a.p_estado === 'entregado' && S.llamadas[0].a.p_nota === 'Lo confirmó Créditos' && S.llamadas[1].fn === 'ci_tablero', 'marca el pedido con su nota y vuelve a calcular', S.llamadas);
  t = await txt(page); ok(/Entregados\s*1,148/.test(t) && t.includes('✓ Asciende') && t.includes('Ya tiene el puntaje para Desarrollador de Equipo'), 'entregado: los puntos se validan y la Sra. Ana asciende');
  await page.click('.pestanas a[href="#pedidos"]'); await page.locator('#vista .quien', {hasText: 'Pedro'}).first().click(); await page.click('#hoja .opciones >> text=Rechazado'); await page.waitForSelector('#hoja.oculto', {state: 'attached'}); await page.waitForTimeout(150);
  t = await txt(page); ok(t.includes('Se cayeron · 1,148'), 'rechazado: los puntos se quitan y el pedido queda en «Se cayeron»', t.slice(0, 600));
  S.estado = 'observado';

  /* ---------- un período cerrado ---------- */
  S.llamadas.length = 0; await page.selectOption('.reloj select', '25'); await page.waitForSelector('text=Cerró el 23 de diciembre');
  ok(S.llamadas[0].a.p_ind === 25, 'pide el período elegido', S.llamadas[0]);
  await page.click('.pestanas a[href="#actuar"]'); await page.waitForSelector('text=Ganaron su Empiece Ya'); t = await txt(page);
  ok(t.includes('Resultado') && t.includes('✓ Igual que en el back office.') && t.includes('Ganaron su Empiece Ya') && /Rosa\s*Nivel I/.test(t) && /Ascendieron\s*Rosa\s*Desarrollador de Equipo/.test(t), 'un período cerrado muestra quién ganó, quién ascendió y que cuadra', t); await foto(page, '05-cerrado');
  ok(!/undefined|NaN|null|\[object/.test(t) && await sinDesborde(page), 'sin datos vacíos ni desborde');
  S.modo = 'falla'; await page.click('text=Actualizar'); await page.waitForSelector('[role=alert]:visible'); t = await txt(page);
  ok(t.includes('Algo falló en la base') && t.includes('Ganaron su Empiece Ya'), 'si falla al actualizar, lo dice y deja a la vista lo que ya estaba'); S.modo = 'bien'; await ctx.close();

  /* ---------- lo que falta cargar, oscuro y pantalla ancha ---------- */
  const normal = tablero; S.estado = 'observado';
  ({ctx, page} = await abrir({oscuro: true}));
  await page.waitForSelector('.pestanas');
  await page.evaluate(() => { D.por_cargar = [{t: 'cierre', ind: 25}, {t: 'concursos', ind: 26}, {t: 'ventas', hasta: '2027-01-06'}]; pintar(); });
  t = await txt(page); ok(t.includes('Falta cargar') && t.includes('El cierre del P26') && t.includes('Los concursos del P1.'), 'avisa qué falta cargar para el período nuevo'); await foto(page, '06-oscuro');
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
  t = await txt(page); ok(t.includes('✓ Igual que en el back office.') && t.includes('Back office, leído el 31 dic, 10:14 p. m.') && !t.includes('m..'), 'en el período abierto dice si cuadra con el back office y a qué hora se leyó', t.slice(0, 900));
  ok(t.includes('Créditos: faltan los ingresos.'), 'el pedido observado trae lo que pidió Créditos');
  await page.click('.pestanas a[href="#pedidos"]'); await page.waitForSelector('#vista >> text=Despachado, sin sumar'); t = await txt(page);
  ok(t.includes('Despachado, sin sumar') && t.includes('Salió el 30 de diciembre, pero el back office todavía no suma sus puntos.') && t.includes('Cuando sume: completa los puntos de su Empiece Ya (nivel I).') && t.indexOf('Despachado, sin sumar') < t.indexOf('En camino · 669'), 'lo despachado que el back office todavía no suma queda por confirmar y lo explica', t);
  ok(t.includes('El back office espera que se confirme el depósito.'), 'y dice cuando falta confirmar el depósito');
  await page.locator('#vista .quien', {hasText: 'Cliente'}).first().click(); await page.waitForSelector('#hoja .opciones'); t = await txt(page, '#hoja');
  ok(/Despachado\s*28 de diciembre/.test(t) && t.includes('«Despachadas», leído el 31 dic, 10:14 p. m.') && !/undefined|NaN|null/.test(t), 'la ficha del pedido trae sus fechas', t); await foto(page, '08-back-office'); ok(await sinDesborde(page), 'sin desborde'); await page.click('#hoja .cerrar');
  await page.evaluate(() => { D.lecturas.pedidos.tov = 500; pintar(); }); t = await txt(page); ok(t.includes('Cuando se leyó, el back office sumaba 500.') || !t.includes('✓ Igual'), 'si no cuadra, no dice que cuadra'); await ctx.close();
  ({ctx, page} = await abrir({ancho: 1100})); await page.waitForSelector('.pestanas'); ok(await sinDesborde(page), 'en la computadora tampoco se desborda'); await foto(page, '07-ancho'); await ctx.close();

  const raras = [...new Set(S.llamadas.map(x => x.fn))].filter(x => !PERMITIDAS.includes(x));
  ok(!raras.length, 'solo usa sus tres funciones, nunca las tablas', raras);
  ok(!errores.length, 'sin errores de JavaScript', errores);
  await browser.close(); srv.close();
  console.log('\n' + (fallas ? fallas + ' de ' + total + ' fallaron' : total + ' comprobaciones, todas bien'));
  process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

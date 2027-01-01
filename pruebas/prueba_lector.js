// Pruebas del lector del back office (public/cierre/lector.js) contra un back office de mentira: Chromium real, todo inventado.
// Comprueba que lee las listas, abre solo los pedidos que hacen falta, entiende el pedido aunque cambie de dibujo, recorre el volumen,
// que solo pide (GET), que deja las tablas como estaban y que no muestra datos de personas.
// Correr: NODE_PATH=$(npm root -g) node pruebas/prueba_lector.js [archivo_para_guardar_lo_leido]
const {chromium} = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const LECTOR = path.join(__dirname, '..', 'public', 'cierre', 'lector.js');
let fallas = 0, total = 0;
const ok = (c, t, extra) => { total++; console.log((c ? '✔ ' : '✗ ') + t + (!c && extra !== undefined ? ' -> ' + JSON.stringify(extra) : '')); if (!c) fallas++; };

const PEDIDOS = {
  9100001: {ord: '28/12/2026', est: 'Entregada 29/12/2026', ent: '29/12/2026', env: '29/12/2026', desp: '28/12/2026', gdr: '105-0000001', vend: 'ROSA DE PRUEBA UNO', idv: '1700001', cli: 'CLIENTE DE PRUEBA', pts: 669, tord: 'Customer Service', tot: '3,822.43', dep: '396.00', sal: '3,426.43', notas: ''},
  9100002: {ord: '30/12/2026', est: 'CC Pendiente', vend: 'ANA DE PRUEBA DOS', idv: '1700002', cli: 'ANA DE PRUEBA DOS', pts: 1148, tord: 'Finance Order', tot: '6,554.55', dep: '645.00', cuotas: ['6', '57.352', '985.00'], inter: '741.00', notas: 'C72: Ingresos no demostrados. Presentar boletas. - XPRUEBA(x.prueba@ejemplo.com) - 30/12/2026 21:39 p. m.'},
  9100003: {ord: '31/12/2026', est: 'Despachadas', desp: '31/12/2026', vend: 'LUZ DE PRUEBA TRES', idv: '1700003', cli: 'OTRO CLIENTE', pts: 516, tord: 'Customer Service', tot: '2,100.00', dep: '2,100.00', notas: '', otro: true},
  9100004: {rota: true}, 9100005: {ord: '12/12/2026', est: 'Entregada 15/12/2026', vend: 'LUZ DE PRUEBA TRES', idv: '1700003', cli: 'YA ESTABA', pts: 300, tord: 'Customer Service', tot: '900.00', dep: '900.00', notas: ''},
  9100006: {ord: '20/12/2026', est: 'Rechazada', vend: 'LUZ DE PRUEBA TRES', idv: '1700003', cli: 'CAMBIO DESPUES', pts: 400, tord: 'Customer Service', tot: '900.00', dep: '0.00', notas: ''}};
const LISTAS = {210: [9100001, 9100002, 9100003, 9100004], 209: [9100005, 9100006], 208: []};
const pagina = (n, p) => p.rota ? '<html><body><main><h1>Algo cambió</h1></main></body></html>' : `<html><head><title>x</title></head><body><nav>Inicio SALIR</nav><main><script>window.malo = 1</script>
<div class="row"><h3>Número de orden ${n}</h3></div>
<table><tbody><tr><td>Ordenado ${p.ord}</td></tr>
<tr><td>Fecha de la Comisión: 06/01/2027</td></tr>
<tr><td>Fecha aproximada de entrega: 05/01/2027</td></tr>
<tr><td>Fecha de Despacho: ${p.desp || ''}</td></tr>
<tr><td>Período de Bonificación: BP ${p.ord < '24' && /12\/2026/.test(p.ord) ? '23/12/2026' : '06/01/2027'}</td></tr>
<tr><td>Enviado: ${p.env || ''}</td></tr>
<tr><td>Delivery Date: ${p.ent || ''}</td></tr>
<tr><td>GDR # ${p.gdr || ''}</td></tr></tbody></table>
<div>
<p>Enviado a:</p>
<p>${p.cli}</p>
<p>CALLE INVENTADA 123</p>
<p>CAYMA, AREQUIPA, Arequipa, PE</p>
<p>900000001</p>
<p>nadie@ejemplo.com</p>
<p>De : Almacen Arequipa</p>
</div>
<div>
<p>Código de Oficina: WV08</p>
<p>Estatus: ${p.est}</p>
<p>Nombre del Vendedor: ${p.vend}</p>
<p>Vendedor Identificación: ${p.idv}</p>
<p>Tipo de Orden: ${p.tord} | Comisionable: Si | Document Type: Boleta | Commissionable Value: 2556.86 | Puntos: ${p.pts}</p>
</div>
${p.cuotas ? `<table><tbody><tr>
<th>Cuotas</th>
<th>Tasa</th>
<th>Cupón</th>
</tr><tr>
<td>${p.cuotas[0]}</td>
<td>${p.cuotas[1]}</td>
<td>${p.cuotas[2]}</td>
</tr></tbody></table>` : ''}
${p.otro ? '<div>' : '<table><thead><tr>'}
${['SKU', 'Producto', 'Cantidad', 'Precio', 'Total'].map(x => p.otro ? '<span>' + x + '</span>\n<br>' : '<th>' + x + '</th>').join('\n')}
${p.otro ? '' : '</tr></thead><tbody><tr>'}
${['ABC1', 'PRODUCTO DE PRUEBA', '1', 'S/ ' + p.tot, 'S/ ' + p.tot].map(x => p.otro ? '<span>' + x + '</span>\n<br>' : '<td>' + x + '</td>').join('\n')}
${p.otro ? '</div>' : '</tr></tbody></table>'}
<table><tbody>
<tr><td>Cantidad del depósito</td>
<td>S/ ${p.dep}</td></tr>
${p.sal ? '<tr><td>Saldo</td>\n<td>S/ ' + p.sal + '</td></tr>' : ''}
${p.inter ? '<tr><td>Interés</td>\n<td>S/ ' + p.inter + '</td></tr>' : ''}
<tr><td>Total</td>
<td>S/ ${p.tot}</td></tr>
</tbody></table>
<div>
<p>Notas:</p>
<p>${p.notas}</p>
<p>Rena Ware de Peru S.A. Av. de prueba 1</p>
</div></main></body></html>`;
const inicio = `<html><head><meta charset="utf-8"></head><body><main>
<div class="panel"><h4>Reclutas ingresados</h4><select id="PeriodSelector"><option value="210">Actual</option><option value="209">Previo</option></select>
  <div><table><thead><tr><th>Nombre</th><th>Fecha de Inscripción</th><th>Patrocinador</th><th>PatrocinadorID</th></tr></thead><tbody id="tr"></tbody></table></div></div>
<div class="panel"><h4>Órdenes de clientes</h4><select id="PeriodSelectorCustomer"><option value="210">Actual</option><option value="209">Previo</option><option value="208">2 Períodos atrás</option></select>
  <div><table><thead><tr><th>Orden</th><th>Vendedor</th><th>PV</th><th>Estatus</th></tr></thead><tbody id="to"></tbody></table></div></div></main>
<script>
  const P = ${JSON.stringify(Object.fromEntries(Object.entries(PEDIDOS).map(([n, p]) => [n, {v: p.vend || 'X DE PRUEBA', e: p.est || 'Aprobado', p: p.pts || 0}])))}, L = ${JSON.stringify(LISTAS)};
  const R = {210: [['IRIS DE PRUEBA CINCO', '12/28/2026', 'ROSA DE PRUEBA UNO', '999']], 209: []};
  window.jQuery = s => ({trigger: e => s.dispatchEvent(new Event(e))});
  const o = v => { to.innerHTML = (L[v] || []).map(n => '<tr><td><a href="/backoffice/invoice?token=t' + n + '">' + n + '</a></td><td>' + P[n].v + '</td><td>' + P[n].p + '</td><td>' + P[n].e + '</td></tr>').join('') || '<tr><td>No hay datos</td></tr>'; };
  const r = v => { tr.innerHTML = (R[v] || []).map(x => '<tr>' + x.map(y => '<td>' + y + '</td>').join('') + '</tr>').join(''); };
  const to = document.getElementById('to'), tr = document.getElementById('tr'); window.cambios = [];
  PeriodSelectorCustomer.onchange = ev => { cambios.push('o' + ev.target.value); to.innerHTML = '<tr><td>Cargando</td></tr>'; setTimeout(o, 700, ev.target.value); };
  PeriodSelector.onchange = ev => { cambios.push('r' + ev.target.value); tr.innerHTML = '<tr><td>Cargando</td></tr>'; setTimeout(r, 700, ev.target.value); };
  o(210); r(210);
</script></body></html>`;
const V = (id, nombre, nivel, v1, v6, v11, tipo = 3, nuevos = 0) => ({CustomerID: id, CustomerIDToken: 'k' + id, CustomerName: nombre, Level: nivel, CustomerTypeID: tipo, Volume1: v1, Volume6: v6, Volume11: v11, Volume24: v11, Volume30: nuevos});
const RAIZ = V(1, 'EMPRESA DE PRUEBA  S.A.C.', 0, 0, 1185, 1185, 3, 1), ROSA = V(2, 'ROSA DE PRUEBA UNO', 1, 669, 1185, 1185), LUZ = V(3, 'LUZ DE PRUEBA TRES', 2, 516.4, 516.4, 516.4);
const VOL = {'210': [RAIZ, ROSA, V(9, 'CLIENTE MINORISTA', 1, 50, 50, 50, 1), V(8, 'SIN NADA DE PRUEBA', 1, 0, 0, 0)], '210k2': [RAIZ, ROSA, LUZ]};

(async () => {
  const pedidas = [], fallo = {};
  const bo = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'); pedidas.push(q.method + ' ' + u.pathname + u.search);
    const html = (t, s = 200) => { r.writeHead(s, {'content-type': 'text/html; charset=utf-8'}); r.end(t); };
    if (u.pathname === '/backoffice/') return html(inicio);
    if (u.pathname === '/backoffice/login') return html('<html><body><form><input type="password"></form></body></html>');
    if (u.pathname === '/backoffice/invoice') { const n = u.searchParams.get('token').slice(1); if (n === '9100001' && !fallo[n]) { fallo[n] = 1; return html('', 500); } return html(pagina(n, PEDIDOS[n])); }
    if (u.pathname === '/backoffice/commissions/getdownlinevolumes') { r.writeHead(200, {'content-type': 'application/json'}); return r.end(JSON.stringify({data: VOL[u.searchParams.get('periodID') + (u.searchParams.get('token') || '')] || [RAIZ]})); }
    html('', 404);
  });
  const plataforma = http.createServer((q, r) => { r.writeHead(200, {'content-type': 'text/javascript', 'access-control-allow-origin': '*'}); r.end(fs.readFileSync(LECTOR)); });
  await new Promise(r => bo.listen(0, r)); await new Promise(r => plataforma.listen(0, r));
  const B = 'http://127.0.0.1:' + bo.address().port, L = 'http://127.0.0.1:' + plataforma.address().port + '/cierre/lector.js';
  const nav = await chromium.launch(), ctx = await nav.newContext({timezoneId: 'America/Lima'}), subido = [];
  await ctx.route('https://kiexpdaaoegbtesqmaff.supabase.co/**', async rt => { const a = rt.request().postDataJSON(); subido.push(a); await rt.fulfill({json: {filas: a.p_filas.length}, headers: {'access-control-allow-origin': '*'}}); });
  const page = await ctx.newPage(), errores = []; page.on('pageerror', e => errores.push(e.message));
  const CFG = {token: 'llave-de-prueba', lote: 'bo-prueba', listas: [210, 209, 208], periodos: [{id: 210, ind: 26, desde: '2026-12-24', hasta: '2027-01-06'}], listos: [9100005, 9100006]};
  const correr = async cfg => { await page.evaluate(async ([l, c]) => { await import(l); return window.RWL.empezar(c); }, [L, cfg]); for (let k = 0; k < 80; k++) { await page.waitForTimeout(500); const e = await page.evaluate(() => window.RWL.estado()); if (e.listo || e.error) return e; } return {error: 'tardó'}; };

  // un pedido que ya estaba terminado vuelve a cambiar en la lista
  PEDIDOS[9100006].est = 'Rechazada'; LISTAS[209] = [9100005, 9100006];
  await page.goto(B + '/backoffice/');
  let e = await correr(CFG);
  ok(e.listo && !e.error, 'termina y lo dice', e);
  ok(e.en_listas === 6 && e.por_abrir === 4 && e.abiertos === 3, 'mira las tres listas y no abre lo que ya había terminado', e);
  ok(JSON.stringify(e.sin_leer) === '["9100004"]' && e.avisos.some(x => x.includes('9100004')), 'avisa qué pedido no se entendió', e.avisos);
  ok(subido.length === 1 && subido[0].p_token === 'llave-de-prueba' && subido[0].p_lote === 'bo-prueba' && e.subidas === 4, 'guarda todo con la llave y el lote', e);
  const f = Object.fromEntries(subido[0].p_filas.map(x => [x.n_orden, x])), m = f[0], a = f[9100001], b = f[9100002], c = f[9100003];
  ok(a.est === 'Entregada 29/12/2026' && a.ord === '28/12/2026' && a.ent === '29/12/2026' && a.desp === '28/12/2026' && a.gdr === '105-0000001' && a.bp === '06/01/2027' && a.pts === 669 && a.cv === 2556.86, 'del pedido lee estado, fechas, guía, período y puntos', a);
  ok(a.cli === 'CLIENTE DE PRUEBA' && a.dir === 'CALLE INVENTADA 123' && a.ciu === 'CAYMA, AREQUIPA, Arequipa, PE' && a.cel === '900000001' && a.mail === 'nadie@ejemplo.com' && a.alm === 'Almacen Arequipa' && a.vend === 'ROSA DE PRUEBA UNO' && a.idv === '1700001', 'y a quién se le vendió, quién vendió y de qué almacén sale', a);
  ok(a.tot === 3822.43 && a.dep === 396 && a.sal === 3426.43 && a.prod === 'PRODUCTO DE PRUEBA (x1 S/3,822.43)' && a.tord === 'Customer Service' && a.comis === 'Si' && a.doc === 'Boleta', 'y los montos y productos', a);
  ok(b.est === 'CC Pendiente' && b.cuo === 6 && b.tasa === 57.352 && b.cup === 985 && b.inter === 741 && b.notas.startsWith('C72: Ingresos no demostrados.') && b.ent === '' && b.env === '', 'de un crédito observado trae cuotas y la nota de Créditos', b);
  ok(c && c.pts === 516 && c.prod === 'PRODUCTO DE PRUEBA (x1 S/2,100.00)', 'entiende un pedido con otro dibujo', c);
  ok(JSON.stringify(m.raices) === '{"26":{"ppv":0,"gpv":1185,"tov":1185,"nuevos":1}}' && m.volumen[26].length === 3 && m.volumen[26][0].raiz && m.volumen[26][2].ppv === 516 && !JSON.stringify(m.volumen).includes('MINORISTA'), 'recorre el volumen hasta donde hay puntos, sin clientes minoristas ni gente en cero', m);
  ok(JSON.stringify(m.reclutas[26]) === '[{"nombre":"IRIS DE PRUEBA CINCO","patrocinador":"ROSA DE PRUEBA UNO","fecha":"2026-12-28"}]', 'trae los afiliados nuevos aunque la fecha venga en mes/día', m.reclutas);
  ok(m.listas[9100005].startsWith('Entregada') && Math.abs(Date.now() - new Date(m.leido_en)) < 120e3, 'guarda la hora y el estado de cada lista');
  ok(await page.evaluate(() => PeriodSelectorCustomer.value === '210' && PeriodSelector.value === '210' && document.getElementById('to').rows.length === 4) && await page.evaluate(() => document.querySelectorAll('iframe').length) === 0, 'deja las tablas como estaban y no deja marcos sueltos');
  ok(pedidas.every(x => x.startsWith('GET ')) && !pedidas.some(x => /salir|logout/i.test(x)), 'al back office solo le pide páginas, nunca le envía nada', pedidas.filter(x => !x.startsWith('GET ')));
  ok(!/PRUEBA|900000001|ejemplo|llave/.test(JSON.stringify(e)), 'el estado que devuelve no trae nombres, celulares ni la llave', e);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(subido[0]));

  // un pedido que se daba por terminado y cambió: se abre otra vez
  PEDIDOS[9100006].est = 'Aprobado'; subido.length = 0; await page.goto(B + '/backoffice/'); await page.evaluate(() => { P[9100006].e = 'Aprobado'; });
  e = await correr(CFG); ok(e.listo && e.por_abrir === 5 && subido[0].p_filas.some(x => x.n_orden === '9100006' && x.est === 'Aprobado'), 'si un pedido terminado vuelve a cambiar, lo lee de nuevo', e);
  ok(await page.evaluate(() => window.RWL.empezar({})).then(x => x.startsWith('Empezó')) && (await page.waitForTimeout(200), (await page.evaluate(() => window.RWL.estado())).error.includes('ci__preparar')), 'sin la llave no lee nada');
  subido.length = 0; await page.goto(B + '/backoffice/login'); e = await correr(CFG);
  ok(e.error && e.error.includes('sesión se cerró') && !subido.length, 'si la sesión está cerrada, lo dice y no guarda nada', e);
  ok(!errores.length, 'sin errores de página', errores);
  await nav.close(); bo.close(); plataforma.close();
  console.log('\n' + (total - fallas) + ' de ' + total + ' bien'); process.exit(fallas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });

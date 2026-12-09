// Rehace las 3 imágenes de la ayuda «¿Te gustaría aprender cómo sacarla?» (cuota con más inicial) del test:
// public/test/ayuda/cuota-1.webp, cuota-2.webp y cuota-3.webp.
// Abre el portal de Precios y promociones (repo renaware-peru) con su simulador, que trae los precios publicados
// y los factores de crédito; busca el Filtro Aqua Nano CTU-500, entra a «Crédito» y sube la inicial a S/ 1,000.
// Correr: RENAWARE_PERU=/ruta/a/renaware-peru NODE_PATH=$(npm root -g) node pruebas/ayuda_capturas.js
// (por defecto busca el repo al lado de este: ../renaware-peru). Necesita Playwright y sharp.
// Si cambia el precio del filtro o los factores, cambiar también las cifras de AYUDAS.cuota_20 en public/test/index.html
// (lo que imprime al final).
const path = require('path'), fs = require('fs'), os = require('os');
const PERU = process.env.RENAWARE_PERU || path.join(__dirname, '..', '..', 'renaware-peru');
const {abrir} = require(path.join(PERU, 'pruebas', 'simulador.js'));
const datos = require(path.join(PERU, 'pruebas', 'datos.json'));
const sharp = require('sharp');
const SALIDA = path.join(__dirname, '..', 'public', 'test', 'ayuda');
const PID = 'general|000125';                  // Filtro Aqua Nano CTU-500
const AMBAR = 'outline:4px solid #F59E0B;outline-offset:3px;border-radius:12px';
(async () => {
  const fotos = fs.mkdtempSync(path.join(os.tmpdir(), 'ayuda-'));
  fs.copyFileSync(path.join(PERU, 'promociones', 'eq-aqua-nano-ctu500.webp'), path.join(fotos, '000125.webp'));
  const s = await abrir({mock: datos, movil: true, viewport: {width: 360, height: 1500}, fotos: [fotos], quien: {nombre: 'Rosa', celular: '912345678', completa: false}});
  const p = s.pagina, png = [];
  await p.fill('.search-bar input', 'aqua nano ctu'); await p.waitForTimeout(700); await p.mouse.move(1, 1);
  // 1) el buscador y el producto, con «Ver precio» marcado
  await p.evaluate(([pid, st]) => { document.querySelector(`.tile[data-pid="${pid}"] .tile-btn`).setAttribute('style', st); }, [PID, AMBAR]);
  const bus = await p.locator('.search-bar').boundingBox();
  const tile = await p.locator(`.tile[data-pid="${PID}"]`).boundingBox();
  png.push(await p.screenshot({clip: {x: 0, y: bus.y - 3, width: 360, height: tile.y + tile.height + 14 - (bus.y - 3)}}));
  await p.evaluate((pid) => { document.querySelector(`.tile[data-pid="${pid}"] .tile-btn`).removeAttribute('style'); }, PID);
  // 2) la ficha en «Crédito» con la inicial mínima y el plazo de 12 meses elegido
  await p.click(`.tile[data-pid="${PID}"] .tile-btn`); await p.waitForTimeout(700);
  await p.click('.modal-box .tab-bar .tab-btn >> nth=1'); await p.waitForTimeout(600);
  const doce = async () => { await p.locator('.modal-box .inst-btn', {hasText: '12 meses'}).click(); await p.waitForTimeout(300); await p.mouse.move(1, 1); };
  const marcar = (on) => p.evaluate(([st, on]) => {
    const ini = document.querySelector('.modal-box .cbox.editable');
    const d = [...document.querySelectorAll('.modal-box .inst-btn')].find(b => (b.querySelector('.inst-m') || {}).textContent === '12 meses');
    [ini, d].forEach(e => { if (on) { e.setAttribute('data-st', e.getAttribute('style') || ''); e.setAttribute('style', (e.getAttribute('style') || '') + ';' + st); }
                            else e.setAttribute('style', e.getAttribute('data-st') || ''); });
  }, [AMBAR, on]);
  const recorte = async () => {
    const nombre = await p.locator('.modal-box').getByText('Filtro Aqua Nano CTU-500', {exact: true}).first().boundingBox();
    const grid = await p.locator('.modal-box .installments-grid').boundingBox();
    const caja = await p.locator('.modal-box').boundingBox();
    return {x: caja.x, y: nombre.y - 12, width: caja.width, height: grid.y + grid.height + 16 - (nombre.y - 12)};
  };
  const cuotas = () => p.$$eval('.modal-box .inst-btn', bs => bs.map(b => b.textContent).join(' · '));
  await doce(); await marcar(true);
  png.push(await p.screenshot({clip: await recorte()}));
  const antes = await cuotas(), hint1 = await p.$eval('.modal-box .mini-hint', e => e.textContent);
  await marcar(false);
  // 3) escribe S/ 1,000 de inicial y toca OK
  await p.locator('.modal-box .cbox.editable input').click(); await p.waitForTimeout(300);
  await p.keyboard.type('1000'); await p.waitForTimeout(200);
  await p.click('.modal-box .cbox-ok'); await p.waitForTimeout(600);
  await doce(); await marcar(true);
  png.push(await p.screenshot({clip: await recorte()}));
  const despues = await cuotas();
  if (s.registro.errores.length) throw new Error('errores en el portal: ' + s.registro.errores.join(' | '));
  await s.cerrar();
  fs.mkdirSync(SALIDA, {recursive: true});
  for (let i = 0; i < 3; i++) {
    const f = path.join(SALIDA, `cuota-${i + 1}.webp`);
    const info = await sharp(png[i]).resize({width: 600, withoutEnlargement: true}).webp({quality: 80}).toFile(f);
    console.log(path.basename(f), `${info.width}×${info.height}`, `${(info.size / 1024).toFixed(1)} KB`);
  }
  console.log('Con la inicial mínima:', hint1, '·', antes);
  console.log('Con S/ 1,000 de inicial:', despues);
  console.log('Revisa las cifras de AYUDAS.cuota_20 (pasos 3 y 4) y el alto (h) de cada imagen.');
})().catch(e => { console.error(e); process.exit(1); });

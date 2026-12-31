// Pruebas de la lección en tarjetas «Primero, la cita» (public/lecciones/primero-la-cita/) en un celular: Chromium real,
// el sitio servido desde public/ y Supabase simulado (lo común está en leccion_comun.js). Recorre la lección como una
// asesora (pasar de lado, las cuatro formas, los tres pasos, por qué presentar antes de vender, las cuentas, la meta, lo
// que deja cada presentación, dónde sacar la cita, la práctica, lo que viene, el reto de la semana y la ayuda memoria)
// y su conexión con la plataforma: con la sesión de /asesores/ la marca vista y completada, dice cuál es la siguiente
// lección y la flecha vuelve.
// Correr: node pruebas/prueba_leccion_primero.js [carpeta_capturas]   (necesita playwright; si está global:
//         NODE_PATH=$(npm root -g) node pruebas/prueba_leccion_primero.js)
const {prueba, PRIMERO} = require('./leccion_comun');
const P = prueba('primero-la-cita', PRIMERO);
const {ok, abrir, cuenta, siguiente, foto, estado, irA, arribaDe, elegir, dedo, rpcs} = P;
const LECCION = PRIMERO;
const N = 25;
const T = {portada: 1, formas: 2, pasos: 3, actividades: 4, catalogo: 5, valor: 6, excepcion: 7, tiempo: 8, caro: 9, presenta: 10, cuentas: 11,
  meta: 12, todo: 13, enamora: 14, deja1: 15, deja2: 16, embudo: 17, familia: 18, combi: 19, lugares: 20, vende: 21, pr1: 22, viene: 23, reto: 24, hoja: 25};
const SIGUIENTE = 'La siguiente lección de «Consigue citas» es «Círculo de influencia».';
const SIN_SIGUIENTE = 'Sigue con la siguiente lección de «Consigue citas».';

const guardado = page => page.evaluate(() => JSON.parse(localStorage.getItem('leccion-primero-v1') || '{}'));
const texto = (page, sel) => page.textContent(sel);
const tarjeta = (page, n) => page.textContent('#deck > .card:nth-of-type(' + n + ')');
const en = (n, sel) => '#deck > .card:nth-of-type(' + n + ') ' + sel;
const lista = (page, n, sel) => page.locator(en(n, sel)).allTextContents();
const plano = t => t.replace(/\s+/g, ' ').trim();
// El lunes (hora de Lima) de la semana de hoy, como lo guarda la lección.
const lunesLima = () => {
  const p = new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Lima'}).format(new Date()).split('-');
  const d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
};
const ponerReto = (page, reto) => page.evaluate(r => {
  const d = JSON.parse(localStorage.getItem('leccion-primero-v1') || '{}');
  d.reto = r;
  localStorage.setItem('leccion-primero-v1', JSON.stringify(d));
}, reto);

(async () => {
  const browser = await P.iniciar();
  const {SITIO, URL_LECCION, celular} = P;
  let ctx, page, e, g;

  /* ---------- Sin sesión, en un celular chico (360 x 640): la lección entera ---------- */
  ({ctx, page} = await abrir(browser, celular));
  const cdp = await ctx.newCDPSession(page);
  ok(await page.evaluate(() => document.fonts.check('800 20px Montserrat') && document.fonts.check('400 18px "Source Sans 3"')), 'las letras de la lección cargan desde el propio sitio');
  ok(await page.title() === 'Primero, la cita · Entrenamientos' && (await texto(page, '.top-name')) === 'Primero, la cita', 'se llama «Primero, la cita»');
  ok(await cuenta(page) === 'Tarjeta 1 de ' + N, 'empieza en la tarjeta 1 de ' + N, await cuenta(page));
  ok(await page.locator('.card').count() === N && (await texto(page, '#n-tarjetas')) === String(N), 'son ' + N + ' tarjetas y la portada lo dice');
  ok(await page.isHidden('#atras') && (await texto(page, '#sigue')) === 'Empezar', 'en la portada no hay «Atrás» y el botón dice «Empezar»');
  const portada = await texto(page, '.card.inicio');
  ok(portada.includes('Consigue citas') && !portada.includes('Módulo 3') && portada.includes('Cómo se consiguen clientes en Rena Ware.') && portada.includes('Pasa con el dedo o toca «Empezar».')
    && portada.includes('Nelson Portugal, Representante Independiente de Rena Ware'), 'la portada dice el módulo, de qué trata, cómo se pasa y la marca de Nelson');
  ok((await page.locator('.llevas li').allTextContents()).join('|') === 'Los tres pasos de una venta.|Por qué se presenta antes de vender.|Dónde sacar la cita.', 'lo que te llevas');
  ok(P.llamadas.length === 0, 'sin sesión no le habla a la plataforma', P.llamadas);
  ok(await page.getAttribute('.salir', 'href') === '/asesores/#entrenamientos&leccion=' + LECCION && await page.getAttribute('.salir', 'aria-label') === 'Volver a Entrenamientos',
    'la flecha de arriba lleva a esta lección en Entrenamientos');
  await foto(page, 'a01-portada');

  /* De lado se pasa; bajando, no */
  await dedo(cdp, -200, 6, 8); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(await cuenta(page) === 'Tarjeta 2 de ' + N && e.tarjeta === 2 && e.desfase === 0, 'deslizando el dedo hacia la izquierda se pasa a la tarjeta 2, bien acomodada', e);
  await dedo(cdp, 200, -4, 8); await page.waitForTimeout(1200);
  ok(await cuenta(page) === 'Tarjeta 1 de ' + N, 'deslizando hacia la derecha se vuelve a la 1', await cuenta(page));
  await irA(page, T.tiempo);
  await dedo(cdp, 0, -300, 10); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === T.tiempo && e.desfase === 0 && e.bajado === 0, 'bajar con el dedo en una tarjeta corta no mueve nada ni cambia de tarjeta', e);
  await irA(page, T.pr1);
  await dedo(cdp, 0, -260, 12); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === T.pr1 && e.desfase === 0 && e.bajado > 150, 'en una tarjeta larga, bajar con el dedo baja dentro de ella', e);
  await dedo(cdp, -300, 0, 3); await page.waitForTimeout(1500);
  e = await estado(page);
  ok(e.tarjeta === T.pr1 + 1 && e.desfase === 0, 'un latigazo de lado pasa solo a la siguiente', e);
  await arribaDe(page, T.pr1);
  await irA(page, 1);

  /* Los botones */
  for (let n = 2; n <= N; n++) {
    await siguiente(page);
    if (await cuenta(page) !== 'Tarjeta ' + n + ' de ' + N) { ok(false, '«Siguiente» lleva a la tarjeta ' + n, await cuenta(page)); break; }
  }
  ok(await cuenta(page) === 'Tarjeta ' + N + ' de ' + N, '«Siguiente» pasa una por una hasta la última', await cuenta(page));
  await page.click('#atras'); await page.waitForTimeout(750);
  ok(await cuenta(page) === 'Tarjeta ' + (N - 1) + ' de ' + N, '«Atrás» vuelve a la anterior', await cuenta(page));

  /* Las que enseñan caben en una sola pantalla (la práctica, el reto y la ayuda memoria se bajan dentro) */
  for (let n = 1; n <= N; n++) {
    if ([T.pr1, T.reto, T.hoja].includes(n)) continue;
    await irA(page, n);
    e = await estado(page);
    ok(e.largo <= e.alto, 'la tarjeta ' + n + ' cabe en una pantalla', e);
  }

  /* Cómo se consiguen clientes y cómo se vende */
  ok((await lista(page, T.formas, '.mercado h3')).join('|') === 'Mercado caliente|Mercado frío'
    && (await lista(page, T.formas, '.mercado:not(.frio) li')).join('|') === 'Tu entorno: familia y amistades.|La gente con la que te cruzas en el día a día.'
    && (await lista(page, T.formas, '.mercado.frio li')).join('|') === 'El módulo.|Las redes sociales.', 'las cuatro formas: mercado caliente y mercado frío');
  await irA(page, T.formas); await foto(page, 'b02-cuatro-formas');
  ok((await lista(page, T.pasos, '.tres li')).join('|') === '1La cita|2La presentación|3El cierre'
    && (await tarjeta(page, T.pasos)).includes('querer vender directo, sin sacar la cita y sin hacer la presentación'), 'una venta, tres pasos, y el error más grande');
  ok((await lista(page, T.actividades, '.act-t')).join('|') === 'La venta|El liderazgo'
    && (await lista(page, T.actividades, '.act .pasos li')).join('|') === '1La prospección: sacar citas.|2Hacer presentaciones.|3Cerrar la venta.|4Enseñar a otros a hacer lo mismo.'
    && (await texto(page, en(T.actividades, '.note'))).includes('la capacitación es importante, y la práctica también'), 'las cuatro actividades clave: la venta y el liderazgo');
  await irA(page, T.actividades); await foto(page, 'b04-cuatro-actividades');
  const catalogo = await tarjeta(page, T.catalogo);
  ok(catalogo.includes('Rena Ware se vende con presentaciones en el hogar.') && catalogo.includes('cualquier centro comercial') && catalogo.includes('sus beneficios, sus características y la diferencia'),
    'no es de catálogo: necesita explicación');
  ok((await lista(page, T.valor, '.contraste p')).join('|') === 'Con presentaciónEl precio le parece adecuado.|Sin presentaciónLe va a parecer caro.', 'con presentación, el precio es adecuado; sin ella, caro');
  await irA(page, T.valor); await foto(page, 'b05-con-y-sin');
  const excepcion = await tarjeta(page, T.excepcion);
  ok(excepcion.includes('solo quieren comprar') && excepcion.includes('son la excepción, no la regla') && excepcion.includes('A los clientes los buscas tú:'), 'los que ya quieren comprar son la excepción');

  /* Por qué la cita */
  ok(plano((await lista(page, T.tiempo, '.costos p')).join('|')) === 'Dura30 a 60 minutos' && (await tarjeta(page, T.tiempo)).includes('10 o 15 minutos')
    && (await lista(page, T.tiempo, '.pasos li')).join('|') === '1De preferencia, en su casa.|2Si no, que venga a la oficina.', 'la presentación dura de 30 a 60 minutos: en su casa o en la oficina');
  const caro = await lista(page, T.caro, '.necesita li');
  ok(caro.length === 2 && caro[0].includes('«¿No te animas? Hay promociones»') && caro[1].includes('«Ya te aviso, voy a juntar»')
    && (await texto(page, en(T.caro, '.note'))) === 'Pasa cuando pensamos en vender.', '«todos dicen que es caro»: el almuerzo y el precio caminando', caro);

  /* La clave, las cuentas y la meta */
  ok((await texto(page, en(T.presenta, '.say'))) === 'No pienses en vender, vender, vender: piensa en presentar, presentar, presentar.'
    && (await tarjeta(page, T.presenta)).includes('presentar el sistema de cocina saludable') && (await tarjeta(page, T.presenta)).includes('Las ventas son la consecuencia'),
    'presenta, presenta, presenta: las ventas son la consecuencia');
  const cuentas = (await lista(page, T.cuentas, '.costos p')).map(plano);
  ok(cuentas.join('|') === 'Cada ventaS/ 700 a 1,000|Una por semanaS/ 3,000 a 4,000 al mes|Una cada 15 díasS/ 1,500 a 2,000 al mes'
    && (await tarjeta(page, T.cuentas)).includes('Montos aproximados.'), 'las cuentas: de 700 a 1,000 por venta', cuentas);
  await irA(page, T.cuentas); await foto(page, 'c10-las-cuentas');
  ok(plano((await lista(page, T.meta, '.costos p')).join('|')) === 'Lo ideal1 al día|Como mínimo4 a la semana' && (await tarjeta(page, T.meta)).includes('Pueden ser 5 o 10 a la semana'),
    'la meta: 1 presentación al día; como mínimo, 4 a la semana');
  ok((await lista(page, T.todo, '.flujo li')).join('|') === 'El módulo|Tu entorno|Las redes' && (await texto(page, en(T.todo, '.meta-f'))) === 'Presentaciones', 'todo es para presentar');
  await irA(page, T.todo); await foto(page, 'c12-todo-es-para-presentar');
  ok((await texto(page, en(T.enamora, '.say'))) === 'Enamórate de hacer la presentación, y el resultado vendrá.' && (await tarjeta(page, T.enamora)).includes('no salen ventas todos los días'),
    'enamórate de presentar');

  /* Lo que deja cada presentación */
  const deja1 = await lista(page, T.deja1, '.pasos li');
  ok(deja1.length === 3 && deja1[0].startsWith('1Aprendes:') && deja1[1].startsWith('2Enseñas:') && deja1[1].includes('un pollito o un café') && deja1[2].startsWith('3Puede salir la venta'),
    'cada presentación (1 de 2): aprendes, enseñas y puede salir la venta', deja1);
  const deja2 = await lista(page, T.deja2, '.pasos li');
  ok(deja2.length === 4 && deja2[0].startsWith('4Un afiliado para tu equipo:') && deja2[0].includes('autocompra') && deja2[1].startsWith('5Referidos:') && deja2[2].startsWith('6Un invitado:')
    && deja2[3].startsWith('7Conoces gente:'), 'cada presentación (2 de 2): afiliado, referidos, invitado y gente nueva', deja2);
  ok((await lista(page, T.embudo, '.embudo p')).join('|') === 'Citas|Presentaciones|Ventas' && (await tarjeta(page, T.embudo)).includes('Mientras más citas saques,'), 'citas, presentaciones y ventas');
  await irA(page, T.embudo); await foto(page, 'd16-citas-presentaciones-ventas');

  /* Dónde sacar la cita */
  const familia = await lista(page, T.familia, '.pasos li');
  ok(familia.length === 3 && familia[0].includes('saca la cita') && familia[1].includes('Cambia de tema') && familia[2].includes('«Ya, nos vemos el sábado»')
    && (await tarjeta(page, T.familia)).includes('¿Cuánto cuesta el filtro?'), 'en una reunión familiar: la cita en lugar del precio', familia);
  ok((await texto(page, en(T.combi, '.say'))) === 'Saca la cita.' && (await texto(page, en(T.combi, '.note'))).includes('menos de 30 minutos'), 'en la combi, y la regla de los 30 minutos');
  const lugares = await lista(page, T.lugares, '.pasos li');
  ok(lugares.length === 2 && lugares[0].includes('En el módulo') && lugares[0].includes('visitarle en su casa') && lugares[1].includes('En redes')
    && lugares[1].includes('concreta su visita a la oficina'), 'en el módulo, la cita en su casa; en redes, la visita a la oficina', lugares);
  ok((await texto(page, en(T.vende, '.say'))) === 'Tu trabajo es venderle la presentación.', 'tu trabajo es vender la presentación');

  /* Práctica: ¿precio o cita?, tres personas por vuelta */
  await irA(page, T.pr1);
  ok(await page.locator('#picks-1 .opt').count() === 3 && (await page.locator('#picks-1 .opt .letra').allTextContents()).join('') === 'ABC', 'la práctica abre con 3 opciones, cada una con su letra');
  ok((await texto(page, '#chat-1 .msg.ella')).includes('¿Cuánto cuesta el filtro?') && (await texto(page, '#picks-1 .pick-q b')) === 'Están en una reunión familiar. ¿Qué le dices?',
    'empieza con la cuñada en la reunión familiar');
  await elegir(page, 'picks-1', 'Te paso los precios por WhatsApp');
  ok(await page.locator('#picks-1 .opt.is-mal').count() === 1 && (await texto(page, '#picks-1 .opt.is-mal .fb')).includes('No es por ahí') && (await texto(page, '#picks-1 .opt.is-mal .fb')).includes('le va a parecer caro'),
    'dar el precio queda marcado y dice por qué');
  await elegir(page, 'picks-1', 'Te lo explico con calma en tu casa');
  ok((await texto(page, '#picks-1 .espera')) === 'Ahora te habla un compañero…', 'avisa quién habla después', await texto(page, '#picks-1 .espera'));
  await page.waitForTimeout(1500);
  ok((await texto(page, '#picks-1 .pick-q b')) === 'En la combi. Él baja en 10 minutos. ¿Qué le dices?', 'el segundo caso es en la combi');
  await elegir(page, 'picks-1', 'Es mejor verlo con calma'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-1 .msg.ella').last().textContent()).includes('¿Cuánto está esa olla?'), 'el tercero es en el módulo');
  await elegir(page, 'picks-1', 'según cuántos son en casa'); await page.waitForTimeout(1500);
  ok((await texto(page, '#picks-1 .fin h3')) === 'Tres de tres' && (await texto(page, '#picks-1 .fin')).includes('Tuviste 1 tropiezo.') && await page.locator('#chat-1 .msg.yo').count() === 3,
    'la ronda termina en «Tres de tres» y cuenta el tropiezo', await texto(page, '#picks-1 .fin'));
  e = await estado(page);
  ok(e.tarjeta === T.pr1 && e.desfase === 0, 'la práctica no mueve la tarjeta de lado', e);
  await foto(page, 'e21-practica');
  ok((await texto(page, '#picks-1 .fin button')) === 'Practicar con otros casos', 'ofrece practicar con otros casos');
  await page.click('#picks-1 .fin button'); await page.waitForTimeout(900);
  ok(await page.locator('#chat-1 .msg').count() === 1 && (await texto(page, '#chat-1 .msg.ella')).includes('vi su video del filtro'), 'la segunda vuelta trae otros casos: el de las redes', await texto(page, '#chat-1 .msg.ella'));
  for (const trozo of ['venga a la oficina y se lo muestro con calma', 'Me encantaría mostrarte lo que hago', 'Te lo muestro con calma en tu casa']) {
    await elegir(page, 'picks-1', trozo); await page.waitForTimeout(1500);
  }
  ok((await texto(page, '#picks-1 .fin')).includes('Te salió a la primera.'), 'la segunda vuelta (redes, almuerzo y en la calle) sale a la primera', await texto(page, '#picks-1 .fin'));
  await page.click('#picks-1 .fin button'); await page.waitForTimeout(900);
  ok((await texto(page, '#chat-1 .msg.ella')).includes('¿Cuánto cuesta el filtro?'), 'la tercera vuelta vuelve a empezar por la reunión familiar');

  /* Lo que viene en el módulo */
  const viene = await lista(page, T.viene, '.pasos li');
  ok(viene.length === 4 && viene[0].startsWith('1Círculo de influencia:') && viene[1].startsWith('2La frase de oro:') && viene[2].startsWith('3El módulo:') && viene[3].startsWith('4Redes sociales:'),
    'lo que viene: Círculo de influencia, La frase de oro, El módulo y Redes sociales', viene);

  /* El reto: las presentaciones de la semana */
  await irA(page, T.reto);
  ok((await texto(page, '#h-reto')) === 'Tu semana de presentaciones' && (await texto(page, '#pres')) === '0' && (await texto(page, '#pres-estado')) === 'Esta semana todavía no presentas.'
    && await page.isDisabled('#quitar') && await page.isHidden('#mejor-semana'), 'la cuenta de la semana empieza en 0, sin nada que quitar');
  await foto(page, 'f23-reto');
  await page.click('#hice');
  ok((await texto(page, '#pres')) === '1' && (await texto(page, '#pres-estado')) === 'Llevas 1 presentación esta semana. ¡Sigue!' && !(await page.isDisabled('#quitar')),
    '«Hice una presentación» suma una', await texto(page, '#pres-estado'));
  await page.click('#hice'); await page.click('#hice'); await page.click('#quitar');
  ok((await texto(page, '#pres')) === '2' && (await texto(page, '#pres-estado')) === 'Llevas 2 presentaciones esta semana. ¡Sigue!', '«Quitar una» corrige un toque de más');
  await page.click('#hice'); await page.click('#hice');
  ok((await texto(page, '#pres')) === '4' && (await texto(page, '#pres-estado')) === 'Meta cumplida: 4 presentaciones esta semana. Cada una más suma.'
    && await page.evaluate(() => document.getElementById('contador').classList.contains('cumplido')), 'con 4 dice meta cumplida', await texto(page, '#pres-estado'));
  await page.click('#hice');
  ok((await texto(page, '#pres')) === '5' && (await texto(page, '#pres-estado')).startsWith('Meta cumplida: 5 presentaciones'), 'y se puede seguir sumando');
  g = await guardado(page);
  ok(g.reto && g.reto.semana === lunesLima() && g.reto.pres === 5 && g.reto.mejorAntes === 0, 'la cuenta se guarda en el teléfono, con el lunes de la semana (hora de Lima)', g);
  await foto(page, 'f23-reto-cumplido');

  /* Ayuda memoria y fin */
  await irA(page, N);
  ok((await texto(page, '#sigue')) === 'Terminé la lección', 'en la última el botón dice «Terminé la lección»');
  const hoja = plano(await texto(page, '.hoja'));
  ok(hoja.includes('Tres pasos: la cita, la presentación y el cierre.') && hoja.includes('Con presentación, el precio le parece adecuado; sin ella, caro.') && hoja.includes('como mínimo, 4 a la semana')
    && hoja.includes('enseñar a otros a hacer lo mismo (el liderazgo)') && hoja.includes('No vendas los productos: vende la presentación.') && await page.locator('.hoja section').count() === 8,
    'la ayuda memoria lleva los pasos, las cuatro actividades, la cita, la meta y dónde');
  await page.click('#sigue'); await page.waitForTimeout(900);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'al terminar aparece «Lección completada» y el botón queda así');
  ok((await texto(page, '#siguiente')) === SIN_SIGUIENTE, 'sin sesión no nombra la siguiente lección', await texto(page, '#siguiente'));
  ok(P.llamadas.length === 0, 'sin sesión, terminar no le habla a la plataforma', P.llamadas);
  await foto(page, 'g24-terminada');

  const fuera = await P.desbordes(page);
  ok(fuera.length === 0, 'ninguna tarjeta se sale de lado', fuera);

  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  ok((await texto(page, '#pres')) === '5' && await page.isHidden('#mejor-semana'), 'la cuenta de la semana vuelve al recargar');
  await irA(page, N);
  ok(await page.isDisabled('#sigue'), 'la lección sigue completada al recargar');

  /* Otra semana: la cuenta empieza de cero y la mejor semana queda */
  await ponerReto(page, {semana: '2000-01-03', pres: 7, mejorAntes: 3});
  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  await irA(page, T.reto);
  ok((await texto(page, '#pres')) === '0' && (await texto(page, '#pres-estado')) === 'Esta semana todavía no presentas.', 'otra semana, la cuenta empieza de cero');
  ok(await page.isVisible('#mejor-semana') && (await texto(page, '#mejor-semana')) === 'Tu mejor semana: 7 presentaciones.', 'y muestra la mejor de las semanas anteriores', await texto(page, '#mejor-semana'));
  await page.click('#hice'); await page.click('#hice'); await page.click('#quitar');
  g = await guardado(page);
  ok(g.reto.semana === lunesLima() && g.reto.pres === 1 && g.reto.mejorAntes === 7 && (await texto(page, '#mejor-semana')) === 'Tu mejor semana: 7 presentaciones.', '«Quitar una» no cambia la mejor semana', g.reto);
  for (let i = 0; i < 8; i++) await page.click('#hice');
  ok((await texto(page, '#mejor-semana')) === 'Tu mejor semana: 9 presentaciones.', 'si esta semana va mejor, la mejor es esta', await texto(page, '#mejor-semana'));

  /* El cambio de semana es el lunes a medianoche, hora de Lima: el domingo todavía cuenta */
  await ponerReto(page, {semana: '2026-12-14', pres: 3, mejorAntes: 0});
  await page.clock.setFixedTime(new Date('2026-12-21T04:30:00Z'));      // domingo 20 de diciembre, 11:30 p. m. en Lima
  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  await irA(page, T.reto);
  ok((await texto(page, '#pres')) === '3' && await page.isHidden('#mejor-semana'), 'el domingo a las 11:30 p. m. (Lima) sigue siendo la misma semana', await texto(page, '#pres'));
  await page.clock.setFixedTime(new Date('2026-12-21T05:30:00Z'));      // lunes 21, 12:30 a. m. en Lima
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(200);
  ok((await texto(page, '#pres')) === '0' && (await texto(page, '#mejor-semana')) === 'Tu mejor semana: 3 presentaciones.', 'pasada la medianoche del lunes, al volver a la lección empieza otra semana', await texto(page, '#pres'));
  await page.click('#hice');
  g = await guardado(page);
  ok(g.reto.semana === '2026-12-21' && g.reto.pres === 1 && g.reto.mejorAntes === 3, 'y la guarda como la semana del lunes 21', g.reto);

  /* Sin haber llegado de Entrenamientos, la flecha abre Entrenamientos en esta lección */
  await page.click('.salir'); await page.waitForTimeout(600);
  ok(page.url() === SITIO + '/asesores/#entrenamientos&leccion=' + LECCION, 'la flecha, sin haber llegado de Entrenamientos, la abre en esta lección', page.url());
  await ctx.close();

  /* ---------- Asesora con sesión: vista al abrir, la siguiente lección y completada ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora'}));
  await page.waitForTimeout(400);
  ok(rpcs('ent_progreso_marcar').length === 1 && JSON.stringify(rpcs('ent_progreso_marcar')[0].b) === JSON.stringify({p_token: 'tok-ase', p_leccion: LECCION, p_estado: 'visto'}),
    'al abrirla, la marca vista en la plataforma', rpcs('ent_progreso_marcar'));
  ok(rpcs('ent_datos').length === 1 && rpcs('ent_datos')[0].b.p_token === 'tok-ase', 'y busca su módulo con su sesión');
  ok((await texto(page, '#siguiente')) === SIGUIENTE, 'dice cuál es la siguiente lección, en el orden de la plataforma', await texto(page, '#siguiente'));
  await irA(page, N);
  await page.click('#sigue'); await page.waitForTimeout(800);
  ok(rpcs('ent_progreso_marcar').map(c => c.b.p_estado).join(',') === 'visto,completado', '«Terminé la lección» la marca completada en la plataforma');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina'}));
  ok((await texto(page, '#siguiente')) === SIGUIENTE && rpcs('ent_progreso_marcar').length === 0, 'la oficina la ve con la siguiente lección y no lleva avance', await texto(page, '#siguiente'));
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina', esc: {primeroOculto: true}}));
  ok((await texto(page, '#siguiente')) === SIGUIENTE, 'oculta, la oficina igual la ve en su módulo, con la siguiente lección');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {primeroOculto: true}}));
  ok((await texto(page, '#siguiente')) === SIN_SIGUIENTE, 'oculta, a una asesora la plataforma no se la manda: no nombra la siguiente');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {completada: true}}));
  await irA(page, N);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'si la plataforma ya la tiene completada, la lección también');
  await ctx.close();

  /* El video que la oficina sube a la lección sale en el reto */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora'}));
  await irA(page, T.reto);
  ok(await page.isHidden('#video-paso'), 'la lección sin video: el reto no lo pide');
  await ctx.close();
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'v0', tipo: 'video', ruta: 'f2/oculto.mp4', activo: false},
    {id: 'v1', tipo: 'video', titulo: 'Primero, la cita', ruta: 'f2/video-reto.mp4', portada: 'f2/portada.jpg', content_type: 'video/mp4', activo: true}]}}));
  await irA(page, T.reto);
  const vid = await page.evaluate(() => { const v = document.querySelector('#video video'); return v && {src: v.getAttribute('src'), poster: v.getAttribute('poster')}; });
  ok(await page.isVisible('#video-paso') && (await texto(page, '#video-paso h3')) === 'Mira este video ahora' && vid && /\/entrenamientos\/f2\/video-reto\.mp4$/.test(vid.src) && /\/f2\/portada\.jpg$/.test(vid.poster),
    'con un video visible, el reto lo muestra ahí mismo, con su portada', vid);
  ok(await page.evaluate(() => { const c = document.getElementById('c-reto'); return c.scrollWidth <= c.clientWidth; }), 'el video no saca nada de lado');
  await foto(page, 'g24-reto-con-video');
  await ctx.close();

  /* Si la plataforma no responde, la lección funciona igual */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {falla: true}}));
  await siguiente(page);
  await irA(page, T.reto);
  await page.click('#hice');
  ok(await cuenta(page) === 'Tarjeta ' + T.reto + ' de ' + N && (await texto(page, '#pres')) === '1' && (await texto(page, '#siguiente')) === SIN_SIGUIENTE,
    'si la plataforma no responde, la lección y la cuenta siguen');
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
  await irA(page, N); await page.click('#sigue'); await page.waitForTimeout(600);
  await page.click('#listo a[data-volver]'); await page.waitForTimeout(800);
  ok(page.url() === SITIO + '/asesores/#entrenamientos&leccion=' + LECCION, '«Volver a Entrenamientos» también regresa', page.url());
  await ctx.close();

  /* ---------- Otras pantallas: angosta, oscura y ancha ---------- */
  ({ctx, page} = await abrir(browser, {viewport: {width: 320, height: 568}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light'}));
  ok(await page.evaluate(() => Array.from(document.querySelectorAll('#deck .card')).every(c => c.scrollWidth <= c.clientWidth)), 'en un celular de 320 px nada se sale de lado');
  await irA(page, T.formas); await foto(page, 'z-320-cuatro-formas');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 390, height: 800}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark'}));
  await foto(page, 'h01-oscuro-portada');
  for (const [n, nombre] of [[T.formas, 'h02-oscuro-formas'], [T.actividades, 'h04-oscuro-actividades'], [T.valor, 'h06-oscuro-con-y-sin'], [T.todo, 'h13-oscuro-todo'], [T.embudo, 'h17-oscuro-embudo']]) {
    await irA(page, n); await foto(page, nombre);
  }
  await irA(page, T.reto);
  for (let i = 0; i < 4; i++) await page.click('#hice');
  await foto(page, 'h23-oscuro-reto');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 1280, height: 720}, deviceScaleFactor: 1, colorScheme: 'light'}));
  for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(750); }
  ok(await cuenta(page) === 'Tarjeta 5 de ' + N, 'en pantalla ancha las flechas del teclado pasan las tarjetas', await cuenta(page));
  await foto(page, 'i01-ancho');
  await page.setViewportSize({width: 900, height: 700}); await page.waitForTimeout(500);
  e = await estado(page);
  ok(e.tarjeta === 5 && e.desfase === 0, 'al cambiar el tamaño de la ventana sigue en su tarjeta', e);
  await ctx.close();

  await P.terminar();
})().catch(err => { console.error('ERROR DE LA PRUEBA', err); process.exit(1); });

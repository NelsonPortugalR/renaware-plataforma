// Pruebas de la lección en tarjetas «El módulo» (public/lecciones/el-modulo/) en un celular: Chromium real, el sitio
// servido desde public/ y Supabase simulado (lo común está en leccion_comun.js). Recorre la lección como una asesora
// (pasar de lado, dónde poner el módulo —mercado, ferias, tienda—, qué llevar, el sorteo del mes, el sorteo en tres
// partes, la marca de cada tarjeta, el precio, las prácticas, después del módulo, el reto, el libro y la ayuda
// memoria) y su conexión con la plataforma: con la sesión de /asesores/ la marca vista y completada, dice cuál es la
// siguiente lección, muestra el video del reto, ofrece el libro y la flecha vuelve.
// Correr: node pruebas/prueba_leccion_modulo.js [carpeta_capturas]   (necesita playwright; si está global:
//         NODE_PATH=$(npm root -g) node pruebas/prueba_leccion_modulo.js)
const {prueba, MODULO} = require('./leccion_comun');
const P = prueba('el-modulo', MODULO);
const {ok, abrir, cuenta, siguiente, foto, estado, irA, arribaDe, elegir, dedo, rpcs, SB} = P;
const LECCION = MODULO;
const N = 27;
const T = {portada: 1, idea: 2, sirve: 3, donde: 4, tipos: 5, espacio: 6, ferias: 7, tienda: 8, cuanto: 9, llevas: 10, premio: 11,
  sorteo: 12, reglas: 13, postura: 14, marca: 15, pr1: 16, perf1: 17, precio1: 18, precio2: 19, otros: 20, pr2: 21, ordena: 22,
  confirma: 23, contesta: 24, reto: 25, libro: 26, hoja: 27};
const CON_VIDEO = 'Después de ver el video, marca cada paso que cumplas.';
const BASE = SB + '/storage/v1/object/public/entrenamientos/';

const guardado = page => page.evaluate(() => JSON.parse(localStorage.getItem('leccion-modulo-v2') || '{}'));
const texto = (page, sel) => page.textContent(sel);
const tarjeta = (page, n) => page.textContent('#deck > .card:nth-of-type(' + n + ')');
const en = (n, sel) => '#deck > .card:nth-of-type(' + n + ') ' + sel;

(async () => {
  const browser = await P.iniciar();
  const {SITIO, URL_LECCION, celular} = P;
  let ctx, page, e;

  /* ---------- Sin sesión, en un celular chico (360 x 640): la lección entera ---------- */
  ({ctx, page} = await abrir(browser, celular));
  const cdp = await ctx.newCDPSession(page);
  ok(await page.evaluate(() => document.fonts.check('800 20px Montserrat') && document.fonts.check('400 18px "Source Sans 3"')), 'las letras de la lección cargan desde el propio sitio');
  ok(await page.title() === 'El módulo · Entrenamientos' && (await texto(page, '.top-name')) === 'El módulo', 'se llama «El módulo»');
  ok(await cuenta(page) === 'Tarjeta 1 de ' + N, 'empieza en la tarjeta 1 de ' + N, await cuenta(page));
  ok(await page.locator('.card').count() === N && (await texto(page, '#n-tarjetas')) === String(N), 'son ' + N + ' tarjetas y la portada lo dice');
  ok(await page.isHidden('#atras') && (await texto(page, '#sigue')) === 'Empezar', 'en la portada no hay «Atrás» y el botón dice «Empezar»');
  const portada = await texto(page, '.card.inicio');
  ok(portada.includes('Consigue citas') && !portada.includes('Módulo 3') && portada.includes('Cómo convertir desconocidos en prospectos.') && portada.includes('Pasa con el dedo o toca «Empezar».')
    && portada.includes('Nelson Portugal, Representante Independiente de Rena Ware'), 'la portada dice el módulo, de qué trata, cómo se pasa y la marca de Nelson');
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
  await irA(page, T.ferias);
  await dedo(cdp, 0, -300, 10); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === T.ferias && e.desfase === 0 && e.bajado === 0, 'bajar con el dedo en una tarjeta corta no mueve nada ni cambia de tarjeta', e);
  await irA(page, T.pr2);
  await dedo(cdp, 0, -260, 12); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === T.pr2 && e.desfase === 0 && e.bajado > 150, 'en una tarjeta larga, bajar con el dedo baja dentro de ella', e);
  await dedo(cdp, -300, 0, 3); await page.waitForTimeout(1500);
  e = await estado(page);
  ok(e.tarjeta === T.pr2 + 1 && e.desfase === 0, 'un latigazo de lado pasa solo a la siguiente', e);
  await arribaDe(page, T.pr2);
  await irA(page, 1);

  /* Los botones */
  for (let n = 2; n <= N; n++) {
    await siguiente(page);
    if (await cuenta(page) !== 'Tarjeta ' + n + ' de ' + N) { ok(false, '«Siguiente» lleva a la tarjeta ' + n, await cuenta(page)); break; }
  }
  ok(await cuenta(page) === 'Tarjeta ' + N + ' de ' + N, '«Siguiente» pasa una por una hasta la última', await cuenta(page));
  await page.click('#atras'); await page.waitForTimeout(750);
  ok(await cuenta(page) === 'Tarjeta ' + (N - 1) + ' de ' + N, '«Atrás» vuelve a la anterior', await cuenta(page));

  /* Las que enseñan caben en una sola pantalla */
  for (const n of [T.portada, T.idea, T.sirve, T.donde, T.tipos, T.espacio, T.ferias, T.tienda, T.cuanto, T.llevas, T.premio, T.sorteo, T.reglas,
                   T.postura, T.marca, T.precio1, T.precio2, T.otros, T.ordena, T.contesta, T.libro]) {
    await irA(page, n);
    e = await estado(page);
    ok(e.largo <= e.alto, 'la tarjeta ' + n + ' cabe en una pantalla', e);
  }

  /* La idea y dónde */
  ok((await texto(page, '#h-idea')) === 'En el módulo no se vende: se sacan citas' && (await page.locator(en(T.idea, '.escalera li')).count()) === 3,
    'la idea: en el módulo no se vende, y de desconocido a cliente en tres escalones');
  ok((await page.locator(en(T.sirve, '.pasos li')).count()) === 5, 'para qué sirve: cinco cosas');
  const donde = await page.locator(en(T.donde, '.pasos li')).allTextContents();
  ok(donde.length === 3 && donde[0].includes('El mercado') && donde[1].includes('ferias') && donde[2].includes('puerta a la calle'), 'dónde: el mercado, las ferias y una tienda con puerta a la calle', donde);
  const tipos = await tarjeta(page, T.tipos);
  ok((await page.locator(en(T.tipos, '.tipo h3')).allTextContents()).join('|') === 'Grande de la ciudad|Pequeño de zona'
    && (tipos.match(/A considerar:/g) || []).length === 2 && !tipos.includes('En contra'), 'los dos tipos de mercado, con «A considerar» y no «En contra»');
  const espacio = await tarjeta(page, T.espacio);
  ok(espacio.includes('alquilar un espacio para un módulo') && espacio.includes('S/ 10 a 30 al día') && espacio.includes('S/ 40 a 70 al día') && espacio.includes('presidente o la tesorera'),
    'en la administración: qué pedir y cuánto cuesta por día');
  ok(espacio.includes('Empieza el día que puedas') && espacio.includes('fin de semana o entre semana') && espacio.includes('solo o sola') && espacio.includes('no esperes a todos')
    && !espacio.includes('sábado'), 'empezar el día que pueda, solo o sola o con una o dos personas, sin esperar a todos');
  await irA(page, T.ferias); await foto(page, 'b07-ferias');
  const ferias = await tarjeta(page, T.ferias);
  ok((await texto(page, en(T.ferias, '.say'))) === '¿Con quién coordino para estar aquí?' && ferias.includes('plazas o instituciones')
    && ferias.includes('S/ 300 a 600') && ferias.includes('S/ 150 a 300') && ferias.includes('Toma medio stand') && ferias.includes('por toda la feria'),
    'en ferias: la pregunta en cualquier stand, medio stand y los montos por toda la feria');
  const tienda = await tarjeta(page, T.tienda);
  ok(tienda.includes('Habla con la dueña de la tienda') && tienda.includes('Un regalo.') && tienda.includes('Una parte de la comisión, si salen ventas.')
    && tienda.includes('S/ 10 por día') && tienda.includes('referenciales'), 'en una tienda: regalo, parte de la comisión o unos S/ 10 por día; precios referenciales');
  const veces = await page.locator(en(T.cuanto, '.veces .fila span:first-child')).allTextContents();
  ok(veces.join('|') === '1 vez al mes|1 vez por semana|2 veces por semana|2 a 3 veces por semana', 'cada cuánto ir: todo en veces', veces);

  /* Qué llevas: el dibujo; y el sorteo del mes */
  await irA(page, T.llevas); await foto(page, 'c10-que-llevas');
  const mesa = await page.evaluate(() => { const s = document.querySelector('svg.mesa'); return s && {titulo: s.querySelector('title').textContent, textos: Array.from(s.querySelectorAll('text')).map(t => t.textContent), alto: s.getBoundingClientRect().height}; });
  ok(mesa && mesa.textos.join('|') === 'A la vista|Productos|Tarjetas|Lapicero|Guardado' && mesa.titulo.includes('listas de precios') && mesa.alto > 150,
    'qué llevas, dibujado: a la vista y guardado', mesa);
  ok((await tarjeta(page, T.llevas)).includes('no los saques en el módulo'), 'y dice que las promociones y listas no se sacan');
  ok(await page.evaluate(() => { const i = document.querySelector('#sorteo-vigente img'); return i.complete && i.naturalWidth > 0; }), 'la foto del premio carga desde el propio sitio');
  ok((await texto(page, '.premio-n')) === '8 ganadores' && (await texto(page, '.premio-q')) === 'Un juego de bowls de 3 piezas para cada uno, a nivel nacional'
    && (await texto(page, '.premio-f')) === 'Sorteo: martes 9 de marzo de 2027', 'el próximo sorteo: 8 juegos de bowls, el martes 9 de marzo de 2027');
  ok((await texto(page, '#tambien-ganas')) === 'Si gana alguien que inscribiste, tú también ganas. Mientras más personas inscribas, más opciones tienes de ganar.',
    'si gana alguien que inscribiste, la asesora también gana: mientras más inscriba, más opciones');

  /* El sorteo en tres partes, cómo hablar, la postura y la marca */
  const partes = await page.locator(en(T.sorteo, '.frase b')).allTextContents();
  ok(partes.join('|') === 'Inscribe en el sorteo|Haz la transición|Saca la cita', 'el sorteo en tres partes, con la transición en medio', partes);
  ok((await texto(page, en(T.sorteo, '.frase li.puente small'))) === '«Con esto ya participa del sorteo. Ahora, le voy a llevar un regalo de parte de la compañía…»',
    'la transición, resaltada, con las palabras de Nelson');
  const reglas = await tarjeta(page, T.reglas);
  ok(reglas.includes('«¿Cuál es su nombre?»') && reglas.includes('«Su nombre me dijo…»') && reglas.includes('«¿Hoy mismo o mañana?»'), 'nunca digas y siempre di');
  const postura = await page.locator(en(T.postura, '.necesita li')).allTextContents();
  ok(postura.length === 6 && postura.some(t => t.startsWith('Haz la transición: «Con esto ya participa del sorteo. Ahora, le voy a llevar un regalo…»')) && !postura.some(t => t.includes('ya está, con esto')),
    'la postura: «haz la transición» en lugar de «al terminar»', postura);
  ok((await page.locator(en(T.marca, '.marcas dt')).allTextContents()).join(' ') === '** * ? X' && (await tarjeta(page, T.marca)).includes('Apenas se va'),
    'la marca de cada tarjeta se enseña al inscribir');

  /* Quién llega y el precio */
  await irA(page, T.perf1);
  ok(await page.locator('#deck .obj[open]').count() === 0, 'los casos llegan cerrados');
  await foto(page, 'd17-perfiles-cerrados');
  ok(await page.locator(en(T.perf1, 'details')).count() === 4 && await page.locator(en(T.precio1, 'details')).count() === 1 && await page.locator(en(T.precio2, 'details')).count() === 0
    && await page.locator(en(T.otros, 'details')).count() === 2, 'cuatro casos, la respuesta del precio para tocar y dos casos más');
  for (let k = 0; k < 4; k++) await page.locator(en(T.perf1, 'details')).nth(k).locator('summary').click();
  ok(await page.locator(en(T.perf1, 'details[open]')).count() === 4 && (await tarjeta(page, T.perf1)).includes('la duda es un sí'), 'al tocarlos se abren');
  const pasosPrecio = await page.locator(en(T.precio1, '.escalera li')).allTextContents();
  const ultima = '«Tenemos promociones desde S/\u00a03,500: puede pagar al contado o en cuotas de menos de S/\u00a0350 al mes.»';
  ok(pasosPrecio.length === 4 && pasosPrecio[0].includes('Aplica el sorteo') && pasosPrecio[1].includes('«¿Cuántos son en casa?»') && pasosPrecio[2].includes('«¿Compra al crédito o al contado?»')
    && pasosPrecio[3].includes('Última opción, en todos los casos: ' + ultima), 'el precio en cuatro pasos; el último, promociones desde S/ 3,500 al contado o en cuotas', pasosPrecio);
  await irA(page, T.precio1); await foto(page, 'd18-precio');
  ok(await page.locator(en(T.precio1, 'details[open]')).count() === 0 && await page.isHidden(en(T.precio1, '.resp .say')), 'qué responder a «¿cuántos son en casa?» llega cerrado');
  await page.locator(en(T.precio1, '.resp summary')).click();
  ok(await page.isVisible(en(T.precio1, '.resp .say')) && (await texto(page, en(T.precio1, '.resp .say'))).startsWith('Le cuento que tenemos muy buenas promociones. Para una familia de cuatro')
    && (await texto(page, en(T.precio1, '.resp summary'))) === 'Qué le respondes', 'al tocarlo, la respuesta del libro, en la misma tarjeta del precio');
  await foto(page, 'd18-precio-abierto');
  await irA(page, T.precio2); await foto(page, 'd19-solo-el-precio');
  const precio2 = await tarjeta(page, T.precio2);
  ok((await texto(page, '#h-precio2')) === '«Solo dígame el precio»' && precio2.includes('Y no te responde nada más') && precio2.includes('no manejamos los precios ni promociones')
    && precio2.includes('como última opción: ' + ultima) && precio2.includes('déjala ir con amabilidad'), '«Solo dígame el precio», en la segunda tarjeta, con la misma última opción');
  await irA(page, T.otros);
  for (let k = 0; k < 2; k++) await page.locator(en(T.otros, 'details')).nth(k).locator('summary').click();
  const otros = await tarjeta(page, T.otros);
  ok(otros.includes('Le tomo sus datos') && otros.includes('por WhatsApp no le puedo llevar el regalo'), 'después, el trabajo y el WhatsApp');

  /* Práctica 1: el sorteo completo con don Carlos */
  await irA(page, T.pr1);
  ok(await page.locator('#picks-1 .opt').count() === 3 && (await page.locator('#picks-1 .opt .letra').allTextContents()).join('') === 'ABC', 'la práctica abre con 3 opciones, cada una con su letra');
  await elegir(page, 'picks-1', 'son ollas de acero');
  ok(await page.locator('#picks-1 .opt.is-mal').count() === 1 && (await texto(page, '#picks-1 .opt.is-mal .fb')).includes('No es por ahí'), 'vender en el módulo queda marcado y dice por qué');
  for (const trozo of ['son ocho productos gratis', 'Su número de celular es nueve', '¿es calle o avenida…?', 'No le vayan a llevar el premio al vecino',
                       'Alguna referencia para llegar', 'voy a llevarle un regalo de la compañía', '¿Mañana por la mañana o por la tarde?', '¿Como a las nueve o a las diez?',
                       '¿mañana estará su esposa en casa', 'Mañana le muestro todo con calma']) {
    await elegir(page, 'picks-1', trozo); await page.waitForTimeout(1500);
  }
  ok((await texto(page, '#picks-1 .fin h3')) === 'Cita en tu agenda' && (await texto(page, '#picks-1 .fin')).includes('En su tarjeta: **.') && (await texto(page, '#picks-1 .fin')).includes('Tuviste 1 tropiezo.'),
    'termina en «Cita en tu agenda», con su marca, y cuenta 1 tropiezo', await texto(page, '#picks-1 .fin'));
  ok(await page.locator('#chat-1 .msg.yo').count() === 10 && (await page.locator('#chat-1 .msg.ella').last().textContent()).includes('mañana a las nueve'),
    'la conversación tiene 10 momentos y don Carlos confirma la cita', await page.locator('#chat-1 .msg.yo').count());
  e = await estado(page);
  ok(e.tarjeta === T.pr1 && e.desfase === 0, 'la práctica no mueve la tarjeta de lado', e);
  await foto(page, 'e16-practica-1');
  await page.click('#picks-1 .fin button'); await page.waitForTimeout(900);
  ok(await page.locator('#chat-1 .msg').count() === 1 && await page.locator('#picks-1 .opt').count() === 3, '«Practicar otra vez» la reinicia');

  /* Práctica 2: tres personas por vuelta, de cinco casos */
  await irA(page, T.pr2);
  ok((await texto(page, '#chat-2 .msg.ella')).includes('Yo ya tengo productos de ustedes'), 'la ronda empieza con una clienta');
  await elegir(page, 'picks-2', 'para clientes le estamos llevando');
  ok((await texto(page, '#picks-2 .espera')) === 'Ahora te contesta un señor…', 'avisa quién llega después', await texto(page, '#picks-2 .espera'));
  await page.waitForTimeout(1500);
  await elegir(page, 'picks-2', 'oficina central');
  await elegir(page, 'picks-2', 'con gusto lo reviso y vemos'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-2 .msg.ella').last().textContent()).includes('¿Cuánto cuesta esa olla?'), 'el tercer caso pregunta el precio');
  await elegir(page, 'picks-2', 'estamos inscribiendo para un sorteo de la empresa'); await page.waitForTimeout(1500);
  ok((await texto(page, '#picks-2 .fin h3')) === 'Tres de tres' && (await texto(page, '#picks-2 .fin')).includes('Tuviste 1 tropiezo.'), 'la ronda termina en «Tres de tres» y cuenta el tropiezo');
  await page.click('#picks-2 .fin button'); await page.waitForTimeout(900);
  ok((await texto(page, '#chat-2 .msg.ella')).includes('Yo quiero trabajar'), 'la segunda vuelta trae los casos que faltaban', await texto(page, '#chat-2 .msg.ella'));
  await elegir(page, 'picks-2', 'Le tomo sus datos'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-2 .msg.ella').last().textContent()).includes('por WhatsApp'), 'y sigue con el del WhatsApp');

  /* Después del módulo */
  await irA(page, T.ordena); await foto(page, 'f22-al-terminar');
  const despues = await page.locator(en(T.ordena, '.pasos li')).allTextContents();
  ok(despues.length === 3 && despues[0].includes('Ordena tus tarjetas') && despues[1].includes('Hoy mismo, confirma las citas de hoy') && despues[2].includes('Mañana, confirma las citas de mañana')
    && (await tarjeta(page, T.ordena)).includes('máximo en 24 horas'), 'al terminar el turno: ordenar, llamar hoy y confirmar mañana', despues);
  await irA(page, T.confirma);
  ok(await page.locator(en(T.confirma, 'details')).count() === 3 && await page.locator(en(T.confirma, 'details[open]')).count() === 0, 'las tres llamadas llegan cerradas');
  await page.locator(en(T.confirma, 'details')).first().locator('summary').click();
  ok((await tarjeta(page, T.confirma)).includes('¿es 323 o 326?'), 'confirmar sin confirmar, con la pregunta del número');
  const llamadas = await page.locator(en(T.contesta, '.llamadas li')).allTextContents();
  ok(llamadas.length === 3 && llamadas[0].startsWith('En la mañana') && llamadas[1].startsWith('En la tarde') && llamadas[2].startsWith('Unos días después') && llamadas.every(t => t.includes('4')),
    'si no contesta: unas 4 en la mañana, 4 en la tarde y 4 unos días después', llamadas);
  const contesta = await tarjeta(page, T.contesta);
  ok(contesta.includes('no sabe quién eres') && contesta.includes('«no contesta por ahora»') && contesta.includes('Un visto no es un no.'), 'y por qué: no sabe quién la llama');

  /* El reto: agenda tu módulo */
  await irA(page, T.reto); await foto(page, 'g25-reto');
  ok((await texto(page, '#h-reto')) === 'Agenda tu módulo' && (await tarjeta(page, T.reto)).includes('lo vas a aprender en la práctica'), 'el reto: agenda tu módulo, sin esperar saberlo todo');
  ok(await page.isHidden('#video-paso') && (await texto(page, '#reto-pide')) === 'Marca cada paso que cumplas.', 'sin video en la lección, el reto no pide verlo');
  const pasosReto = await page.locator('#pasos-reto span').allTextContents();
  ok(pasosReto.length === 5 && pasosReto[0] === 'Agendé mi módulo: ya tengo el día y el lugar.' && (await texto(page, '#reto-estado')) === 'Llevas 0 de 5.', 'cinco pasos, el primero agendar el módulo', pasosReto);
  await page.locator('#pasos-reto label').nth(0).click();
  await page.locator('#pasos-reto label').nth(2).click();
  ok((await texto(page, '#reto-estado')) === 'Llevas 2 de 5.' && await page.locator('#pasos-reto label.on').count() === 2, 'al tocar un paso se marca y cuenta');
  let g = await guardado(page);
  ok(JSON.stringify(g.pasos) === JSON.stringify([true, false, true, false, false]), 'los pasos marcados quedan en el teléfono', g);
  await page.locator('#pasos-reto label').nth(2).click();
  ok((await texto(page, '#reto-estado')) === 'Llevas 1 de 5.', 'tocar otra vez lo desmarca');
  for (const k of [1, 2, 3, 4]) await page.locator('#pasos-reto label').nth(k).click();
  ok((await texto(page, '#reto-estado')) === 'Reto cumplido: 5 de 5. Ahora llama a tus prospectos el mismo día.', 'con los cinco, reto cumplido', await texto(page, '#reto-estado'));
  e = await estado(page);
  ok(e.tarjeta === T.reto && e.desfase === 0, 'marcar no mueve la tarjeta de lado', e);

  /* El libro: sin sesión no hay de dónde sacarlo, y lo dice */
  await irA(page, T.libro); await foto(page, 'h26-libro');
  ok((await texto(page, '.libro b')) === 'El Módulo' && await page.isHidden('#libro-btn') && (await texto(page, '#libro-aviso')) === 'Descárgalo desde Entrenamientos, en la lección «El módulo».',
    'la tarjeta del libro, sin sesión: dice dónde descargarlo');
  ok((await tarjeta(page, T.libro)).includes('agenda tu módulo'), 'y recuerda agendar primero el módulo');

  /* Ayuda memoria y fin */
  await irA(page, N);
  ok((await texto(page, '#sigue')) === 'Terminé la lección', 'en la última el botón dice «Terminé la lección»');
  const hoja = await texto(page, '.hoja');
  ok(hoja.includes('«¿Con quién coordino para estar aquí?»') && hoja.includes('unos S/ 10 por día') && hoja.includes('Transición: «con esto ya participa del sorteo')
    && hoja.includes('promociones desde S/\u00a03,500, al contado o en cuotas de menos de S/\u00a0350 al mes') && hoja.includes('4 llamadas en la mañana') && hoja.includes('Dos veces por semana'),
    'la ayuda memoria lleva dónde, el sorteo, el precio, el después y el ritmo');
  await page.click('#sigue'); await page.waitForTimeout(900);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'al terminar aparece «Lección completada» y el botón queda así');
  ok(await page.getAttribute('#listo a[data-volver]', 'href') === '/asesores/#entrenamientos&leccion=' + LECCION && (await texto(page, '#listo a[data-volver]')) === 'Volver a Entrenamientos',
    'y ofrece «Volver a Entrenamientos»');
  ok((await texto(page, '#siguiente')) === 'Sigue con la siguiente lección de «Consigue citas».', 'sin sesión no nombra la siguiente lección', await texto(page, '#siguiente'));
  ok(P.llamadas.length === 0, 'sin sesión, terminar no le habla a la plataforma', P.llamadas);
  await foto(page, 'i27-terminada');

  /* Nada se sale de su tarjeta ni se corta de lado */
  const fuera = await P.desbordes(page);
  ok(fuera.length === 0, 'ninguna tarjeta se sale de lado', fuera);

  /* Lo guardado vuelve al recargar */
  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  ok((await texto(page, '#reto-estado')).startsWith('Reto cumplido') && await page.locator('#pasos-reto input:checked').count() === 5, 'los pasos marcados vuelven al recargar');
  await irA(page, N);
  ok(await page.isDisabled('#sigue'), 'la lección sigue completada al recargar');

  /* Sin haber llegado de Entrenamientos, la flecha abre Entrenamientos en esta lección */
  await page.click('.salir'); await page.waitForTimeout(600);
  ok(page.url() === SITIO + '/asesores/#entrenamientos&leccion=' + LECCION, 'la flecha, sin haber llegado de Entrenamientos, la abre en esta lección', page.url());
  await ctx.close();

  /* ---------- El sorteo del mes vence solo: hasta su fecha se ve; después, pide preguntar por el próximo ---------- */
  for (const [cuando, visto] of [['2027-03-09T15:00:00Z', true], ['2027-03-10T15:00:00Z', false]]) {
    ({ctx, page} = await abrir(browser, celular));
    await page.clock.setFixedTime(new Date(cuando));
    await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(400);
    const vigente = await page.evaluate(() => !document.getElementById('sorteo-vigente').hidden);
    const pasado = await page.evaluate(() => !document.getElementById('sorteo-pasado').hidden);
    ok(vigente === visto && pasado === !visto, visto ? 'el mismo día del sorteo todavía se muestra el premio' : 'pasado el sorteo, pide preguntar en la oficina por el próximo', {cuando, vigente, pasado});
    if (!visto) { await irA(page, T.premio); await foto(page, 'c11-sorteo-pasado'); }
    await ctx.close();
  }

  /* ---------- Asesora con sesión: la marca vista al abrir y completada al terminar ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora'}));
  await page.waitForTimeout(400);
  ok(rpcs('ent_progreso_marcar').length === 1 && JSON.stringify(rpcs('ent_progreso_marcar')[0].b) === JSON.stringify({p_token: 'tok-ase', p_leccion: LECCION, p_estado: 'visto'}),
    'al abrirla, la marca vista en la plataforma', rpcs('ent_progreso_marcar'));
  ok(rpcs('ent_datos').length === 1 && rpcs('ent_datos')[0].b.p_token === 'tok-ase', 'y busca el video y el libro de la lección con su sesión');
  ok(await page.isHidden('#video-paso'), 'la lección sin video: el reto no lo pide (el video de otra lección no cuenta)');
  ok(await page.isHidden('#libro-btn') && (await texto(page, '#libro-aviso')) === 'Muy pronto podrás descargarlo aquí.', 'si la lección todavía no tiene el libro, lo dice');
  ok((await texto(page, '#siguiente')) === 'La siguiente lección de «Consigue citas» es «Redes sociales».', 'dice cuál es la siguiente lección, en el orden de la plataforma', await texto(page, '#siguiente'));
  await irA(page, N);
  await page.click('#sigue'); await page.waitForTimeout(800);
  const fin = rpcs('ent_progreso_marcar').map(c => c.b.p_estado);
  ok(fin.join(',') === 'visto,completado', '«Terminé la lección» la marca completada en la plataforma', fin);
  await ctx.close();

  /* La oficina la ve igual, sin llevar avance */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina'}));
  ok((await texto(page, '#siguiente')) === 'La siguiente lección de «Consigue citas» es «Redes sociales».' && rpcs('ent_progreso_marcar').length === 0,
    'la oficina la ve con la siguiente lección y no lleva avance', await texto(page, '#siguiente'));
  await ctx.close();

  /* El libro oculto: la oficina lo puede bajar para revisarlo (y la lección le avisa que está oculto); una asesora, no */
  const libroOculto = [{id: 'l0', tipo: 'libro', titulo: 'El Módulo', ruta: 'm3/el-modulo.pdf', archivo: 'El Módulo.pdf', activo: false}];
  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina', esc: {recursos: libroOculto}}));
  await irA(page, T.libro);
  ok(await page.isVisible('#libro-btn') && await page.getAttribute('#libro-btn', 'href') === BASE + 'm3/el-modulo.pdf?download=El%20M%C3%B3dulo.pdf'
    && await page.isVisible('#libro-aviso') && (await texto(page, '#libro-aviso')) === 'Oculto: las asesoras aún no lo ven.', 'la oficina puede bajar el libro oculto, con el aviso de que está oculto');
  await foto(page, 'h26-libro-oculto-oficina');
  await ctx.close();
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: libroOculto}}));
  await irA(page, T.libro);
  ok(await page.isHidden('#libro-btn') && (await texto(page, '#libro-aviso')) === 'Muy pronto podrás descargarlo aquí.', 'a una asesora el libro oculto no le sale');
  await ctx.close();

  /* La terminó antes (en este u otro teléfono): la plataforma lo dice y la lección lo muestra */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {completada: true}}));
  await irA(page, N);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'si la plataforma ya la tiene completada, la lección también');
  await ctx.close();

  /* ---------- El video y el libro que la oficina sube a la lección salen en sus tarjetas ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'e1', tipo: 'enlace', url: URL_LECCION, activo: true},
    {id: 'v0', tipo: 'video', ruta: 'm3/oculto.mp4', activo: false},
    {id: 'v1', tipo: 'video', titulo: 'Un turno de módulo', ruta: 'm3/video-reto.mp4', portada: 'm3/portada.jpg', content_type: 'video/mp4', activo: true},
    {id: 'l0', tipo: 'libro', ruta: 'm3/borrador.pdf', activo: false},
    {id: 'l1', tipo: 'libro', titulo: 'El Módulo', ruta: 'm3/el-modulo.pdf', archivo: 'El Módulo.pdf', activo: true}]}}));
  await irA(page, T.reto);
  ok(await page.isVisible('#video-paso') && (await texto(page, '#video-paso h3')) === 'Mira este video ahora', 'con un video en la lección, el reto dice «Mira este video ahora»');
  const vid = await page.evaluate(() => { const v = document.querySelector('#video video'); return v && {src: v.getAttribute('src'), poster: v.getAttribute('poster')}; });
  ok(vid && vid.src === BASE + 'm3/video-reto.mp4' && vid.poster === BASE + 'm3/portada.jpg', 'es el primer video visible, subido como archivo: se ve ahí mismo, con su portada', vid);
  ok((await texto(page, '#reto-pide')) === CON_VIDEO, 'y la indicación pasa a «Después de ver el video, marca cada paso…»', await texto(page, '#reto-pide'));
  ok(await page.evaluate(() => { const c = document.getElementById('c-reto'); return c.scrollWidth <= c.clientWidth; }), 'el video no saca nada de lado');
  await foto(page, 'g25-reto-con-video');
  await irA(page, T.libro);
  ok(await page.isVisible('#libro-btn') && await page.isHidden('#libro-aviso') && await page.getAttribute('#libro-btn', 'href') === BASE + 'm3/el-modulo.pdf?download=El%20M%C3%B3dulo.pdf'
    && !(await page.getAttribute('#libro-btn', 'target')), 'con el libro subido, «Descargar el libro» lo baja al teléfono (el oculto no cuenta)', await page.getAttribute('#libro-btn', 'href'));
  await foto(page, 'h26-libro-con-pdf');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'v2', tipo: 'video', url: 'https://www.youtube.com/watch?v=ddddddddddd', activo: true},
    {id: 'l2', tipo: 'libro', url: 'https://drive.google.com/file/d/libro/view', activo: true}]}}));
  await irA(page, T.reto);
  const ifr = await page.evaluate(() => { const f = document.querySelector('#video iframe'); return f && {src: f.getAttribute('src'), clase: f.parentNode.className}; });
  ok(ifr && ifr.src === 'https://www.youtube-nocookie.com/embed/ddddddddddd?rel=0&playsinline=1' && /\bancho\b/.test(ifr.clase), 'un video de YouTube se ve ahí mismo, a lo ancho', ifr);
  ok(await page.getAttribute('#libro-btn', 'href') === 'https://drive.google.com/file/d/libro/view' && await page.getAttribute('#libro-btn', 'target') === '_blank', 'un libro por enlace se abre aparte');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [{id: 'v3', tipo: 'video', url: 'https://drive.google.com/file/d/xyz/view', activo: true}]}}));
  await irA(page, T.reto);
  ok(await page.getAttribute('#video a', 'href') === 'https://drive.google.com/file/d/xyz/view' && (await texto(page, '#video a')) === 'Ver el video' && (await texto(page, '#video span')) === 'Se abre aparte. Después vuelve aquí.',
    'cualquier otro enlace de video se abre aparte con «Ver el video»');
  await ctx.close();

  /* Si la plataforma no responde, la lección funciona igual */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {falla: true}}));
  await siguiente(page);
  await irA(page, T.reto);
  await page.locator('#pasos-reto label').nth(0).click();
  ok(await cuenta(page) === 'Tarjeta ' + T.reto + ' de ' + N && await page.isHidden('#video-paso') && (await texto(page, '#reto-estado')) === 'Llevas 1 de 5.'
    && (await texto(page, '#libro-aviso')) === 'Descárgalo desde Entrenamientos, en la lección «El módulo».', 'si la plataforma no responde, la lección y el reto siguen');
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
  await irA(page, T.llevas); await foto(page, 'z-320-que-llevas');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 390, height: 800}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark'}));
  await foto(page, 'j01-oscuro-portada');
  for (const [n, nombre] of [[T.llevas, 'j10-oscuro-que-llevas'], [T.premio, 'j11-oscuro-sorteo'], [T.sorteo, 'j12-oscuro-tres-partes'], [T.libro, 'j26-oscuro-libro']]) {
    await irA(page, n); await foto(page, nombre);
  }
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 1280, height: 720}, deviceScaleFactor: 1, colorScheme: 'light'}));
  for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(750); }
  ok(await cuenta(page) === 'Tarjeta 5 de ' + N, 'en pantalla ancha las flechas del teclado pasan las tarjetas', await cuenta(page));
  await foto(page, 'k01-ancho-mercados');
  await page.setViewportSize({width: 900, height: 700}); await page.waitForTimeout(500);
  e = await estado(page);
  ok(e.tarjeta === 5 && e.desfase === 0, 'al cambiar el tamaño de la ventana sigue en su tarjeta', e);
  await ctx.close();

  await P.terminar();
})().catch(err => { console.error('ERROR DE LA PRUEBA', err); process.exit(1); });

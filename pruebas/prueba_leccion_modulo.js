// Pruebas de la lección en tarjetas «El módulo» (public/lecciones/el-modulo/) en un celular: Chromium real, el sitio
// servido desde public/ y Supabase simulado (lo común está en leccion_comun.js). Recorre la lección como una asesora
// (pasar de lado, dónde poner el módulo —mercado, ferias, tienda—, el sorteo, los perfiles, las prácticas, después
// del módulo, el reto y la ayuda memoria) y su conexión con la plataforma: con la sesión de /asesores/ la marca vista
// y completada, dice cuál es la siguiente lección, muestra el video del reto y la flecha vuelve.
// Correr: node pruebas/prueba_leccion_modulo.js [carpeta_capturas]   (necesita playwright; si está global:
//         NODE_PATH=$(npm root -g) node pruebas/prueba_leccion_modulo.js)
const {prueba, MODULO} = require('./leccion_comun');
const P = prueba('el-modulo', MODULO);
const {ok, abrir, cuenta, siguiente, foto, estado, irA, arribaDe, elegir, dedo, rpcs, SB} = P;
const LECCION = MODULO;
const N = 22;
const T = {portada: 1, idea: 2, sirve: 3, donde: 4, tipos: 5, espacio: 6, ferias: 7, tienda: 8, cuanto: 9, llevas: 10, sorteo: 11,
  reglas: 12, postura: 13, pr1: 14, perf1: 15, perf2: 16, pr2: 17, ordena: 18, confirma: 19, contesta: 20, reto: 21, hoja: 22};
const CON_VIDEO = 'Después de ver el video, marca cada paso que cumplas.';

const guardado = page => page.evaluate(() => JSON.parse(localStorage.getItem('leccion-modulo-v1') || '{}'));
const texto = (page, sel) => page.textContent(sel);
const tarjeta = (page, n) => page.textContent('#deck > .card:nth-of-type(' + n + ')');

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
  ok(portada.includes('Módulo 3 · Consigue citas') && portada.includes('Cómo convertir desconocidos en prospectos.') && portada.includes('Pasa con el dedo o toca «Empezar».')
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
  for (const n of [T.portada, T.idea, T.sirve, T.donde, T.tipos, T.espacio, T.ferias, T.tienda, T.cuanto, T.llevas, T.sorteo, T.reglas, T.postura, T.ordena, T.contesta]) {
    await irA(page, n);
    e = await estado(page);
    ok(e.largo <= e.alto, 'la tarjeta ' + n + ' cabe en una pantalla', e);
  }

  /* La idea y dónde */
  ok((await texto(page, '#h-idea')) === 'En el módulo no se vende: se sacan citas' && (await page.locator('.card:nth-of-type(2) .escalera li').count()) === 3,
    'la idea: en el módulo no se vende, y de desconocido a cliente en tres escalones');
  ok((await page.locator('#deck > .card:nth-of-type(3) .pasos li').count()) === 5, 'para qué sirve: cinco cosas');
  const donde = await page.locator('#deck > .card:nth-of-type(4) .pasos li').allTextContents();
  ok(donde.length === 3 && donde[0].includes('El mercado') && donde[1].includes('ferias') && donde[2].includes('tienda') && donde[2].includes('puerta a la calle'),
    'dónde: el mercado, las ferias y una tienda con puerta a la calle', donde);
  ok((await page.locator('#deck > .card:nth-of-type(5) .tipo h3').allTextContents()).join('|') === 'Grande de la ciudad|Pequeño de zona', 'los dos tipos de mercado del libro');
  const espacio = await tarjeta(page, T.espacio);
  ok(espacio.includes('deseo alquilar un espacio para un módulo') && espacio.includes('S/ 10 a 30 al día') && espacio.includes('S/ 40 a 70 al día') && espacio.includes('presidente o la tesorera'),
    'en el mercado: qué decir en la administración y cuánto cuesta por día');
  await irA(page, T.ferias); await foto(page, 'b07-ferias');
  const ferias = await tarjeta(page, T.ferias);
  ok((await texto(page, '#deck > .card:nth-of-type(7) .say')) === '¿Con quién coordino para estar aquí?' && ferias.includes('plazas o instituciones')
    && ferias.includes('S/ 300 a 600') && ferias.includes('S/ 150 a 300') && ferias.includes('Comparte el stand') && ferias.includes('1 o 2 semanas'),
    'en ferias: la pregunta en cualquier stand y el medio stand, como lo dijo Nelson');
  await irA(page, T.tienda); await foto(page, 'b08-tienda');
  const tienda = await tarjeta(page, T.tienda);
  ok(tienda.includes('Habla con la dueña de la tienda') && tienda.includes('Un regalo.') && tienda.includes('Una parte de la comisión, si salen ventas.')
    && tienda.includes('S/\u00a010\u00a0a\u00a020 al día') && tienda.includes('referenciales'), 'en una tienda: regalo, parte de la comisión o un pago diario, y precios referenciales');
  ok((await page.locator('#deck > .card:nth-of-type(9) .veces li').count()) === 4 && (await tarjeta(page, T.cuanto)).includes('No vayas dos días seguidos'), 'cada cuánto ir: las cuatro referencias del libro');

  /* Qué llevas, el sorteo y cómo hablar */
  const llevas = await tarjeta(page, T.llevas);
  ok(llevas.includes('Productos de exhibición, tarjetas de registro del sorteo y un lapicero.') && llevas.includes('Promociones, contratos y listas de precios.'), 'a la vista solo tres cosas; lo demás, guardado');
  ok((await page.locator('#deck > .card:nth-of-type(11) .frase b').allTextContents()).join('|') === 'Inscríbela en el sorteo|Saca la cita', 'el sorteo en dos partes');
  const reglas = await tarjeta(page, T.reglas);
  ok(reglas.includes('«¿Cuál es su nombre?»') && reglas.includes('«Su nombre me dijo…»') && reglas.includes('«¿Hoy mismo o mañana?»'), 'nunca digas y siempre di');
  ok((await page.locator('#deck > .card:nth-of-type(13) .necesita li').count()) === 6, 'la postura: seis claves');

  /* Los perfiles: llegan cerrados y se abren al tocarlos */
  await irA(page, T.perf1);
  ok(await page.locator('#deck .obj[open]').count() === 0, 'los perfiles llegan cerrados');
  await foto(page, 'c15-perfiles-cerrados');
  const p1 = page.locator('#deck > .card:nth-of-type(15) details');
  const p2 = page.locator('#deck > .card:nth-of-type(16) details');
  ok(await p1.count() === 4 && await p2.count() === 4, 'son ocho casos, en dos tarjetas');
  for (let k = 0; k < 4; k++) await p1.nth(k).locator('summary').click();
  ok(await page.locator('#deck > .card:nth-of-type(15) details[open]').count() === 4 && (await tarjeta(page, T.perf1)).includes('la duda es un sí'), 'al tocarlos se abren');
  await irA(page, T.perf2);
  for (let k = 0; k < 4; k++) await p2.nth(k).locator('summary').click();
  const perf2 = await tarjeta(page, T.perf2);
  ok(perf2.includes('¿Cuántos son en casa?') && perf2.includes('Nunca precios exactos.') && perf2.includes('no manejamos los precios ni promociones')
    && perf2.includes('por WhatsApp no le puedo llevar el regalo'), 'el precio, el trabajo y el WhatsApp, con las palabras del libro');

  /* Práctica 1: el sorteo completo con don Carlos */
  await irA(page, T.pr1);
  ok(await page.locator('#picks-1 .opt').count() === 3 && (await page.locator('#picks-1 .opt .letra').allTextContents()).join('') === 'ABC', 'la práctica abre con 3 opciones, cada una con su letra');
  await elegir(page, 'picks-1', 'son ollas de acero');
  ok(await page.locator('#picks-1 .opt.is-mal').count() === 1 && (await texto(page, '#picks-1 .opt.is-mal .fb')).includes('No es por ahí'), 'vender en el módulo queda marcado y dice por qué');
  for (const trozo of ['inscribiendo gratis para el sorteo', 'Su número de celular es nueve', '¿es calle o avenida…?', 'No le vayan a llevar el premio al vecino',
                       'Alguna referencia para llegar', 'voy a llevarle un regalo de la compañía', '¿Mañana por la mañana o por la tarde?', '¿Como a las nueve o a las diez?',
                       '¿mañana estará su esposa en casa', 'Mañana le muestro todo con calma']) {
    await elegir(page, 'picks-1', trozo); await page.waitForTimeout(1500);
  }
  ok((await texto(page, '#picks-1 .fin h3')) === 'Cita en tu agenda' && (await texto(page, '#picks-1 .fin')).includes('Tuviste 1 tropiezo.'), 'termina en «Cita en tu agenda» y cuenta 1 tropiezo', await texto(page, '#picks-1 .fin'));
  ok(await page.locator('#chat-1 .msg.yo').count() === 10 && (await page.locator('#chat-1 .msg.ella').last().textContent()).includes('mañana a las nueve'),
    'la conversación tiene 10 momentos y don Carlos confirma la cita', await page.locator('#chat-1 .msg.yo').count());
  e = await estado(page);
  ok(e.tarjeta === T.pr1 && e.desfase === 0, 'la práctica no mueve la tarjeta de lado', e);
  await foto(page, 'd14-practica-1');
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
  await elegir(page, 'picks-2', 'estamos inscribiendo para un sorteo gratis'); await page.waitForTimeout(1500);
  ok((await texto(page, '#picks-2 .fin h3')) === 'Tres de tres' && (await texto(page, '#picks-2 .fin')).includes('Tuviste 1 tropiezo.'), 'la ronda termina en «Tres de tres» y cuenta el tropiezo');
  await page.click('#picks-2 .fin button'); await page.waitForTimeout(900);
  ok((await texto(page, '#chat-2 .msg.ella')).includes('Yo quiero trabajar'), 'la segunda vuelta trae los casos que faltaban', await texto(page, '#chat-2 .msg.ella'));
  await elegir(page, 'picks-2', 'Le tomo sus datos'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-2 .msg.ella').last().textContent()).includes('por WhatsApp'), 'y sigue con el del WhatsApp');

  /* Después del módulo */
  ok((await page.locator('#deck > .card:nth-of-type(18) .marcas dt').allTextContents()).join(' ') === '** * ? X', 'las marcas de potencial');
  await irA(page, T.confirma);
  ok(await page.locator('#deck > .card:nth-of-type(19) details').count() === 3 && await page.locator('#deck > .card:nth-of-type(19) details[open]').count() === 0, 'las tres llamadas llegan cerradas');
  await page.locator('#deck > .card:nth-of-type(19) details').first().locator('summary').click();
  ok((await tarjeta(page, T.confirma)).includes('¿es 323 o 326?'), 'confirmar sin confirmar, con la pregunta del número');
  ok((await tarjeta(page, T.contesta)).includes('«no contesta por ahora»') && (await tarjeta(page, T.contesta)).includes('Un visto no es un no.'), 'el seguimiento: «no contesta por ahora»');

  /* El reto: los pasos del próximo turno */
  await irA(page, T.reto); await foto(page, 'e21-reto');
  ok(await page.isHidden('#video-paso') && (await texto(page, '#reto-pide')) === 'Marca cada paso que cumplas.', 'sin video en la lección, el reto no pide verlo');
  const casillas = page.locator('#pasos-reto input');
  ok(await casillas.count() === 5 && (await texto(page, '#reto-estado')) === 'Llevas 0 de 5.', 'el reto tiene 5 pasos y empieza en 0');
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

  /* Ayuda memoria y fin */
  await irA(page, N);
  ok((await texto(page, '#sigue')) === 'Terminé la lección', 'en la última el botón dice «Terminé la lección»');
  const hoja = await texto(page, '.hoja');
  ok(hoja.includes('«¿Con quién coordino para estar aquí?»') && hoja.includes('S/\u00a010\u00a0a\u00a020 al día') && hoja.includes('«Su nombre me dijo…»') && hoja.includes('Marca ** * ? X'),
    'la ayuda memoria lleva dónde, el sorteo y el después');
  await page.click('#sigue'); await page.waitForTimeout(900);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'al terminar aparece «Lección completada» y el botón queda así');
  ok(await page.getAttribute('#listo a[data-volver]', 'href') === '/asesores/#entrenamientos&leccion=' + LECCION && (await texto(page, '#listo a[data-volver]')) === 'Volver a Entrenamientos',
    'y ofrece «Volver a Entrenamientos»');
  ok((await texto(page, '#siguiente')) === 'Sigue con la siguiente lección de «Consigue citas».', 'sin sesión no nombra la siguiente lección', await texto(page, '#siguiente'));
  ok(P.llamadas.length === 0, 'sin sesión, terminar no le habla a la plataforma', P.llamadas);
  await foto(page, 'f22-terminada');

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

  /* ---------- Asesora con sesión: la marca vista al abrir y completada al terminar ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora'}));
  await page.waitForTimeout(400);
  ok(rpcs('ent_progreso_marcar').length === 1 && JSON.stringify(rpcs('ent_progreso_marcar')[0].b) === JSON.stringify({p_token: 'tok-ase', p_leccion: LECCION, p_estado: 'visto'}),
    'al abrirla, la marca vista en la plataforma', rpcs('ent_progreso_marcar'));
  ok(rpcs('ent_datos').length === 1 && rpcs('ent_datos')[0].b.p_token === 'tok-ase', 'y busca el video de la lección con su sesión');
  ok(await page.isHidden('#video-paso'), 'la lección sin video: el reto no lo pide (el video de otra lección no cuenta)');
  ok((await texto(page, '#siguiente')) === 'La siguiente lección de «Consigue citas» es «El Facebook».', 'dice cuál es la siguiente lección, en el orden de la plataforma', await texto(page, '#siguiente'));
  await irA(page, N);
  await page.click('#sigue'); await page.waitForTimeout(800);
  const fin = rpcs('ent_progreso_marcar').map(c => c.b.p_estado);
  ok(fin.join(',') === 'visto,completado', '«Terminé la lección» la marca completada en la plataforma', fin);
  await ctx.close();

  /* La oficina la ve igual, sin llevar avance */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina'}));
  ok((await texto(page, '#siguiente')) === 'La siguiente lección de «Consigue citas» es «El Facebook».' && rpcs('ent_progreso_marcar').length === 0,
    'la oficina la ve con la siguiente lección y no lleva avance', await texto(page, '#siguiente'));
  await ctx.close();

  /* La terminó antes (en este u otro teléfono): la plataforma lo dice y la lección lo muestra */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {completada: true}}));
  await irA(page, N);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'si la plataforma ya la tiene completada, la lección también');
  await ctx.close();

  /* ---------- El video que la oficina sube a la lección sale en el reto ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'e1', tipo: 'enlace', url: URL_LECCION, activo: true},
    {id: 'v0', tipo: 'video', ruta: 'm3/oculto.mp4', activo: false},
    {id: 'v1', tipo: 'video', titulo: 'Un turno de módulo', ruta: 'm3/video-reto.mp4', portada: 'm3/portada.jpg', content_type: 'video/mp4', activo: true}]}}));
  await irA(page, T.reto);
  ok(await page.isVisible('#video-paso') && (await texto(page, '#video-paso h3')) === 'Mira este video ahora', 'con un video en la lección, el reto dice «Mira este video ahora»');
  const vid = await page.evaluate(() => { const v = document.querySelector('#video video'); return v && {src: v.getAttribute('src'), poster: v.getAttribute('poster')}; });
  ok(vid && vid.src === SB + '/storage/v1/object/public/entrenamientos/m3/video-reto.mp4' && vid.poster === SB + '/storage/v1/object/public/entrenamientos/m3/portada.jpg',
    'es el primer video visible, subido como archivo: se ve ahí mismo, con su portada', vid);
  ok((await texto(page, '#reto-pide')) === CON_VIDEO, 'y la indicación pasa a «Después de ver el video, marca cada paso…»', await texto(page, '#reto-pide'));
  ok(await page.evaluate(() => { const c = document.getElementById('c-reto'); return c.scrollWidth <= c.clientWidth; }), 'el video no saca nada de lado');
  await foto(page, 'e21-reto-con-video');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [{id: 'v2', tipo: 'video', url: 'https://www.youtube.com/watch?v=ddddddddddd', activo: true}]}}));
  await irA(page, T.reto);
  const ifr = await page.evaluate(() => { const f = document.querySelector('#video iframe'); return f && {src: f.getAttribute('src'), clase: f.parentNode.className}; });
  ok(ifr && ifr.src === 'https://www.youtube-nocookie.com/embed/ddddddddddd?rel=0&playsinline=1' && /\bancho\b/.test(ifr.clase), 'un video de YouTube se ve ahí mismo, a lo ancho', ifr);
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
  ok(await cuenta(page) === 'Tarjeta ' + T.reto + ' de ' + N && await page.isHidden('#video-paso') && (await texto(page, '#reto-estado')) === 'Llevas 1 de 5.', 'si la plataforma no responde, la lección y el reto siguen');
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
  await irA(page, T.ferias); await foto(page, 'z-320-ferias');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 390, height: 800}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark'}));
  await foto(page, 'g01-oscuro-portada');
  await irA(page, T.reglas); await foto(page, 'g12-oscuro-reglas');
  await irA(page, T.reto); await page.locator('#pasos-reto label').nth(0).click(); await foto(page, 'g21-oscuro-reto');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 1280, height: 720}, deviceScaleFactor: 1, colorScheme: 'light'}));
  for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(750); }
  ok(await cuenta(page) === 'Tarjeta 5 de ' + N, 'en pantalla ancha las flechas del teclado pasan las tarjetas', await cuenta(page));
  await foto(page, 'h01-ancho-mercados');
  await page.setViewportSize({width: 900, height: 700}); await page.waitForTimeout(500);
  e = await estado(page);
  ok(e.tarjeta === 5 && e.desfase === 0, 'al cambiar el tamaño de la ventana sigue en su tarjeta', e);
  await ctx.close();

  await P.terminar();
})().catch(err => { console.error('ERROR DE LA PRUEBA', err); process.exit(1); });

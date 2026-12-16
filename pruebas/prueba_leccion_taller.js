// Pruebas de la lección en tarjetas «Taller de cocina» (public/lecciones/taller-de-cocina/) en un celular: Chromium
// real, el sitio servido desde public/ y Supabase simulado (lo común está en leccion_comun.js). Recorre la lección como
// una asesora (pasar de lado, para qué es, la meta, dónde, cuándo, a quién y cómo invitar, qué necesitas, la receta, el
// taller en orden, los videos, las promociones, la degustación, el cierre, las prácticas, el reto y la ayuda memoria) y
// su conexión con la plataforma: con la sesión de /asesores/ la marca vista y completada, dice cuál es la siguiente
// lección, muestra la receta (su video y su archivo) y la flecha vuelve.
// Correr: node pruebas/prueba_leccion_taller.js [carpeta_capturas]   (necesita playwright; si está global:
//         NODE_PATH=$(npm root -g) node pruebas/prueba_leccion_taller.js)
const {prueba, TALLER} = require('./leccion_comun');
const P = prueba('taller-de-cocina', TALLER);
const {ok, abrir, cuenta, siguiente, foto, estado, irA, arribaDe, elegir, dedo, rpcs, SB} = P;
const LECCION = TALLER;
const N = 28;
const T = {portada: 1, para: 2, siembra: 3, meta: 4, casa: 5, lugares: 6, fecha: 7, fijo: 8, momentos: 9, cuantos: 10, quien: 11,
  como: 12, dices: 13, pr1: 14, necesitas: 15, falta: 16, receta: 17, orden: 18, inicio: 19, cocinar: 20, videos: 21, promos: 22,
  degusta: 23, final: 24, pr2: 25, acompana: 26, reto: 27, hoja: 28};
const BASE = SB + '/storage/v1/object/public/entrenamientos/';
const SIGUIENTE = 'La siguiente lección de «Haz la presentación» es «El service (taller de cocina)».';
const AVISO_SIN_SESION = 'Mira la receta y su video desde Entrenamientos, en la lección «La presentación grupal (taller de cocina)».';

const guardado = page => page.evaluate(() => JSON.parse(localStorage.getItem('leccion-taller-v1') || '{}'));
const texto = (page, sel) => page.textContent(sel);
const tarjeta = (page, n) => page.textContent('#deck > .card:nth-of-type(' + n + ')');
const en = (n, sel) => '#deck > .card:nth-of-type(' + n + ') ' + sel;
const lista = (page, n, sel) => page.locator(en(n, sel)).allTextContents();

(async () => {
  const browser = await P.iniciar();
  const {SITIO, URL_LECCION, celular} = P;
  let ctx, page, e;

  /* ---------- Sin sesión, en un celular chico (360 x 640): la lección entera ---------- */
  ({ctx, page} = await abrir(browser, celular));
  const cdp = await ctx.newCDPSession(page);
  ok(await page.evaluate(() => document.fonts.check('800 20px Montserrat') && document.fonts.check('400 18px "Source Sans 3"')), 'las letras de la lección cargan desde el propio sitio');
  ok(await page.title() === 'Taller de cocina · Entrenamientos' && (await texto(page, '.top-name')) === 'Taller de cocina', 'se llama «Taller de cocina»');
  ok(await cuenta(page) === 'Tarjeta 1 de ' + N, 'empieza en la tarjeta 1 de ' + N, await cuenta(page));
  ok(await page.locator('.card').count() === N && (await texto(page, '#n-tarjetas')) === String(N), 'son ' + N + ' tarjetas y la portada lo dice');
  ok(await page.isHidden('#atras') && (await texto(page, '#sigue')) === 'Empezar', 'en la portada no hay «Atrás» y el botón dice «Empezar»');
  const portada = await texto(page, '.card.inicio');
  ok(portada.includes('Módulo 4 · Haz la presentación') && portada.includes('Cómo hacer la presentación en grupo.') && portada.includes('Pasa con el dedo o toca «Empezar».')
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
  await irA(page, T.fecha);
  await dedo(cdp, 0, -300, 10); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === T.fecha && e.desfase === 0 && e.bajado === 0, 'bajar con el dedo en una tarjeta corta no mueve nada ni cambia de tarjeta', e);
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

  /* Las que enseñan caben en una sola pantalla (las prácticas, el reto y la ayuda memoria se bajan dentro) */
  for (let n = 1; n <= N; n++) {
    if ([T.pr1, T.pr2, T.reto, T.hoja].includes(n)) continue;
    await irA(page, n);
    e = await estado(page);
    ok(e.largo <= e.alto, 'la tarjeta ' + n + ' cabe en una pantalla', e);
  }

  /* La idea y la meta */
  const para = await lista(page, T.para, '.pasos li');
  ok(para.length === 3 && para[0] === '1Conseguir clientes.' && para[1] === '2Conseguir afiliados.' && para[2] === '3Y sobre todo, practicar la presentación.', 'para qué: clientes, afiliados y, sobre todo, practicar', para);
  const siembra = await tarjeta(page, T.siembra);
  ok(siembra.includes('Si lo haces seguido, estás sembrando.') && siembra.includes('Cuando haya una oportunidad, te va a buscar a ti.') && siembra.includes('Mientras más talleres hagas,'),
    'siempre estás sembrando: la gente sabe que estás en Rena Ware');
  const meta = (await lista(page, T.meta, '.costos p')).map(t => t.replace(/\s+/g, ' '));
  ok(meta.join('|') === 'Por lo menos2 talleres al mes|Si puedes1 por semana' && (await tarjeta(page, T.meta)).includes('seas tú quien hace los talleres de cocina'), 'la meta: 2 al mes; si puedes, 1 por semana', meta);

  /* Dónde y cuándo */
  ok((await lista(page, T.casa, '.chips li')).join('|') === 'La sala|La cochera, con sillas|La cocina' && (await tarjeta(page, T.casa)).includes('No te preocupes de que tu casa esté perfecta.'),
    'tu casa es el mejor lugar: la sala, la cochera o la cocina, sin que esté perfecta');
  const lugares = await lista(page, T.lugares, '.pasos li');
  ok(lugares.length === 3 && lugares[0].includes('La casa de un cliente') && lugares[1].includes('La oficina') && lugares[2].includes('Un espacio alquilado'), 'otros lugares: casa de un cliente, oficina, espacio alquilado', lugares);
  const fecha = await tarjeta(page, T.fecha);
  ok((await texto(page, '#h-fecha')) === 'Tú pones la fecha' && fecha.includes('encuentro de promoción') && fecha.includes('4 o 5 de la tarde') && fecha.includes('Sábado o entre semana')
    && fecha.includes('También puede ser en la mañana.'), 'tú pones la fecha: 4 o 5 de la tarde, sábado o entre semana');
  const fijo = await lista(page, T.fijo, '.say');
  ok(fijo[0] === 'Todos los viernes a las 5 de la tarde hago mi taller de cocina en mi casa.' && (await tarjeta(page, T.fijo)).includes('Empieza por uno,'), 'tu día fijo, con el ejemplo de Nelson', fijo);
  const momentos = await lista(page, T.momentos, '.pasos li');
  ok(momentos.length === 2 && momentos[0].includes('Cuando recibes tus productos') && momentos[1].includes('Cuando a un cliente le llega su promoción')
    && (await texto(page, en(T.momentos, '.say'))).startsWith('Quiero visitarte para enseñarte cómo usarlo.'), 'dos buenos momentos: tus productos y la promoción de un cliente');

  /* A quién y cómo invitar */
  ok(await page.locator(en(T.cuantos, '.puntos i')).count() === 25 && await page.locator(en(T.cuantos, '.puntos i.va')).count() === 5
    && (await tarjeta(page, T.cuantos)).includes('para que lleguen 4 o 5, invita unas 5 veces más'), 'invita a 20 o 25: de 25, llegan unos 5');
  ok((await lista(page, T.quien, '.chips li')).join('|') === 'Familiares|Amistades|Vecinos|Compañeros de trabajo|Clientes|Prospectos|Comerciantes de la zona|Tu equipo', 'a quién invitar');
  const como = await lista(page, T.como, '.pasos li');
  ok((await texto(page, '#h-como')) === 'De 1 a 3 días antes' && como.length === 4 && como[0].includes('Llama') && como[2].includes('Por WhatsApp') && como[3].includes('En tus redes'),
    'de 1 a 3 días antes: llamada, visita, WhatsApp y redes', como);
  const dices = await texto(page, en(T.dices, '.say'));
  ok(dices.includes('taller de cocina en mi casa') && dices.includes('regalos') && dices.includes('gratis y sin compromiso') && dices.includes('mañana viernes a las 4 de la tarde')
    && dices.includes('trae invitados') && (await tarjeta(page, T.dices)).includes('no le preguntes cuándo puede'), 'la invitación, con las palabras de Nelson');

  /* Práctica 1: invitar a Gladys */
  await irA(page, T.pr1);
  ok(await page.locator('#picks-1 .opt').count() === 3 && (await page.locator('#picks-1 .opt .letra').allTextContents()).join('') === 'ABC', 'la práctica abre con 3 opciones, cada una con su letra');
  await elegir(page, 'picks-1', 'ofrecerte unas ollas');
  ok(await page.locator('#picks-1 .opt.is-mal').count() === 1 && (await texto(page, '#picks-1 .opt.is-mal .fb')).includes('No es por ahí'), 'invitar a comprar queda marcado y dice por qué');
  for (const trozo of ['estoy haciendo un taller de cocina en mi casa', 'Es gratis y sin compromiso, Gladys', 'Mañana viernes a las 4', 'Trae a quien quieras', 'Te mando la invitación por WhatsApp']) {
    await elegir(page, 'picks-1', trozo); await page.waitForTimeout(1500);
  }
  ok((await texto(page, '#picks-1 .fin h3')) === 'Gladys, invitada' && (await texto(page, '#picks-1 .fin')).includes('Tuviste 1 tropiezo.') && await page.locator('#chat-1 .msg.yo').count() === 5,
    'termina en «Gladys, invitada», con 5 respuestas tuyas y 1 tropiezo', await texto(page, '#picks-1 .fin'));
  e = await estado(page);
  ok(e.tarjeta === T.pr1 && e.desfase === 0, 'la práctica no mueve la tarjeta de lado', e);
  await foto(page, 'b14-practica-1');
  await page.click('#picks-1 .fin button'); await page.waitForTimeout(900);
  ok(await page.locator('#chat-1 .msg').count() === 1 && await page.locator('#picks-1 .opt').count() === 3, '«Practicar otra vez» la reinicia');

  /* Qué necesitas y qué preparas */
  const necesitas = await lista(page, T.necesitas, '.necesita li');
  ok(necesitas.join('|') === 'El flyer de la invitación.|Los regalitos.|La cocina.|El utensilio de 1,5 litros.|Una laptop, un celular o un televisor para los videos.', 'qué necesitas', necesitas);
  const falta = await tarjeta(page, T.falta);
  ok(falta.includes('Te damos el flyer y los regalitos.') && falta.includes('Te prestamos la cocina y el utensilio de 1,5 litros.') && falta.includes('Tú pones la fecha e invitas:'), 'si te falta algo, te lo damos o prestamos');
  await irA(page, T.receta); await foto(page, 'c17-receta-sin-sesion');
  ok((await texto(page, '#h-receta')) === 'Volteado de piña' && (await tarjeta(page, T.receta)).includes('Se cocina unos 35 minutos.') && (await tarjeta(page, T.receta)).includes('No tiene que salir perfecto:'),
    'qué preparas: volteado de piña, unos 35 minutos, sin que salga perfecto');
  ok(await page.isHidden('#receta-video-paso') && await page.isHidden('#receta-btn') && (await texto(page, '#receta-aviso')) === AVISO_SIN_SESION, 'sin sesión, dice dónde ver la receta y su video');

  /* El taller, en orden */
  const orden = await page.locator(en(T.orden, '.orden .n')).allTextContents();
  const grupo = await page.locator(en(T.orden, '.orden li.grupo li')).allTextContents();
  ok(orden.join('') === '123456789' && (await texto(page, en(T.orden, '.grupo-t'))) === 'Mientras se cocina, unos 35 minutos:' && grupo.join('|') === '5El filtro|6Las ollas|7Las promociones',
    'el taller en nueve pasos; filtro, ollas y promociones mientras se cocina', grupo);
  await irA(page, T.orden); await foto(page, 'd18-el-taller-en-orden');
  const inicio = await lista(page, T.inicio, '.pasos li');
  ok(inicio.length === 3 && inicio[0].includes('Bienvenida:') && inicio[1].includes('La cocina:') && inicio[2].includes('El extractor:'), 'del 1 al 3: bienvenida, cocina y extractor', inicio);
  const cocinar = await lista(page, T.cocinar, '.pasos li');
  ok(cocinar.length === 3 && cocinar[0].startsWith('4') && cocinar[1].includes('microplásticos') && cocinar[2].includes('Las ollas:'), 'del 4 al 6: a cocinar, el filtro y las ollas', cocinar);
  const videos = await page.$$eval('#deck > .card:nth-of-type(' + T.videos + ') .videos a', as => as.map(a => ({t: a.firstChild.textContent, href: a.href, target: a.target})));
  ok(videos.map(v => v.t).join('|') === 'La cocina|El extractor|El filtro|Las ollas'
    && videos.map(v => v.href.replace('https://ollasarequipa.com/videos/', '')).join('|') === 'cocina-de-induccion-ic-450|nutrex-press-elite|filtro-de-agua-aqua-nano-ctu-500|juego-gourmet-17-piezas'
    && videos.every(v => v.target === '_blank'), 'los cuatro videos del taller, en la web del equipo y aparte', videos);
  const promos = await lista(page, T.promos, '.pasos li');
  ok(promos.length === 4 && promos[0].includes('precio regular') && promos[1].includes('promoción del Gourmet con filtro') && promos[2].includes('con la inicial completa o una separación')
    && promos[3].includes('las demás promociones') && (await tarjeta(page, T.promos)).includes('la separación es hoy'), 'las promociones: regular, Gourmet con filtro, el regalo de hoy y las demás', promos);
  const degusta = await lista(page, T.degusta, '.pasos li');
  ok(degusta.length === 3 && degusta[0].includes('Sirve el queque') && degusta[2].includes('una separación'), 'la degustación', degusta);
  const final = await tarjeta(page, T.final);
  ok(final.includes('Los regalos te los damos nosotros.') && final.includes('quédate con quien se interesó y no pudo separar')
    && (await lista(page, T.final, '.necesita li')).length === 3, 'el sorteo y el cierre: unirse a Rena Ware');

  /* Práctica 2: en la degustación, tres personas por vuelta */
  await irA(page, T.pr2);
  ok((await texto(page, '#chat-2 .msg.ella')).includes('hoy no tengo para la inicial'), 'la ronda empieza con la señora sin inicial');
  await elegir(page, 'picks-2', 'Cuando tengas la inicial');
  await elegir(page, 'picks-2', 'hoy puedes dejar una separación');
  ok((await texto(page, '#picks-2 .espera')) === 'Ahora te habla un señor…', 'avisa quién habla después', await texto(page, '#picks-2 .espera'));
  await page.waitForTimeout(1500);
  await elegir(page, 'picks-2', '¿Qué duda tiene?'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-2 .msg.ella').last().textContent()).includes('para mí es mucho'), 'la tercera persona dice que es mucho');
  await elegir(page, 'picks-2', 'uniéndote a Rena Ware'); await page.waitForTimeout(1500);
  ok((await texto(page, '#picks-2 .fin h3')) === 'Tres de tres' && (await texto(page, '#picks-2 .fin')).includes('Tuviste 1 tropiezo.'), 'la ronda termina en «Tres de tres» y cuenta el tropiezo');
  await foto(page, 'e25-practica-2');
  await page.click('#picks-2 .fin button'); await page.waitForTimeout(900);
  ok((await texto(page, '#chat-2 .msg.ella')).includes('cómo hiciste para tener todos estos productos'), 'la segunda vuelta trae el caso que faltaba', await texto(page, '#chat-2 .msg.ella'));

  /* Te acompañamos y el reto */
  const acompana = await lista(page, T.acompana, '.pasos li');
  ok(acompana.length === 3 && acompana[1].includes('a tu lado') && (await tarjeta(page, T.acompana)).includes('Al inicio nos encargamos del resto:'), 'si es tu primer taller, te acompañamos', acompana);
  await irA(page, T.reto); await foto(page, 'f27-reto');
  ok((await texto(page, '#h-reto')) === 'Pon la fecha de tu taller' && await page.locator('#c-reto video, #c-reto iframe, #video-paso').count() === 0, 'el reto: pon la fecha de tu taller (sin video)');
  const pasosReto = await page.locator('#pasos-reto span').allTextContents();
  ok(pasosReto.length === 5 && pasosReto[0] === 'Puse día, hora y lugar a mi taller.' && pasosReto[4] === 'Hice mi taller.' && (await texto(page, '#reto-estado')) === 'Llevas 0 de 5.', 'cinco pasos', pasosReto);
  await page.locator('#pasos-reto label').nth(0).click();
  await page.locator('#pasos-reto label').nth(2).click();
  ok((await texto(page, '#reto-estado')) === 'Llevas 2 de 5.' && await page.locator('#pasos-reto label.on').count() === 2, 'al tocar un paso se marca y cuenta');
  let g = await guardado(page);
  ok(JSON.stringify(g.pasos) === JSON.stringify([true, false, true, false, false]), 'los pasos marcados quedan en el teléfono', g);
  await page.locator('#pasos-reto label').nth(2).click();
  ok((await texto(page, '#reto-estado')) === 'Llevas 1 de 5.', 'tocar otra vez lo desmarca');
  for (const k of [1, 2, 3, 4]) await page.locator('#pasos-reto label').nth(k).click();
  ok((await texto(page, '#reto-estado')) === 'Reto cumplido: 5 de 5. Ahora pon la fecha del siguiente.', 'con los cinco, reto cumplido', await texto(page, '#reto-estado'));

  /* Ayuda memoria y fin */
  await irA(page, N);
  ok((await texto(page, '#sigue')) === 'Terminé la lección', 'en la última el botón dice «Terminé la lección»');
  const hoja = await texto(page, '.hoja');
  ok(hoja.includes('Por lo menos 2 talleres al mes') && hoja.includes('A 20 o 25 personas, de 1 a 3 días antes') && hoja.includes('utensilio de 1,5 litros')
    && await page.locator('.hoja ol li').count() === 9 && hoja.includes('unirse a Rena Ware'), 'la ayuda memoria lleva la meta, la invitación, lo que llevas y el taller en orden');
  await page.click('#sigue'); await page.waitForTimeout(900);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'al terminar aparece «Lección completada» y el botón queda así');
  ok((await texto(page, '#siguiente')) === 'Sigue con la siguiente lección de «Haz la presentación».', 'sin sesión no nombra la siguiente lección', await texto(page, '#siguiente'));
  ok(P.llamadas.length === 0, 'sin sesión, terminar no le habla a la plataforma', P.llamadas);
  await foto(page, 'g28-terminada');

  const fuera = await P.desbordes(page);
  ok(fuera.length === 0, 'ninguna tarjeta se sale de lado', fuera);

  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  ok((await texto(page, '#reto-estado')).startsWith('Reto cumplido') && await page.locator('#pasos-reto input:checked').count() === 5, 'los pasos marcados vuelven al recargar');
  await irA(page, N);
  ok(await page.isDisabled('#sigue'), 'la lección sigue completada al recargar');
  await page.click('.salir'); await page.waitForTimeout(600);
  ok(page.url() === SITIO + '/asesores/#entrenamientos&leccion=' + LECCION, 'la flecha, sin haber llegado de Entrenamientos, la abre en esta lección', page.url());
  await ctx.close();

  /* ---------- Asesora con sesión: vista al abrir, la siguiente lección, la receta todavía no y completada ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora'}));
  await page.waitForTimeout(400);
  ok(rpcs('ent_progreso_marcar').length === 1 && JSON.stringify(rpcs('ent_progreso_marcar')[0].b) === JSON.stringify({p_token: 'tok-ase', p_leccion: LECCION, p_estado: 'visto'}),
    'al abrirla, la marca vista en la plataforma', rpcs('ent_progreso_marcar'));
  ok(rpcs('ent_datos').length === 1 && rpcs('ent_datos')[0].b.p_token === 'tok-ase', 'y busca la receta de la lección con su sesión');
  ok(await page.isHidden('#receta-video-paso') && await page.isHidden('#receta-btn') && (await texto(page, '#receta-aviso')) === 'La receta y su video: muy pronto aquí.',
    'si la lección todavía no tiene la receta, lo dice (el video y la guía de «La presentación en casa» no cuentan)');
  ok((await texto(page, '#siguiente')) === SIGUIENTE, 'dice cuál es la siguiente lección, en el orden de la plataforma', await texto(page, '#siguiente'));
  await irA(page, N);
  await page.click('#sigue'); await page.waitForTimeout(800);
  ok(rpcs('ent_progreso_marcar').map(c => c.b.p_estado).join(',') === 'visto,completado', '«Terminé la lección» la marca completada en la plataforma');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina'}));
  ok((await texto(page, '#siguiente')) === SIGUIENTE && rpcs('ent_progreso_marcar').length === 0, 'la oficina la ve con la siguiente lección y no lleva avance', await texto(page, '#siguiente'));
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina', esc: {tallerOculto: true}}));
  ok((await texto(page, '#siguiente')) === SIGUIENTE, 'oculta, la oficina igual la ve en su módulo');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {completada: true}}));
  await irA(page, N);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'si la plataforma ya la tiene completada, la lección también');
  await ctx.close();

  /* ---------- La receta que la oficina sube a la lección: su video y su archivo ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'e1', tipo: 'enlace', url: URL_LECCION, activo: true},
    {id: 'v0', tipo: 'video', ruta: 'm4/oculto.mp4', activo: false},
    {id: 'v1', tipo: 'video', titulo: 'Volteado de piña', ruta: 'm4/volteado.mp4', portada: 'm4/portada.jpg', content_type: 'video/mp4', activo: true},
    {id: 'g0', tipo: 'guia', ruta: 'm4/borrador.pdf', activo: false},
    {id: 'g1', tipo: 'guia', titulo: 'Receta', ruta: 'm4/receta.pdf', archivo: 'Volteado de piña.pdf', activo: true}]}}));
  await irA(page, T.receta);
  const vid = await page.evaluate(() => { const v = document.querySelector('#receta-video video'); return v && {src: v.getAttribute('src'), poster: v.getAttribute('poster')}; });
  ok(await page.isVisible('#receta-video-paso') && vid && vid.src === BASE + 'm4/volteado.mp4' && vid.poster === BASE + 'm4/portada.jpg', 'el video de la receta se ve ahí mismo, con su portada (el oculto no cuenta)', vid);
  ok(await page.isVisible('#receta-btn') && await page.getAttribute('#receta-btn', 'href') === BASE + 'm4/receta.pdf' && await page.getAttribute('#receta-btn', 'target') === '_blank'
    && await page.isHidden('#receta-aviso'), '«Ver la receta» abre su archivo aparte (el oculto no cuenta)');
  ok(await page.evaluate(() => { const c = document.querySelectorAll('#deck .card')[16]; return c.scrollWidth <= c.clientWidth; }), 'el video no saca nada de lado');
  await foto(page, 'c17-receta-con-video');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'v2', tipo: 'video', url: 'https://www.youtube.com/watch?v=ddddddddddd', activo: true},
    {id: 'g2', tipo: 'guia', url: 'https://drive.google.com/file/d/receta/view', activo: true}]}}));
  await irA(page, T.receta);
  const ifr = await page.evaluate(() => { const f = document.querySelector('#receta-video iframe'); return f && {src: f.getAttribute('src'), clase: f.parentNode.className}; });
  ok(ifr && ifr.src === 'https://www.youtube-nocookie.com/embed/ddddddddddd?rel=0&playsinline=1' && /\bancho\b/.test(ifr.clase), 'un video de YouTube se ve ahí mismo, a lo ancho', ifr);
  ok(await page.getAttribute('#receta-btn', 'href') === 'https://drive.google.com/file/d/receta/view', 'una receta por enlace se abre aparte');
  await ctx.close();

  const ocultos = [{id: 'v0', tipo: 'video', ruta: 'm4/volteado.mp4', activo: false}, {id: 'g0', tipo: 'guia', ruta: 'm4/receta.pdf', activo: false}];
  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina', esc: {recursos: ocultos}}));
  await irA(page, T.receta);
  ok(await page.isVisible('#receta-video-paso') && await page.isVisible('#receta-btn') && (await texto(page, '#receta-aviso')) === 'Oculto: las asesoras aún no lo ven.',
    'la oficina ve la receta oculta, con el aviso de que está oculta');
  await ctx.close();
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: ocultos}}));
  await irA(page, T.receta);
  ok(await page.isHidden('#receta-video-paso') && await page.isHidden('#receta-btn') && (await texto(page, '#receta-aviso')) === 'La receta y su video: muy pronto aquí.', 'a una asesora la receta oculta no le sale');
  await ctx.close();

  /* Si la plataforma no responde, la lección funciona igual */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {falla: true}}));
  await siguiente(page);
  await irA(page, T.reto);
  await page.locator('#pasos-reto label').nth(0).click();
  ok(await cuenta(page) === 'Tarjeta ' + T.reto + ' de ' + N && (await texto(page, '#reto-estado')) === 'Llevas 1 de 5.' && (await texto(page, '#receta-aviso')) === AVISO_SIN_SESION,
    'si la plataforma no responde, la lección y el reto siguen');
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
  await irA(page, T.cuantos); await foto(page, 'z-320-invita');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 390, height: 800}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark'}));
  await foto(page, 'h01-oscuro-portada');
  for (const [n, nombre] of [[T.cuantos, 'h10-oscuro-invita'], [T.quien, 'h11-oscuro-a-quien'], [T.orden, 'h18-oscuro-en-orden'], [T.videos, 'h21-oscuro-videos']]) {
    await irA(page, n); await foto(page, nombre);
  }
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

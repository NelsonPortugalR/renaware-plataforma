// Pruebas de la lección en tarjetas «La frase de oro» (public/lecciones/frase-de-oro/) en un celular: Chromium real,
// el sitio servido desde public/ y Supabase simulado (lo común está en leccion_comun.js). Recorre la lección como una
// asesora (pasar de lado, los lugares, la frase, las 4 respuestas, el cierre, las prácticas, el mensaje para
// WhatsApp, la cuenta del día y la ayuda memoria) y su conexión con la plataforma: con la sesión de /asesores/ la
// marca vista y completada, dice cuál es la siguiente lección, muestra el video del reto y la flecha vuelve.
// Correr: node pruebas/prueba_leccion_frase.js [carpeta_capturas]   (necesita playwright; si está global:
//         NODE_PATH=$(npm root -g) node pruebas/prueba_leccion_frase.js)
const {prueba, FRASE} = require('./leccion_comun');
const P = prueba('frase-de-oro', FRASE);
const {ok, abrir, cuenta, siguiente, foto, estado, irA, arribaDe, elegir, dedo, rpcs, SB} = P;
const LECCION = FRASE;
const N = 17;
const T = {portada: 1, idea: 2, donde: 3, frase: 4, voz: 5, conversa: 6, porque: 7, kit: 8, resp: 9, cierre: 10, final: 11, veces: 12, pr1: 13, pr2: 14, numero: 15, reto: 16, hoja: 17};
const CON_VIDEO = 'Después de ver el video, sal y dila. Cada vez que la digas, toca «La dije».';
const MENSAJE = 'Hola, te saluda [tu nombre]. Nos conocimos en [el lugar] y conversamos sobre Rena Ware. Quedamos en coordinar esta semana: ¿cómo está tu tiempo el viernes o de pronto el sábado?';

const guardado = page => page.evaluate(() => JSON.parse(localStorage.getItem('leccion-frase-v1') || '{}'));
const hoyLima = () => new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Lima'}).format(new Date());
const texto = (page, sel) => page.textContent(sel);

(async () => {
  const browser = await P.iniciar();
  const {SITIO, URL_LECCION, celular} = P;
  let ctx, page, e;

  /* ---------- Sin sesión, en un celular chico (360 x 640): la lección entera ---------- */
  ({ctx, page} = await abrir(browser, celular));
  const cdp = await ctx.newCDPSession(page);
  ok(await page.evaluate(() => document.fonts.check('800 20px Montserrat') && document.fonts.check('400 18px "Source Sans 3"')), 'las letras de la lección cargan desde el propio sitio');
  ok(await page.title() === 'La frase de oro · Entrenamientos' && (await texto(page, '.top-name')) === 'La frase de oro', 'se llama «La frase de oro»');
  ok(await cuenta(page) === 'Tarjeta 1 de ' + N, 'empieza en la tarjeta 1 de ' + N, await cuenta(page));
  ok(await page.locator('.card').count() === N && (await texto(page, '#n-tarjetas')) === String(N), 'son ' + N + ' tarjetas y la portada lo dice');
  ok(await page.isHidden('#atras') && (await texto(page, '#sigue')) === 'Empezar', 'en la portada no hay «Atrás» y el botón dice «Empezar»');
  const portada = await texto(page, '.card.inicio');
  ok(portada.includes('Consigue citas') && !portada.includes('Módulo 3') && portada.includes('Cómo conseguir clientes en el día a día.') && portada.includes('Pasa con el dedo o toca «Empezar».')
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
  await irA(page, T.frase);
  await dedo(cdp, 0, -300, 10); await page.waitForTimeout(1200);
  e = await estado(page);
  ok(e.tarjeta === T.frase && e.desfase === 0 && e.bajado === 0, 'bajar con el dedo en una tarjeta corta no mueve nada ni cambia de tarjeta', e);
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
  for (const n of [T.portada, T.idea, T.donde, T.frase, T.voz, T.conversa, T.porque, T.kit, T.cierre, T.final, T.veces]) {
    await irA(page, n);
    e = await estado(page);
    ok(e.largo <= e.alto, 'la tarjeta ' + n + ' cabe en una pantalla', e);
  }

  /* La idea y dónde decirla */
  await irA(page, T.idea);
  ok((await texto(page, '#h-idea')) === 'Donde vayas, dila.' && (await page.textContent('.card:nth-child(' + T.idea + ')')).includes('En el círculo de influencia te sientas a llamar.'),
    'la idea: donde vayas, dila; y la diferencia con el círculo de influencia');
  await irA(page, T.donde);
  await page.waitForTimeout(3000);
  const lugares = await page.evaluate(() => Array.from(document.querySelectorAll('#lluvia li')).map(li => ({t: li.textContent, o: getComputedStyle(li).opacity})));
  ok(lugares.length === 6 && lugares.every(x => x.o === '1'), 'los 6 lugares terminan todos a la vista', lugares.filter(x => x.o !== '1'));
  ok(lugares.map(x => x.t).join('|') === 'En el mercado|En la peluquería|En el colegio|En la iglesia|En la clínica|Donde vayas', 'son los lugares de Nelson, en su orden', lugares.map(x => x.t));
  await foto(page, 'b03-donde');

  /* La frase, y decirla en voz alta */
  await irA(page, T.frase); await foto(page, 'c04-frase');
  ok((await page.locator('.frase b').allTextContents()).join('|') === 'Estoy trabajando en Rena Ware.|¿Has escuchado de Rena Ware?', 'la frase de oro es la de Nelson, en sus dos partes');
  await irA(page, T.voz);
  ok((await texto(page, '.card:nth-child(' + T.voz + ') .say')) === 'Estoy trabajando en Rena Ware. ¿Has escuchado de Rena Ware?', 'y de corrido, para decirla en voz alta');
  for (let i = 0; i < 3; i++) await page.click('#voz-btn');
  ok((await texto(page, '#voz-estado')).startsWith('Listo: 3 de 3') && await page.isDisabled('#voz-btn'), 'decirla en voz alta llega a 3 de 3', await texto(page, '#voz-estado'));

  /* Primero conversa: los tres caminos para llegar a la frase */
  await irA(page, T.conversa); await foto(page, 'c06-conversa');
  ok((await texto(page, '#h-conversa')) === 'Primero conversa' && (await texto(page, '.card:nth-child(' + T.conversa + ') .eyebrow')) === 'Paso 2 de 4 · Antes de la frase',
    'después de decirla en voz alta viene «Primero conversa», dentro del paso 2');
  ok((await texto(page, '.card:nth-child(' + T.conversa + ')')).includes('Según con quién hables'), 'el camino depende de con quién hablas');
  ok((await page.locator('.puentes b').allTextContents()).join('|') === 'Desde lo que estás haciendo|Pregunta primero: te van a preguntar|Que te vean con tus folletos',
    'los tres caminos, en su orden y con los mismos nombres que en el video');
  const ejemplos = await page.locator('.puentes small').allTextContents();
  ok(ejemplos[0].includes('como me enseñaron en mi trabajo') && ejemplos[1].includes('¿Siempre has trabajado de estilista?') && ejemplos[2].includes('¿Estás en Rena Ware?'),
    'cada camino con su ejemplo: el mercado, la peluquería y los folletos', ejemplos);
  ok((await texto(page, '.card:nth-child(' + T.conversa + ') .note')) === 'No la sueltes de golpe: dila cuando te pregunten por tu trabajo.' && !(await texto(page, '.puentes')).includes('Estoy trabajando en Rena Ware'),
    'no la sueltes de golpe: la frase va cuando te preguntan por tu trabajo');

  /* Por qué funciona y el kit */
  await irA(page, T.porque); await foto(page, 'c06-porque');
  const porque = await texto(page, '.card:nth-child(' + T.porque + ')');
  ok(porque.includes('más de 60 años en el Perú') && porque.includes('más de 3 millones de clientes') && porque.includes('Mientras más personas sepan que estás en Rena Ware, mejor.'),
    'los 60 años, los 3 millones de clientes y «mientras más personas sepan, mejor»');
  const necesita = await page.locator('.necesita li').allTextContents();
  ok(necesita.length === 4 && necesita[0] === 'Repuestos.' && necesita[1] === 'Ayuda para usar sus productos.' && necesita[2].includes('más pequeñas porque los hijos ya tienen su casa')
    && necesita[2].includes('más grandes porque la familia creció') && necesita[3] === 'El filtro de agua.', 'lo que necesitan los clientes, como lo contó Nelson', necesita);
  await irA(page, T.kit);
  ok((await texto(page, '.card:nth-child(' + T.kit + ') .msg.ella')).includes('¿Estás en Rena Ware?'), 'con el kit a la vista, te preguntan «¿Estás en Rena Ware?»');

  /* Las 4 respuestas: llegan cerradas y cada una se abre al tocarla */
  await irA(page, T.resp);
  ok((await page.locator('.obj .obj-q').allTextContents()).join('|') === '«Ya tengo»|«Son caras»|«Se me quema todo»|«No he escuchado»', 'son las 4 respuestas de Nelson, en su orden');
  ok(await page.locator('.obj[open]').count() === 0 && await page.isHidden('.obj:nth-of-type(1) .say'), 'llegan cerradas: la respuesta no se ve hasta tocarla');
  await foto(page, 'd08-respuestas-cerradas');
  for (let k = 1; k <= 4; k++) await page.click('.obj:nth-of-type(' + k + ') summary');
  const resp = await page.locator('.obj .say').allTextContents();
  ok(resp[0] === '¡Qué bueno que ya seas cliente nuestro! Como cliente, tu opinión vale el doble, así que te llevaré dos regalos y, de paso, te muestro las novedades, sin compromiso.', '«Ya tengo» lleva la respuesta de Nelson', resp[0]);
  ok(resp[1] === 'No te preocupes, el objetivo no es que compres. Mi trabajo es dar a conocer: con solo escuchar la presentación participarás en un sorteo, y te llevo tu regalo, sin compromiso.', '«Son caras» lleva la respuesta de Nelson', resp[1]);
  ok(resp[2] === 'Para eso estamos los asesores: yo te apoyo con eso.', '«Se me quema todo»: para eso estamos los asesores', resp[2]);
  ok(resp[3].startsWith('Mi trabajo es dar a conocer nuestro sistema de cocina saludable.') && resp[3].includes('participarás de un sorteo gratis, sin compromiso'), '«No he escuchado»: qué haces, el regalo y el sorteo', resp[3]);
  ok((await texto(page, '.card:nth-child(' + T.resp + ') .note')).includes('«¿Te visito hoy mismo o mañana?»'), 'después de cada respuesta se pide la cita');

  /* El cierre, igual que en el círculo de influencia */
  await irA(page, T.cierre);
  ok(await page.locator('.escalera li').count() === 3 && (await texto(page, '.escalera')).includes('¿A las 4 o a las 5?'), 'la escalera de 3 escalones');
  await irA(page, T.final);
  ok((await texto(page, '.card:nth-child(' + T.final + ') .say')) === 'Excelente, a las 5 estoy en tu casa. Ah, me olvidaba: ¿estará tu esposo en casa, para que vea también la presentación y llevarle también su regalo?',
    'la pregunta final es la misma del círculo de influencia');
  ok((await texto(page, '.card:nth-child(' + T.final + ') .note')).includes('su nombre, su dirección y su número'), 'y pide anotar sus datos en el momento');

  /* Cuántas veces al día */
  await irA(page, T.veces); await foto(page, 'e11-veces');
  const filas = await page.locator('.veces .fila').allTextContents();
  ok(filas.join('|') === '1 vez al día30 personas al mes|5 veces al día150 personas al mes|10 veces al día300 personas al mes', 'mientras más veces, más personas se enteran', filas);

  /* Práctica 1: en el mercado, de la frase hasta los datos */
  await irA(page, T.pr1);
  ok(await page.locator('#picks-1 .opt').count() === 3 && (await page.locator('#picks-1 .opt .letra').allTextContents()).join('') === 'ABC', 'la práctica abre con 3 opciones, cada una con su letra');
  ok((await texto(page, '#chat-1 .msg.ella')).includes('¿Algo más, casera?'), 'empieza con la casera');
  await elegir(page, 'picks-1', 'comprarme unas ollas');
  ok(await page.locator('#picks-1 .opt.is-mal').count() === 1 && (await texto(page, '#picks-1 .opt.is-mal .fb')).includes('No es por ahí'), 'la opción equivocada queda marcada y dice por qué');
  await elegir(page, 'picks-1', 'te cuento que estoy trabajando en Rena Ware'); await page.waitForTimeout(1500);
  ok(await page.locator('#chat-1 .msg.yo').count() === 1 && await page.locator('#picks-1 .opt').count() === 3, 'la frase elegida entra a la conversación y llegan las 3 siguientes');
  e = await estado(page);
  ok(e.tarjeta === T.pr1 && e.desfase === 0, 'la práctica no mueve la tarjeta de lado', e);
  for (const trozo of ['Mi trabajo es dar a conocer nuestro sistema', '¿Te visito hoy mismo o mañana?', '¿En la mañana o en la tarde?', '¿A las 4 o a las 5?',
                       '¿estará tu esposo en casa, para que vea', 'Dime tu nombre y tu número']) {
    await elegir(page, 'picks-1', trozo); await page.waitForTimeout(1500);
  }
  ok((await texto(page, '#picks-1 .fin h3')) === 'Cita en tu agenda' && (await texto(page, '#picks-1 .fin')).includes('Tuviste 1 tropiezo.'), 'termina en «Cita en tu agenda» y cuenta 1 tropiezo', await texto(page, '#picks-1 .fin'));
  ok(await page.locator('#chat-1 .msg.yo').count() === 7 && (await page.locator('#chat-1 .msg.ella').last().textContent()).includes('Soy Juana'),
    'la conversación tiene 7 momentos y la casera da sus datos', await page.locator('#chat-1 .msg.yo').count());
  ok((await texto(page, '#chat-1')).includes('¿es calle o avenida?') && (await texto(page, '#picks-1 .fin')).includes('ahí estaré en tu casa. Ahí nos vemos mañana')
     && !(await page.content()).includes('para confirmar'),
     'cierra pidiendo la dirección («¿es calle o avenida?») y despidiéndose con «ahí estaré en tu casa», sin «te escribo para confirmar»');
  await foto(page, 'f12-practica-1');
  await page.click('#picks-1 .fin button'); await page.waitForTimeout(900);
  ok(await page.locator('#chat-1 .msg').count() === 1 && await page.locator('#picks-1 .opt').count() === 3, '«Practicar otra vez» la reinicia');

  /* Práctica 2: tres lugares, tres respuestas; al repetir, otros casos */
  await irA(page, T.pr2);
  ok((await texto(page, '#chat-2 .msg.ella .who')) === 'La señora de la peluquería' && (await texto(page, '#chat-2 .msg.ella')).includes('ya tengo Rena Ware'), 'la ronda empieza en la peluquería con «Ya tengo»');
  await elegir(page, 'picks-2', 'tu opinión vale el doble');
  ok((await texto(page, '#picks-2 .espera')) === 'Ahora te contesta una mamá del colegio…', 'avisa quién contesta después', await texto(page, '#picks-2 .espera'));
  await page.waitForTimeout(1500);
  await elegir(page, 'picks-2', 'el objetivo no es que compres'); await page.waitForTimeout(1500);
  ok((await page.locator('#chat-2 .msg.ella .who').last().textContent()) === 'Una hermana de la iglesia', 'el tercer caso es en la iglesia', await page.locator('#chat-2 .msg.ella .who').allTextContents());
  await elegir(page, 'picks-2', 'Llama a la central');
  await elegir(page, 'picks-2', 'yo te apoyo con eso. ¿Te visito'); await page.waitForTimeout(1500);
  ok((await texto(page, '#picks-2 .fin h3')) === 'Tres de tres' && (await texto(page, '#picks-2 .fin')).includes('Tuviste 1 tropiezo.'), 'la ronda termina en «Tres de tres» y cuenta el tropiezo');
  await page.click('#picks-2 .fin button'); await page.waitForTimeout(900);
  ok((await texto(page, '#chat-2 .msg.ella .who')) === 'Un señor en la clínica', 'la segunda vuelta trae el caso que faltaba', await texto(page, '#chat-2 .msg.ella .who'));
  await elegir(page, 'picks-2', 'Mi trabajo es dar a conocer nuestro sistema'); await page.waitForTimeout(1500);
  ok(await page.locator('#chat-2 .msg.yo').count() === 1 && (await page.locator('#chat-2 .msg.ella .who').last().textContent()) === 'La señora de la peluquería', 'y sigue con los otros casos');

  /* Si no se agenda: el mensaje para WhatsApp se copia con un toque */
  await irA(page, T.numero);
  ok((await texto(page, '#mensaje')) === MENSAJE, 'el mensaje para retomar por WhatsApp es el de Nelson');
  await page.evaluate(() => { window.__copiado = null; navigator.clipboard.writeText = t => { window.__copiado = t; return Promise.resolve(); }; });
  await page.click('#copiar'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.__copiado) === MENSAJE && (await texto(page, '#copiado')).startsWith('Copiado.'), '«Copiar mensaje» lo copia y lo dice', await texto(page, '#copiado'));
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('sin permiso')); });
  await page.click('#copiar'); await page.waitForTimeout(200);
  ok((await texto(page, '#copiado')) === 'No se pudo copiar. Mantén presionado el mensaje para copiarlo.', 'si el teléfono no deja copiar, dice cómo hacerlo a mano', await texto(page, '#copiado'));

  /* El reto: la cuenta del día */
  await irA(page, T.reto); await foto(page, 'g15-reto');
  ok(await page.isHidden('#video-paso') && (await texto(page, '#reto-pide')) === 'Cada vez que la digas, toca «La dije».', 'sin video en la lección, el reto no pide verlo');
  ok((await texto(page, '#veces')) === '0' && (await texto(page, '#veces-estado')) === 'Hoy todavía no la dices.' && await page.isDisabled('#quitar') && await page.isHidden('#mejor-dia'),
    'la cuenta empieza en 0, sin nada que quitar');
  await page.click('#la-dije');
  ok((await texto(page, '#veces')) === '1' && (await texto(page, '#veces-estado')) === 'La dijiste 1 vez hoy. ¡Sigue!' && !(await page.isDisabled('#quitar')), '«La dije» suma una vez', await texto(page, '#veces-estado'));
  await page.click('#la-dije'); await page.click('#la-dije');
  await page.click('#quitar');
  ok((await texto(page, '#veces')) === '2' && (await texto(page, '#veces-estado')) === 'La dijiste 2 veces hoy. ¡Sigue!', '«Quitar una» corrige un toque de más');
  for (let i = 0; i < 8; i++) await page.click('#la-dije');
  ok((await texto(page, '#veces')) === '10' && (await texto(page, '#veces-estado')).startsWith('Reto cumplido: 10 veces hoy.') && await page.evaluate(() => document.getElementById('contador').classList.contains('cumplido')),
    'con 10 dice reto cumplido', await texto(page, '#veces-estado'));
  await page.click('#la-dije');
  ok((await texto(page, '#veces')) === '11' && (await texto(page, '#veces-estado')).startsWith('Reto cumplido: 11 veces hoy.'), 'y se puede seguir sumando');
  let g = await guardado(page);
  ok(g.reto && g.reto.dia === hoyLima() && g.reto.veces === 11 && g.reto.mejorAntes === 0, 'la cuenta se guarda en el teléfono, con el día de Lima', g);
  e = await estado(page);
  ok(e.tarjeta === T.reto && e.desfase === 0, 'contar no mueve la tarjeta de lado', e);

  /* Ayuda memoria y fin */
  await irA(page, N);
  ok((await texto(page, '#sigue')) === 'Terminé la lección', 'en la última el botón dice «Terminé la lección»');
  const hoja = await texto(page, '.hoja');
  ok(hoja.includes('«Estoy trabajando en Rena Ware. ¿Has escuchado de Rena Ware?»') && hoja.includes('«Se me quema todo»') && hoja.includes('Dila 10 veces al día.')
    && hoja.includes('tu opinión vale el doble') && hoja.includes('Primero conversa') && hoja.includes('con tus folletos a la vista'), 'la ayuda memoria lleva la frase, primero conversar, las respuestas y la meta');
  await page.click('#sigue'); await page.waitForTimeout(900);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'al terminar aparece «Lección completada» y el botón queda así');
  ok(await page.getAttribute('#listo a[data-volver]', 'href') === '/asesores/#entrenamientos&leccion=' + LECCION && (await texto(page, '#listo a[data-volver]')) === 'Volver a Entrenamientos',
    'y ofrece «Volver a Entrenamientos»');
  ok((await texto(page, '#siguiente')) === 'Sigue con la siguiente lección de «Consigue citas».', 'sin sesión no nombra la siguiente lección', await texto(page, '#siguiente'));
  ok(P.llamadas.length === 0, 'sin sesión, terminar no le habla a la plataforma', P.llamadas);
  await foto(page, 'h16-terminada');

  /* Nada se sale de su tarjeta ni se corta de lado */
  const fuera = await P.desbordes(page);
  ok(fuera.length === 0, 'ninguna tarjeta se sale de lado', fuera);

  /* Lo guardado vuelve al recargar */
  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  ok((await texto(page, '#veces')) === '11' && await page.isHidden('#mejor-dia'), 'la cuenta de hoy vuelve al recargar');
  await irA(page, N);
  ok(await page.isDisabled('#sigue'), 'la lección sigue completada al recargar');

  /* Otro día: la cuenta empieza de cero y el mejor día queda */
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('leccion-frase-v1'));
    d.reto = {dia: '2000-01-01', veces: 7, mejorAntes: 3};
    localStorage.setItem('leccion-frase-v1', JSON.stringify(d));
  });
  await page.reload({waitUntil: 'domcontentloaded'}); await page.waitForTimeout(500);
  ok((await texto(page, '#veces')) === '0' && (await texto(page, '#veces-estado')) === 'Hoy todavía no la dices.', 'al día siguiente la cuenta empieza de cero');
  await irA(page, T.reto);
  ok(await page.isVisible('#mejor-dia') && (await texto(page, '#mejor-dia')) === 'Tu mejor día: 7 veces.', 'y muestra el mejor de los días anteriores', await texto(page, '#mejor-dia'));
  await page.click('#la-dije'); await page.click('#la-dije'); await page.click('#quitar');
  g = await guardado(page);
  ok(g.reto.dia === hoyLima() && g.reto.veces === 1 && g.reto.mejorAntes === 7 && (await texto(page, '#mejor-dia')) === 'Tu mejor día: 7 veces.', '«Quitar una» no cambia el mejor día', g.reto);
  for (let i = 0; i < 8; i++) await page.click('#la-dije');
  ok((await texto(page, '#mejor-dia')) === 'Tu mejor día: 9 veces.', 'si hoy va mejor, el mejor día es hoy', await texto(page, '#mejor-dia'));
  /* Con la lección abierta pasa la medianoche: al volver a mirarla, ya es otro día */
  await page.clock.setFixedTime(new Date(Date.now() + 36 * 3600 * 1000));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(200);
  g = await guardado(page);
  ok((await texto(page, '#veces')) === '0' && (await texto(page, '#mejor-dia')) === 'Tu mejor día: 9 veces.', 'pasada la medianoche, al volver a la lección la cuenta empieza de cero', await texto(page, '#veces'));
  await page.click('#la-dije');
  g = await guardado(page);
  ok(g.reto.veces === 1 && g.reto.mejorAntes === 9 && g.reto.dia !== hoyLima(), 'y lo guarda como un día nuevo', g.reto);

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
  ok((await texto(page, '#siguiente')) === 'La siguiente lección de «Consigue citas» es «El módulo».', 'dice cuál es la siguiente lección, en el orden de la plataforma', await texto(page, '#siguiente'));
  await irA(page, N);
  await page.click('#sigue'); await page.waitForTimeout(800);
  const fin = rpcs('ent_progreso_marcar').map(c => c.b.p_estado);
  ok(fin.join(',') === 'visto,completado', '«Terminé la lección» la marca completada en la plataforma', fin);
  await ctx.close();

  /* Mientras está oculta: la oficina la revisa con todo; si una asesora llega por el enlace, funciona igual */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'oficina', esc: {fraseOculta: true}}));
  ok((await texto(page, '#siguiente')) === 'La siguiente lección de «Consigue citas» es «El módulo».' && rpcs('ent_progreso_marcar').length === 0,
    'oculta, la oficina la ve completa (con la siguiente lección) y no lleva avance', await texto(page, '#siguiente'));
  await ctx.close();
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {fraseOculta: true}}));
  await siguiente(page);
  ok(await cuenta(page) === 'Tarjeta 2 de ' + N && (await texto(page, '#siguiente')) === 'Sigue con la siguiente lección de «Consigue citas».',
    'oculta, la asesora que llega por el enlace la puede pasar igual', await texto(page, '#siguiente'));
  await ctx.close();

  /* La terminó antes (en este u otro teléfono): la plataforma lo dice y la lección lo muestra */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {completada: true}}));
  await irA(page, N);
  ok(await page.isVisible('#listo') && await page.isDisabled('#sigue') && (await texto(page, '#sigue')) === 'Lección completada', 'si la plataforma ya la tiene completada, la lección también');
  await ctx.close();

  /* ---------- El video que la oficina sube a la lección sale en el reto ---------- */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [
    {id: 'e1', tipo: 'enlace', url: URL_LECCION, activo: true},
    {id: 'v0', tipo: 'video', ruta: 'f2/oculto.mp4', activo: false},
    {id: 'v1', tipo: 'video', titulo: 'La frase en la calle', ruta: 'f2/video-reto.mp4', portada: 'f2/portada.jpg', content_type: 'video/mp4', activo: true}]}}));
  await irA(page, T.reto);
  ok(await page.isVisible('#video-paso') && (await texto(page, '#video-paso h3')) === 'Mira este video ahora', 'con un video en la lección, el reto dice «Mira este video ahora»');
  const vid = await page.evaluate(() => { const v = document.querySelector('#video video'); return v && {src: v.getAttribute('src'), poster: v.getAttribute('poster')}; });
  ok(vid && vid.src === SB + '/storage/v1/object/public/entrenamientos/f2/video-reto.mp4' && vid.poster === SB + '/storage/v1/object/public/entrenamientos/f2/portada.jpg',
    'es el primer video visible, subido como archivo: se ve ahí mismo, con su portada', vid);
  ok((await texto(page, '#reto-pide')) === CON_VIDEO, 'y la indicación pasa a «Después de ver el video, sal y dila…»', await texto(page, '#reto-pide'));
  ok(await page.evaluate(() => { const c = document.getElementById('c-reto'); return c.scrollWidth <= c.clientWidth; }), 'el video no saca nada de lado');
  await foto(page, 'g15-reto-con-video');
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [{id: 'v2', tipo: 'video', url: 'https://youtube.com/shorts/ccccccccccc', activo: true}]}}));
  await irA(page, T.reto);
  const ifr = await page.evaluate(() => { const f = document.querySelector('#video iframe'); return f && {src: f.getAttribute('src'), clase: f.parentNode.className}; });
  ok(ifr && ifr.src === 'https://www.youtube-nocookie.com/embed/ccccccccccc?rel=0&playsinline=1' && /\balto\b/.test(ifr.clase), 'un video corto de YouTube se ve ahí mismo, parado', ifr);
  await ctx.close();

  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {recursos: [{id: 'v3', tipo: 'video', url: 'https://drive.google.com/file/d/abc/view', activo: true}]}}));
  await irA(page, T.reto);
  ok(await page.getAttribute('#video a', 'href') === 'https://drive.google.com/file/d/abc/view' && (await texto(page, '#video a')) === 'Ver el video' && (await texto(page, '#video span')) === 'Se abre aparte. Después vuelve aquí.',
    'cualquier otro enlace de video se abre aparte con «Ver el video»');
  await ctx.close();

  /* Si la plataforma no responde, la lección funciona igual */
  ({ctx, page} = await abrir(browser, celular, {sesion: 'asesora', esc: {falla: true}}));
  await siguiente(page);
  await irA(page, T.reto);
  await page.click('#la-dije');
  ok(await cuenta(page) === 'Tarjeta ' + T.reto + ' de ' + N && await page.isHidden('#video-paso') && (await texto(page, '#veces')) === '1', 'si la plataforma no responde, la lección y la cuenta siguen');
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
  await irA(page, T.veces); await foto(page, 'z-320-veces');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 390, height: 800}, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark'}));
  await foto(page, 'i01-oscuro-portada');
  await irA(page, T.reto); await page.click('#la-dije'); await foto(page, 'i02-oscuro-reto');
  await ctx.close();

  ({ctx, page} = await abrir(browser, {viewport: {width: 1280, height: 720}, deviceScaleFactor: 1, colorScheme: 'light'}));
  for (let i = 0; i < 3; i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(750); }
  ok(await cuenta(page) === 'Tarjeta 4 de ' + N, 'en pantalla ancha las flechas del teclado pasan las tarjetas', await cuenta(page));
  await foto(page, 'j01-ancho-frase');
  await page.setViewportSize({width: 900, height: 700}); await page.waitForTimeout(500);
  e = await estado(page);
  ok(e.tarjeta === 4 && e.desfase === 0, 'al cambiar el tamaño de la ventana sigue en su tarjeta', e);
  await ctx.close();

  await P.terminar();
})().catch(err => { console.error('ERROR DE LA PRUEBA', err); process.exit(1); });

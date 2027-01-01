/* Lector del back office de Rena Ware para el cierre del período.
   Se carga en la pestaña de Inicio del back office (https://peru.renaware.com/backoffice/), con la sesión ya abierta:
     await import('https://renaware-plataforma.nelson1614.workers.dev/cierre/lector.js');
     RWL.empezar({...lo que devuelve ci__preparar()...});      // vuelve al instante
     RWL.estado();                                             // mirar cada 15 o 20 segundos hasta que diga listo
   Solo LEE: pide las mismas páginas que se ven al hacer clic (GET), cambia el período de dos tablas de Inicio y las deja como estaban.
   No envía ni cambia nada en Rena Ware, no toca SALIR y no guarda claves. Lo leído va a la base de Nelson con una llave que vence sola.
   estado() solo devuelve cantidades y números de pedido, nunca datos de personas. */
(() => {
  'use strict';
  const SB = 'https://kiexpdaaoegbtesqmaff.supabase.co', KEY = 'sb_publishable_pftOAOUR51_Q5gq-Qqra-g_cc0rzhth';
  const nuevo = () => ({paso: 'sin empezar', listo: false, error: null, avisos: [], en_listas: 0, por_abrir: 0, abiertos: 0, sin_leer: [], con_puntos: 0, afiliados: 0, totales: {}, subidas: 0, inicio: Date.now()});
  let E = nuevo();
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  const txt = s => String(s == null ? '' : s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const num = x => { if (x == null || txt(x) === '') return null; const v = Number(String(x).replace(/S\/|[,\s]/g, '')); return Number.isFinite(v) ? v : null; };
  const iso = (a, m, d) => a + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');

  async function pedir(url){                               // una página o un dato del mismo sitio, con un reintento
    for (let k = 0; ; k++) {
      try {
        const r = await fetch(url, {credentials: 'same-origin'}), t = await r.text();
        if (r.ok && t) return t;
        throw new Error('respuesta ' + r.status);
      } catch (e) { if (k >= 2) throw e; await dormir(1500 * (k + 1)); }
    }
  }

  /* ---------- las dos tablas de Inicio que cambian de período ---------- */
  async function elegir(id, valor){
    const s = document.getElementById(id);
    if (!s || ![...s.options].some(o => o.value === String(valor))) return null;
    let c = s; for (let i = 0; i < 6 && !c.querySelector('table'); i++) c = c.parentElement;
    const cuerpo = () => (c.querySelector('table tbody') || c).innerText, quieto = () => !/cargando|loading/i.test(cuerpo());
    if (s.value !== String(valor)) {
      const antes = cuerpo();
      s.value = String(valor);
      if (window.jQuery) window.jQuery(s).trigger('change'); else s.dispatchEvent(new Event('change', {bubbles: true}));
      for (let k = 0; k < 24 && cuerpo() === antes; k++) await dormir(500);
      for (let k = 0, x = cuerpo(); k < 12; k++) { await dormir(600); const y = cuerpo(); if (y === x && quieto()) break; x = y; }
    }
    return c;
  }
  const filas = c => { const t = c.querySelector('table'), cab = [...t.querySelectorAll('thead th, tr:first-child th')].map(x => txt(x.innerText)); return {cab, trs: [...t.querySelectorAll('tbody tr')].filter(tr => tr.cells.length > 1 && !tr.querySelector('th'))}; };

  /* ---------- un pedido ---------- */
  const g = (t, r) => ((t.match(r) || [])[1] || '').trim();
  function textoVisible(doc){                              // el texto como se ve, armado en un marco fuera de la pantalla
    const m = (doc.querySelector('main') || doc.body).cloneNode(true), f = document.createElement('iframe');
    m.querySelectorAll('script, style, link, iframe, img, svg').forEach(e => e.remove());
    f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1; f.style.cssText = 'position:fixed;left:-3000px;top:0;width:1200px;height:1600px;border:0;pointer-events:none';
    document.body.append(f);
    try { f.contentDocument.body.innerHTML = m.innerHTML; return f.contentDocument.body.innerText; } finally { f.remove(); }
  }
  function pedidoVisible(t){
    const L = t.split('\n').map(x => x.replace(/\u00a0/g, ' ')), i = L.findIndex(x => /^\s*Enviado a:/.test(x)), j = L.findIndex((x, k) => k > i && /^\s*De\s*:/.test(x)), b = i < 0 ? [] : L.slice(i + 1, j < 0 ? i + 8 : j).map(x => x.trim()).filter(Boolean);
    const c = b.findIndex(x => /, PE$/.test(x)), mon = k => num(g(t, new RegExp('(?:^|\\n)\\s*' + k + '\\s*S\\/\\s*(-?[\\d,.]+)')));
    const prods = L.map(x => x.trim().match(/^(\S+)\t(.+?)\t(\d+)\tS\/\s*([\d,.]+)\tS\/\s*([\d,.]+)$/)).filter(Boolean).map(m => m[2].trim() + ' (x' + m[3] + ' S/' + (num(m[4]) === 0 ? '0' : m[4]) + ')');
    const cu = t.match(/Cuotas\s+Tasa\s+Cupón\s+(\d+)\s+([\d.]+)\s+([\d,.]+)/);
    return {n_orden: g(t, /Número de orden\s+(\d+)/), ord: g(t, /Ordenado\s+([\d\/]+)/), com: g(t, /Fecha de la Comisión:[ \t]*([\d\/]*)/), apr: g(t, /Fecha aproximada de entrega:[ \t]*([\d\/]*)/), desp: g(t, /Fecha de Despacho:[ \t]*([\d\/]*)/),
      env: g(t, /Enviado:[ \t]*([\d\/]*)/), ent: g(t, /Delivery Date:[ \t]*([\d\/]*)/), gdr: g(t, /GDR #[ \t]*(\S*)/), bp: g(t, /BP\s+([\d\/]+)/), est: g(t, /Estatus:[ \t]*([^\n]*)/), vend: g(t, /Nombre del Vendedor:[ \t]*([^\n]*)/),
      idv: g(t, /Vendedor Identificación:[ \t]*(\d+)/), alm: g(t, /\nDe\s*:[ \t]*([^\n]*)/), tord: g(t, /Tipo de Orden:\s*([^|\n]*)/), comis: g(t, /Comisionable:\s*([^|\n]*)/), doc: g(t, /Document Type:\s*([^|\n]*)/),
      cv: num(g(t, /Commissionable Value:\s*([\d,.]+)/)), pts: num(g(t, /Puntos:\s*(\d+)/)), cli: b[0] || '', dir: b.slice(1, c < 0 ? 2 : c).join(' '), ciu: c < 0 ? '' : b[c], cel: c < 0 ? '' : b[c + 1] || '', mail: c < 0 ? '' : b[c + 2] || '',
      cuo: cu ? Number(cu[1]) : null, tasa: cu ? Number(cu[2]) : null, cup: cu ? num(cu[3]) : null, dep: mon('Cantidad del depósito'), fin: mon('Financiado'), sal: mon('Saldo'), inter: mon('Interés'), expe: mon('Expenses'), tot: mon('Total'),
      prod: prods.join(' | '), notas: (t.split(/Notas:/)[1] || '').split(/Rena Ware de Peru S\.A\./)[0].trim()};
  }
  function pedidoCrudo(doc){                               // segunda forma de leerlo, por si la página cambia de dibujo
    const t = (doc.querySelector('main') || doc.body).innerText.replace(/[ \t\u00a0]+/g, ' ').replace(/\n\s*\n+/g, '\n'), L = t.split('\n').map(x => x.trim()).filter(Boolean), val = r => { const k = L.indexOf(r); return k >= 0 ? num(L[k + 1]) : null; };
    const i = L.indexOf('Enviado a:'), ci = L.indexOf('Cuotas'), sk = L.indexOf('SKU'), fin = L.indexOf('Cantidad del depósito') >= 0 ? L.indexOf('Cantidad del depósito') : L.indexOf('Total'), it = sk >= 0 ? L.slice(sk + 5, fin) : [], prods = [];
    for (let k = 0; k < it.length; k += 5) { if (!it[k + 1]) break; const pu = num(it[k + 3]); prods.push(it[k + 1] + ' (x' + it[k + 2] + ' S/' + (pu > 0 ? pu.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) : '0') + ')'); }
    const ni = L.indexOf('Notas:'), ri = L.findIndex(x => /^Rena Ware de Peru S\.A\./.test(x)), f = r => g(t, r), cuotas = ci >= 0 && L[ci + 1] === 'Tasa';
    return {n_orden: f(/Número de orden\s+(\d+)/), ord: f(/Ordenado\s+(\d{2}\/\d{2}\/\d{4})/), com: f(/Fecha de la Comisión:\s*(\d{2}\/\d{2}\/\d{4})/), apr: f(/Fecha aproximada de entrega:\s*(\d{2}\/\d{2}\/\d{4})/), desp: f(/Fecha de Despacho:\s*(\d{2}\/\d{2}\/\d{4})/),
      env: f(/Enviado:\s*(\d{2}\/\d{2}\/\d{4})/), ent: f(/Delivery Date:\s*(\d{2}\/\d{2}\/\d{4})/), gdr: f(/GDR #\s*(\d\S*)/), bp: f(/BP\s*(\d{2}\/\d{2}\/\d{4})/), est: f(/Estatus:\s*([^\n]+)/), vend: f(/Nombre del Vendedor:\s*([^\n]+)/), idv: f(/Vendedor Identificación:\s*(\d+)/),
      alm: f(/\nDe :\s*([^\n]+)/), tord: f(/Tipo de Orden:\s*([^|\n]+)/), comis: f(/Comisionable:\s*([^|\n]+)/), doc: f(/Document Type:\s*([^|\n]+)/), cv: num(f(/Commissionable Value:\s*([\d.,]+)/)), pts: num(f(/Puntos:\s*(\d+)/)),
      cli: i < 0 ? '' : L[i + 1] || '', dir: i < 0 ? '' : L[i + 2] || '', ciu: i < 0 ? '' : L[i + 3] || '', cel: /^\+?[\d\s-]{6,}$/.test(L[i + 4] || '') ? L[i + 4] : '', mail: /@/.test(L[i + 5] || '') ? L[i + 5] : '',
      cuo: cuotas ? num(L[ci + 3]) : null, tasa: cuotas ? num(L[ci + 4]) : null, cup: cuotas ? num(L[ci + 5]) : null, dep: val('Cantidad del depósito'), fin: val('Financiado'), sal: val('Saldo'), inter: val('Interés'), expe: val('Expenses'), tot: val('Total'),
      prod: prods.join(' | '), notas: ni >= 0 ? L.slice(ni + 1, ri < 0 ? ni + 8 : ri).join('\n') : ''};
  }
  const sirve = (o, n) => o && o.n_orden === n && o.ord && o.bp && o.est && o.vend && o.cli && o.pts != null;
  async function pedido(n, url){
    const doc = new DOMParser().parseFromString(await pedir(url), 'text/html'), a = pedidoVisible(textoVisible(doc)), b = pedidoCrudo(doc);
    if (sirve(a, n) && sirve(b, n) && (a.pts !== b.pts || txt(a.est) !== txt(b.est))) E.avisos.push('Pedido ' + n + ': las dos lecturas no dicen lo mismo');
    if (sirve(a, n)) { for (const k of ['prod', 'cuo', 'tasa', 'cup', 'dep', 'fin', 'sal', 'inter', 'expe', 'tot']) if ((a[k] == null || a[k] === '') && b[k] != null) a[k] = b[k]; return a; }
    if (sirve(b, n)) return b;
    throw new Error('no se entendió');
  }

  /* ---------- volumen y afiliados ---------- */
  async function volumen(pid){
    const base = '/backoffice/commissions/getdownlinevolumes?ishistorical=0&periodID=' + pid, out = [], vistos = new Set(), cola = [null], pts = x => Math.round(Number(x) || 0);
    while (cola.length) {
      const token = cola.shift(), t = await pedir(base + (token ? '&token=' + token : ''));
      if (!t.trim().startsWith('{')) throw new Error('El volumen no llegó: ¿sigue abierta la sesión?');
      const data = JSON.parse(t).data || [], yo = token ? data.find(x => x.CustomerIDToken === token) : data.find(x => x.Level === 0);
      if (!yo) throw new Error('El volumen llegó sin la raíz');
      if (!token) out.push({raiz: true, nombre: txt(yo.CustomerName), ppv: pts(yo.Volume1), gpv: pts(yo.Volume6), tov: pts(yo.Volume11), nuevos: pts(yo.Volume30)});
      for (const h of data) {
        if (h.Level !== yo.Level + 1 || h.CustomerTypeID !== 3 || vistos.has(h.CustomerID) || !(pts(h.Volume11) || pts(h.Volume1) || pts(h.Volume6))) continue;
        vistos.add(h.CustomerID);
        out.push({nombre: txt(h.CustomerName), ppv: pts(h.Volume1), gpv: pts(h.Volume6), tov: pts(h.Volume11)});
        if (pts(h.Volume11) > pts(h.Volume1) || pts(h.Volume6) > pts(h.Volume1)) cola.push(h.CustomerIDToken);
      }
    }
    return out;
  }
  function fechaEn(s, per){                                // día/mes o mes/día: vale la que cae en el período
    const m = txt(s).match(/(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2]), op = []; if (b <= 12 && a <= 31) op.push(iso(m[3], b, a)); if (a <= 12 && b <= 31) op.push(iso(m[3], a, b));
    return op.find(x => x >= per.desde && x <= per.hasta) || null;
  }
  function afiliados(c, per){
    const {cab, trs} = filas(c), id = x => /\bid\b|id$/i.test(x), pat = x => /patrocin|reclutador|inscriptor|sponsor/i.test(x), iPat = cab.findIndex(x => pat(x) && !id(x)), iFec = cab.findIndex(x => /fecha|ingres|inscri|date/i.test(x) && !pat(x)),
      iNom = cab.findIndex((x, i) => i !== iPat && i !== iFec && !id(x) && /nombre|recluta|asesor|name/i.test(x)), out = [];
    for (const tr of trs) {
      const v = [...tr.cells].map(x => txt(x.innerText)), nombres = v.filter(x => /[a-záéíóúñ]{2,}\s+[a-záéíóúñ]{2,}/i.test(x) && !/\d/.test(x));
      const o = {nombre: iNom >= 0 ? v[iNom] : nombres[0], patrocinador: iPat >= 0 ? v[iPat] : nombres[1], fecha: fechaEn(iFec >= 0 ? v[iFec] : v.find(x => /\d+\/\d+\/\d{4}/.test(x)), per)};
      if (!o.nombre) continue;
      if (o.fecha && o.patrocinador) out.push(o); else E.avisos.push('Un afiliado del período ' + per.ind + ' no se entendió completo');
    }
    return out;
  }

  /* ---------- todo junto ---------- */
  async function leer(cfg){
    const so = document.getElementById('PeriodSelectorCustomer'), sr = document.getElementById('PeriodSelector');
    if (!so) throw new Error('Esta no es la página de Inicio del back office, o la sesión se cerró');
    if (!cfg || !cfg.token || !cfg.lote || !(cfg.periodos || []).length) throw new Error('Falta lo que devuelve ci__preparar()');
    const vo = so.value, vr = sr && sr.value, enlaces = {}, listas = {}, raices = {}, vol = {}, recl = {}, leidos = [];
    E.paso = 'listas de pedidos';
    for (const v of cfg.listas || []) {
      const c = await elegir('PeriodSelectorCustomer', v);
      if (!c) { E.avisos.push('No está la lista de pedidos ' + v); continue; }
      for (const tr of filas(c).trs) { const a = [...tr.querySelectorAll('a[href*="invoice"]')].find(x => /^\d{6,8}$/.test(txt(x.textContent))); if (a) { const n = txt(a.textContent); enlaces[n] = a.href; listas[n] = txt(tr.cells[tr.cells.length - 1].innerText); } }
    }
    E.en_listas = Object.keys(enlaces).length;
    E.paso = 'afiliados y volumen';
    const leido = new Date().toISOString();
    for (const per of cfg.periodos) {
      vol[per.ind] = await volumen(per.id); const r = vol[per.ind][0];
      raices[per.ind] = {ppv: r.ppv, gpv: r.gpv, tov: r.tov, nuevos: r.nuevos}; E.totales['P' + (per.ind % 26 + 1)] = r.tov; E.con_puntos += vol[per.ind].filter(x => x.ppv > 0).length;
      const c = await elegir('PeriodSelector', per.id);
      if (c) { recl[per.ind] = afiliados(c, per); E.afiliados += recl[per.ind].length; if (recl[per.ind].length !== r.nuevos) E.avisos.push('Afiliados del período ' + per.ind + ': la tabla trae ' + recl[per.ind].length + ' y el total dice ' + r.nuevos); }
      else E.avisos.push('No está la tabla de afiliados');
    }
    E.paso = 'pedidos';
    const fin = new Set((cfg.listos || []).map(String)), termino = x => /^(entreg|rechaz|cancel|anul)/i.test(x), cola = Object.keys(enlaces).filter(n => !(fin.has(n) && termino(listas[n])));
    E.por_abrir = cola.length;
    await Promise.all([0, 1, 2].map(async () => { while (cola.length) { const n = cola.shift(); try { leidos.push(await pedido(n, enlaces[n])); E.abiertos++; } catch (e) { E.sin_leer.push(n); E.avisos.push('Pedido ' + n + ': ' + e.message); } } }));
    E.paso = 'dejar las tablas como estaban';
    await elegir('PeriodSelectorCustomer', vo); if (sr) await elegir('PeriodSelector', vr);
    E.paso = 'guardar';
    const todo = [{n_orden: '0', leido_en: leido, raices, volumen: vol, reclutas: recl, listas, sin_leer: E.sin_leer}, ...leidos];
    for (let i = 0; i < todo.length; i += 200) {
      const parte = todo.slice(i, i + 200), r = await fetch(SB + '/rest/v1/rpc/crm_bo_subir', {method: 'POST', headers: {'Content-Type': 'application/json', apikey: KEY}, body: JSON.stringify({p_token: cfg.token, p_lote: cfg.lote, p_filas: parte})}), t = await r.text();
      if (!r.ok) throw new Error('No se pudo guardar: ' + t.slice(0, 160));
      E.subidas += JSON.parse(t).filas;
    }
    if (E.subidas !== todo.length) E.avisos.push('Se guardaron ' + E.subidas + ' de ' + todo.length + ' filas');
  }
  const estado = () => { const {inicio, ...e} = E; return Object.assign({segundos: Math.round((Date.now() - inicio) / 1000)}, e); };
  window.RWL = {
    empezar(cfg){
      if (E.paso !== 'sin empezar' && !E.listo && !E.error) return 'Ya está leyendo';
      E = nuevo(); E.paso = 'empezando';
      leer(cfg).then(() => { E.paso = 'terminó'; E.listo = true; }, e => { E.error = e.message || String(e); });
      return 'Empezó. Mira RWL.estado() cada 15 o 20 segundos.';
    }, estado};
})();

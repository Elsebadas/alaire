// ---------- página Paquetes (solo en la versión MÍO): escenas a medida para clientes ----------
// Pones un fondo (dibujo, foto, GIF o vídeo), colocas encima piezas vivas (reloj, chat, música, espectadores…) y lo exportas en un .zip.
// El cliente lo importa en Módulos → Importar .zip y lo elige en Directo → Pantallas.
// Usa lo del script principal: $, esc, api, toast. El diseño y la limpieza están en /overlay/escena-diseno.js (EscenaDiseno).
(function () {
  const ED = window.EscenaDiseno;
  let LISTA = [], P = null, PID = null, ARCH = [], FMT = localStorage.getItem('pqFmt') || 'h', PANT = 'empezando', SEL = null, MIS_FUENTES = [], LISTO = false, CARPETA = '';
  const f = () => P.formatos[FMT];
  const sel = () => f().piezas.find(p => p.id === SEL);

  // ---------- montar la página (solo si es la versión MÍO) ----------
  fetch('/api/edicion').then(r => r.json()).then(d => { if (d.edicion === 'mio') montar(); }).catch(() => {});
  function montar() {
    const mods = document.querySelector('#nav button[data-p="modulos"]');
    const b = document.createElement('button'); b.dataset.p = 'paquetes';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/></svg>Paquetes';
    b.onclick = () => ir('paquetes'); mods.parentNode.insertBefore(b, mods);
    const s = document.createElement('section'); s.className = 'page lec pq'; s.id = 'p-paquetes';
    s.innerHTML = `<div class="lec-head"><div class="tx"><h1>🎨 Paquetes para clientes</h1><p>Tu tema completo para vender: el estilo de los overlays (chat, meta, tops, música…), las alertas y las pantallas de «Empezando», «Pausa» y «Fin». Se manda al cliente en un solo archivo .zip y lo pone con un botón.</p></div>
      <span id="pqGuardado" class="al-guardado"></span></div>
      <div class="pq-grid"><aside class="pq-lista"><button class="btn pri" id="pqNuevo">＋ Paquete nuevo</button><label class="btn" title="Abre un paquete .zip (tuyo o de otra persona) para cambiarlo">⬆ Abrir un .zip<input type="file" accept=".zip" hidden id="pqImp"></label><div id="pqLista"></div></aside><div id="pqMain"></div></div>`;
    document.getElementById('p-alertas').after(s);
    $('pqNuevo').onclick = nuevo;
    $('pqImp').onchange = async e => {
      const fi = e.target.files[0]; e.target.value = ''; if (!fi) return;
      toast('Abriendo ' + fi.name + '…');
      const r = await fetch('/api/paquetes-importar', { method: 'POST', body: fi }).then(r => r.json()).catch(() => ({ error: 'No se pudo abrir' }));
      if (r.error) return toast('⚠ ' + r.error);
      P = null; await window.cargarPaquetes(); abrir(r.id); toast('✓ Abierto: ya lo puedes cambiar');
    };
  }
  window.cargarPaquetes = async function () {
    const r = await (await fetch('/api/paquetes')).json(); LISTA = r.paquetes; CARPETA = r.carpeta;
    fetch('/api/fuentes').then(r => r.json()).then(d => { MIS_FUENTES = d.archivos || []; if (P) pintarProps(); }).catch(() => {});
    pintarLista();
    if (!P && LISTA.length) abrir(localStorage.getItem('pqAbierto') && LISTA.some(x => x.id === localStorage.getItem('pqAbierto')) ? localStorage.getItem('pqAbierto') : LISTA[0].id);
    if (!LISTA.length) $('pqMain').innerHTML = `<div class="card pq-vacio"><div style="font-size:40px">🎨</div><b>Todavía no tienes paquetes</b>
      <p>Crea uno por cliente: «Cuarto gamer de Valen», «Neón de Nico»… Luego lo exportas y se lo mandas por WhatsApp, Drive o correo.</p><button class="btn pri" onclick="document.getElementById('pqNuevo').click()">＋ Crear el primero</button></div>`;
  };
  function pintarLista() {
    $('pqLista').innerHTML = LISTA.map(x => `<button class="pq-it ${x.id === PID ? 'on' : ''}" data-id="${x.id}">
      <span class="pq-mini" style="${x.fondo ? `background-image:url('/api/paquetes/${x.id}/archivo/${encodeURIComponent(x.fondo)}')` : ''}"></span>
      <span class="tx"><b>${esc(x.nombre)}</b><small>${x.cliente ? esc(x.cliente) + ' · ' : ''}v${esc(x.version)}</small></span></button>`).join('');
    $('pqLista').querySelectorAll('.pq-it').forEach(b => b.onclick = () => abrir(b.dataset.id));
  }
  async function nuevo() {
    const nombre = prompt('¿Cómo se llama el paquete? (p. ej. «Cuarto gamer»)', 'Paquete nuevo'); if (nombre === null) return;
    const cliente = prompt('¿Para quién es? (el nombre del cliente, opcional)', '') || '';
    const r = await api('/api/paquetes', { nombre, cliente }); if (r.error) return toast('⚠ ' + r.error);
    P = null; await window.cargarPaquetes(); abrir(r.id);
  }
  async function abrir(id) {
    const r = await (await fetch('/api/paquetes/' + id)).json(); if (r.error) return toast('⚠ ' + r.error);
    P = ED.limpiar(r.proyecto); PID = id; ARCH = r.archivos; SEL = null; localStorage.setItem('pqAbierto', id);
    pintarLista(); pintarMain();
  }

  // ---------- guardar ----------
  let tg;
  function cambio(redibujar) {
    vista(); if (redibujar) pintarCajas();
    $('pqGuardado').textContent = 'Guardando…'; clearTimeout(tg);
    tg = setTimeout(async () => {
      const r = await api('/api/paquetes/' + PID, { proyecto: P });
      $('pqGuardado').textContent = r.error ? '⚠ No se pudo guardar' : '✓ Guardado';
      const it = LISTA.find(x => x.id === PID); if (it) { it.nombre = P.nombre; it.cliente = P.cliente; it.fondo = ED.fondoDe(P.formatos.h, 'empezando'); pintarLista(); }
    }, 450);
  }
  // la vista previa (escena.html?vista=1) recibe el diseño entero en cada cambio
  let VLISTA = false;
  addEventListener('message', e => { if (e.origin === location.origin && e.data?.escenaLista) { VLISTA = true; vista(); } });
  function vista() { const fr = $('pqFrame'); if (fr && VLISTA) fr.contentWindow.postMessage({ escena: P, base: `/api/paquetes/${PID}/archivo/`, formato: FMT, modo: PANT }, location.origin); }

  // ---------- la página del paquete ----------
  function pintarMain() {
    VLISTA = false;
    $('pqMain').innerHTML = `
      <div class="card pq-cab">
        <label>Paquete<input id="pqNom" maxlength="60" value="${esc(P.nombre)}"></label>
        <label>Cliente<input id="pqCli" maxlength="60" value="${esc(P.cliente)}" placeholder="Para quién es"></label>
        <label>Firma<input id="pqAut" maxlength="60" value="${esc(P.autor)}" placeholder="Tu nombre o marca (sale en su app)"></label>
        <span class="pq-ver">v${esc(P.version)}</span>
        <button class="btn" id="pqDup" title="Copia para reutilizar el diseño con otro cliente">⧉ Duplicar</button>
        <button class="btn danger" id="pqBorrar">🗑 Borrar</button>
      </div>
      <div class="pq-secc" id="pqSecc">
        <button data-v="estilo"><b>🎨 Estilo de los overlays</b><small>Tema, colores y letras del chat, la meta, los tops…</small></button>
        <button data-v="alertas"><b>🔔 Alertas</b><small>Cómo salen los seguidores, regalos, subs…</small></button>
        <button data-v="pantallas"><b>🖼️ Pantallas</b><small>Empezando, pausa y fin, con tu dibujo de fondo</small></button>
      </div>
      <div class="pq-tab" id="pqT-estilo"></div>
      <div class="pq-tab" id="pqT-alertas"></div>
      <div class="pq-tab" id="pqT-pantallas">
      <div class="pq-tabs">
        <span class="seg" id="pqFmt"><button data-v="h">▭ Horizontal · Kick / OBS</button><button data-v="v">▯ Vertical · TikTok</button></span>
        <span class="seg" id="pqPant">${Object.entries(ED.PANTALLAS).map(([k, n]) => `<button data-v="${k}">${n}</button>`).join('')}</span>
        <span class="pq-ayuda">Arrastra las piezas · tira de la esquina para el tamaño · flechas para afinar</span>
      </div>
      <div class="pq-trabajo">
        <div class="pq-col">
          <div class="pq-lienzo ${FMT}" id="pqLienzo"><iframe id="pqFrame" src="/overlay/escena.html?vista=1&formato=${FMT}"></iframe><div class="pq-capa" id="pqCapa"></div><div class="pq-vaciov" id="pqVacioV"></div></div>
          <div class="card pq-fondo" id="pqFondo"></div>
          <div class="card pq-add"><b>Añadir pieza</b><div class="pq-piezas">${Object.entries(ED.PIEZAS).map(([k, d]) =>
            `<button data-t="${k}" title="${esc(d.d)}"><span>${d.ic}</span>${d.n}</button>`).join('')}</div></div>
          <div class="card pq-exp">
            <div class="tx"><b>Mandarlo al cliente</b><span>«Exportar» guarda el .zip en tu carpeta de paquetes. Cada vez que exportas sube la versión, así el cliente sabe que es la nueva.</span></div>
            <div class="bts"><button class="btn" id="pqProbar" title="Lo instala en tu app y lo pone en tus pantallas, para verlo en OBS">▶ Probar en mi directo</button>
              <button class="btn pri" id="pqExportar">📦 Exportar para el cliente</button></div>
            <div id="pqHecho"></div>
          </div>
        </div>
        <div class="card pq-props" id="pqProps"></div>
      </div></div>`;
    $('pqFrame').onload = () => setTimeout(vista, 50);
    $('pqNom').oninput = e => { P.nombre = e.target.value; cambio(); };
    $('pqCli').oninput = e => { P.cliente = e.target.value; cambio(); };
    $('pqAut').oninput = e => { P.autor = e.target.value; cambio(); };
    $('pqDup').onclick = async () => { const r = await api('/api/paquetes', { desde: PID }); if (r.error) return toast('⚠ ' + r.error); toast('⧉ Copia creada: ponle el cliente nuevo'); await window.cargarPaquetes(); abrir(r.id); };
    $('pqBorrar').onclick = async () => {
      if (!confirm(`¿Borrar «${P.nombre}» con sus fondos? No se puede deshacer. (Los .zip que ya exportaste no se borran.)`)) return;
      await fetch('/api/paquetes/' + PID, { method: 'DELETE' }); P = null; PID = null; localStorage.removeItem('pqAbierto'); window.cargarPaquetes();
    };
    segs(); pintarFondo(); pintarCajas(); pintarProps(); pintarEstilo(); pintarAlertasPq(); secciones();
    $('pqMain').querySelectorAll('.pq-piezas button').forEach(b => b.onclick = () => {
      const p = ED.nuevaPieza(b.dataset.t); p.en = { empezando: false, pausa: false, fin: false, ...p.en };
      if (!p.en[PANT]) p.en[PANT] = true; // que salga en la pantalla que estás viendo
      f().piezas.push(p); SEL = p.id; cambio(true); pintarProps();
    });
    $('pqProbar').onclick = probar; $('pqExportar').onclick = exportar;
  }
  // ---------- las tres partes del paquete ----------
  let SECC = localStorage.getItem('pqSecc') || 'estilo';
  function secciones() {
    $('pqSecc').querySelectorAll('button').forEach(b => {
      const hay = ED.contenidoDe(ED.limpiar(P))[{ estilo: 'tema', alertas: 'alertas', pantallas: 'pantallas' }[b.dataset.v]];
      b.classList.toggle('on', b.dataset.v === SECC); b.classList.toggle('lleno', hay);
      b.onclick = () => { SECC = b.dataset.v; localStorage.setItem('pqSecc', SECC); secciones(); };
    });
    ['estilo', 'alertas', 'pantallas'].forEach(k => $('pqT-' + k).hidden = k !== SECC);
    if (SECC === 'estilo') vistaEst(); if (SECC === 'alertas') vistaAlPq(true);
  }

  // ---------- 🎨 estilo de los overlays ----------
  const temaQ = () => {
    const t = P.tema, q = new URLSearchParams({ demo: 1 }), d = t.base === 'propio' ? PID : t.base;
    if (d !== 'clasico') q.set('diseno', d); if (t.base === 'propio') q.set('pqvista', 1);
    for (const k of ['c1', 'c2', 'cfondo', 'ctexto']) if (t[k]) q.set(k, t[k].slice(1));
    if (t.fuente) q.set('fuente', t.fuente); if (t.fuentet) q.set('fuentet', t.fuentet);
    return q;
  };
  const EJ_CSS = `/* Todo lo de tu tema empieza por html.TEMA (la app lo cambia por el nombre del paquete) */
html.TEMA { --bg: 24 30 80; --ink: #ffffff; --ink-2: rgba(255,255,255,.8); --ink-3: rgba(255,255,255,.6); --accent: #ffd23f; }
/* las tarjetas (meta, tops, música, alertas…) */
html.TEMA:not(.transparente) .surface { border-radius: 16px; background: linear-gradient(160deg, #2b6fff, #7b2ff7); box-shadow: 0 6px 0 rgba(0,0,0,.35); }
/* los títulos pequeños («META», «TOP DONADORES»…) */
html.TEMA .label { color: #ffd23f; letter-spacing: .12em; }
/* la barra de la meta */
html.TEMA .bar .seg { background: linear-gradient(90deg, #ffd23f, #ff8a00) !important; }`;
  function pintarEstilo() {
    const t = P.tema, el = $('pqT-estilo'); if (!el) return;
    el.innerHTML = `<div class="pq-est"><div class="card pq-estcfg">
      <label class="pq-inc"><input type="checkbox" id="pqTemaOn" ${t.incluir ? 'checked' : ''}><span><b>Incluir el estilo de los overlays</b><small>Al usar el paquete, el chat, la meta, los tops, la música… se ven con este tema. El cliente lo puede cambiar después.</small></span></label>
      <div class="pq-dis" ${t.incluir ? '' : 'hidden'}>
        <span class="pq-lab">Tema</span>
        <div class="pq-temas">${Object.entries(ED.TEMAS).map(([k, n]) => `<button data-t="${k}" class="${t.base === k ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
        <span class="pq-lab">Colores <small>(sin marcar = los del tema)</small></span>
        <div class="pq-cols">${[['c1', 'Principal'], ['c2', 'Segundo'], ['cfondo', 'Fondo de tarjetas'], ['ctexto', 'Texto']].map(([k, n]) =>
          `<label class="pq-colc"><input type="checkbox" data-on="${k}" ${t[k] ? 'checked' : ''}><input type="color" data-col="${k}" value="${t[k] || '#7c5cff'}"><span>${n}</span></label>`).join('')}</div>
        <div class="pq-2"><label>Letra<select data-tf="fuente">${fuentesOpts(t.fuente)}</select></label><label>Títulos<select data-tf="fuentet">${fuentesOpts(t.fuentet)}</select></label></div>
        <details class="pq-css" ${t.base === 'propio' ? 'open' : ''}><summary>🧪 Tema propio con CSS (avanzado)</summary>
          <p>Elige el tema «Propio» y escribe tus reglas empezando por <code>html.TEMA</code>. Las imágenes que subas aquí se usan con <code>url(nombre.png)</code>.</p>
          <textarea id="pqCss" spellcheck="false" placeholder="html.TEMA .surface { … }">${esc(t.css)}</textarea>
          <div class="pq-fila"><button class="btn" id="pqCssEj">Empezar con un ejemplo</button><label class="btn">⬆ Subir imagen<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden id="pqCssImg"></label><span id="pqCssImgs" class="pq-nota"></span></div>
        </details>
      </div></div>
      <div class="card pq-estvista"><b>Así se ven tus overlays</b><div class="pq-ovs" id="pqOvs"></div></div></div>`;
    $('pqTemaOn').onchange = e => { t.incluir = e.target.checked; cambioEst(); pintarEstilo(); vistaEst(); };
    el.querySelectorAll('.pq-temas button').forEach(b => b.onclick = () => { t.base = b.dataset.t; cambioEst(); pintarEstilo(); vistaEst(); });
    el.querySelectorAll('[data-on]').forEach(c => c.onchange = () => { const k = c.dataset.on; t[k] = c.checked ? el.querySelector(`[data-col=${k}]`).value : ''; cambioEst(); });
    el.querySelectorAll('[data-col]').forEach(c => c.oninput = () => { const k = c.dataset.col; t[k] = c.value; el.querySelector(`[data-on=${k}]`).checked = true; cambioEst(); });
    el.querySelectorAll('[data-tf]').forEach(c => c.onchange = () => { t[c.dataset.tf] = c.value; cambioEst(); });
    if ($('pqCss')) {
      $('pqCss').oninput = e => { t.css = e.target.value; cambioEst(); };
      $('pqCssEj').onclick = () => { if (t.css && !confirm('¿Cambiar tu CSS por el ejemplo?')) return; t.css = EJ_CSS; t.base = 'propio'; cambioEst(); pintarEstilo(); vistaEst(); };
      $('pqCssImg').onchange = async e => { const fi = e.target.files[0]; if (!fi) return; const n = await subir(fi); if (n) { $('pqCssImgs').textContent = `Subida: url(${n})`; navigator.clipboard?.writeText(`url(${n})`); toast('✓ Subida: url(' + n + ') copiado'); } };
    }
  }
  let te;
  function cambioEst() { cambio(); clearTimeout(te); te = setTimeout(vistaEst, 900); secciones(); }
  // los overlays de verdad con datos de ejemplo, en un lienzo 1920 × 1080 encogido
  const OVS_VISTA = [['meta.html', 'tarjetas=1', 40, 40, 420, 150], ['top.html', 'tarjetas=1&n=3&ultimo=0', 40, 200, 420, 300], ['espectadores.html', 'modo=total', 1440, 40, 460, 190],
    ['alertas.html', 'mudo=1', 610, 330, 700, 260], ['chat.html', 'max=5', 1460, 560, 430, 480], ['musica.html', '', 40, 900, 500, 140]];
  function vistaEst() {
    const box = $('pqOvs'); if (!box || SECC !== 'estilo') return;
    const q = P.tema.incluir ? temaQ() : new URLSearchParams({ demo: 1 });
    box.innerHTML = '<div class="pq-lienzo">' + OVS_VISTA.map(([f, x, l, tp, w, h]) => `<iframe src="/overlay/${f}?${q}${x ? '&' + x : ''}" style="left:${l}px;top:${tp}px;width:${w}px;height:${h}px"></iframe>`).join('') + '</div>';
    encajarOvs();
  }
  function encajarOvs() { const box = $('pqOvs'); if (!box) return; const k = box.clientWidth / 1920; const l = box.querySelector('.pq-lienzo'); if (l) l.style.transform = `scale(${k})`; }
  new ResizeObserver(encajarOvs).observe(document.body);

  // ---------- 🔔 alertas ----------
  const AD = window.AlertasDiseno;
  let AL_T = 'gift', AL_OK = false;
  function pintarAlertasPq() {
    const el = $('pqT-alertas'); if (!el) return;
    const a = P.alertas, c = a && a.tipos[AL_T];
    const sel = (k, lista, n) => `<label>${n}<select data-al="${k}">${opts(lista, c[k])}</select></label>`;
    const col = (k, n, d) => `<label class="pq-colc"><input type="color" data-alc="${k}" value="${c[k] || d}"><span>${n}</span></label>`;
    el.innerHTML = `<div class="pq-est"><div class="card pq-estcfg">
      <label class="pq-inc"><input type="checkbox" id="pqAlOn" ${a ? 'checked' : ''}><span><b>Incluir alertas</b><small>Al usar el paquete, estas alertas sustituyen a las del cliente: textos, animaciones, imágenes y sonidos.</small></span></label>
      ${a ? `<div class="pq-fila"><button class="btn" id="pqAlCopiar">📋 Copiar mi diseño actual de Alertas</button></div>
        <p class="pq-nota">Para afinar cada aviso (textos, imágenes, GIF, sonidos) hazlo en la página 🔔 Alertas y luego pulsa «Copiar mi diseño actual». Las imágenes y los sonidos van dentro del paquete.</p>
        <span class="pq-lab">Para todas las alertas a la vez</span>
        <div class="pq-2">${sel('formato', AD.FORMATOS, 'Forma')}${sel('fondo', AD.FONDOS, 'Fondo')}${sel('anim', AD.ANIMS, 'Cómo entra')}${sel('salida', AD.SALIDAS, 'Cómo sale')}${sel('efecto', AD.EFECTOS, 'Efecto')}</div>
        <div class="pq-cols">${col('color', 'Color de fondo', '#1b1d26')}${col('texto', 'Texto', '#ffffff')}${col('acento', 'Acento', '#7c5cff')}</div>` : ''}
      </div>
      <div class="card pq-estvista">${a ? `<div class="pq-fila"><b>Así se ven</b><span class="pq-altipos">${Object.entries(AD.TIPOS).map(([k, n]) => `<button data-t="${k}" class="${k === AL_T ? 'on' : ''}">${AD.ICONOS[k]} ${esc(n)}</button>`).join('')}</span>
        <button class="btn" id="pqAlVer">▶ Ver la animación</button></div><div class="pq-almarco"><iframe id="pqAlFrame"></iframe></div>` : '<p class="pq-nota">Sin alertas: el cliente sigue con las suyas.</p>'}</div></div>`;
    $('pqAlOn').onchange = e => { P.alertas = e.target.checked ? AD.porDefecto() : null; cambio(); pintarAlertasPq(); vistaAlPq(true); secciones(); };
    if (!a) return;
    $('pqAlCopiar').onclick = async () => { const d = await fetch('/api/alertas').then(r => r.json()); P.alertas = AD.limpiar(d); cambio(); pintarAlertasPq(); vistaAlPq(true); toast('📋 Copiado tu diseño de Alertas'); };
    el.querySelectorAll('[data-al]').forEach(i => i.onchange = () => { for (const t of Object.values(P.alertas.tipos)) t[i.dataset.al] = i.value; cambio(); vistaAlPq(false, i.dataset.al === 'anim' || i.dataset.al === 'salida'); });
    el.querySelectorAll('[data-alc]').forEach(i => i.oninput = () => { for (const t of Object.values(P.alertas.tipos)) t[i.dataset.alc] = i.value; if (i.dataset.alc === 'color') for (const t of Object.values(P.alertas.tipos)) if (t.fondo === 'tarjeta') t.fondo = 'color'; cambio(); vistaAlPq(); });
    el.querySelectorAll('.pq-altipos button').forEach(b => b.onclick = () => { AL_T = b.dataset.t; pintarAlertasPq(); vistaAlPq(true); });
    $('pqAlVer').onclick = () => vistaAlPq(false, true);
  }
  // la alerta de verdad (alertas.html?vista=1) con el tema del paquete
  function vistaAlPq(recargar, ciclo) {
    const f = $('pqAlFrame'); if (!f || !P.alertas) return;
    const q = P.tema.incluir ? temaQ() : new URLSearchParams(); q.delete('demo'); q.set('vista', 1); q.set('mudo', 1);
    const src = '/overlay/alertas.html?' + q;
    if (recargar || f.getAttribute('src') !== src) { AL_OK = false; f.src = src; return; }
    if (AL_OK) f.contentWindow.postMessage({ alertas: P.alertas, tipo: AL_T, ciclo: !!ciclo }, location.origin);
  }
  addEventListener('message', e => {
    const f = $('pqAlFrame');
    if (e.origin === location.origin && e.data?.alertasVista === 'lista' && f && e.source === f.contentWindow) { AL_OK = true; vistaAlPq(); }
  });

  function segs() {
    const marca = (id, v) => $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    marca('pqFmt', FMT); marca('pqPant', PANT);
    $('pqFmt').querySelectorAll('button').forEach(b => b.onclick = () => {
      FMT = b.dataset.v; localStorage.setItem('pqFmt', FMT); SEL = null;
      $('pqLienzo').className = 'pq-lienzo ' + FMT; segs(); pintarFondo(); pintarCajas(); pintarProps(); vista();
    });
    $('pqPant').querySelectorAll('button').forEach(b => b.onclick = () => { PANT = b.dataset.v; segs(); pintarFondo(); pintarCajas(); vista(); });
    // vertical vacío: en TikTok saldría la pantalla normal
    const vv = $('pqVacioV'), vacioV = FMT === 'v' && !ED.tieneFormato(P.formatos.v);
    vv.hidden = !vacioV;
    if (vacioV) {
      vv.innerHTML = `<b>El vertical está vacío</b><span>En TikTok saldrá la pantalla normal. Pon un fondo vertical (1080 × 1920) o empieza con lo del horizontal.</span>
        ${ED.tieneFormato(P.formatos.h) ? '<button class="btn pri" id="pqCopiarH">Copiar lo del horizontal</button>' : ''}`;
      if ($('pqCopiarH')) $('pqCopiarH').onclick = () => {
        P.formatos.v = JSON.parse(JSON.stringify(P.formatos.h));
        P.formatos.v.piezas.forEach(p => p.id = Math.random().toString(36).slice(2, 9));
        cambio(true); segs(); pintarFondo(); toast('Copiado: ahora coloca las piezas para el vertical');
      };
    }
  }

  // ---------- fondo de cada pantalla ----------
  const esVideo = a => /\.(webm|mp4)$/i.test(a);
  const url = a => `/api/paquetes/${PID}/archivo/${encodeURIComponent(a)}`;
  function pintarFondo() {
    const fo = f().fondos, a = fo[PANT], usado = ED.fondoDe(f(), PANT);
    $('pqFondo').innerHTML = `<div class="pq-fprev" style="${usado && !esVideo(usado) ? `background-image:url('${url(usado)}')` : ''}">${usado && esVideo(usado) ? '🎞️' : usado ? '' : '🖼️'}</div>
      <div class="tx"><b>Fondo de «${ED.PANTALLAS[PANT].replace(/^\S+ /, '')}»</b>
        <span>${a ? esc(a) : usado ? `Usa el de otra pantalla (${esc(usado)})` : 'Sin fondo todavía'} · mejor ${FMT === 'h' ? '1920 × 1080' : '1080 × 1920'}. Imagen, GIF o vídeo (WebM / MP4, en bucle).</span></div>
      <div class="bts"><label class="btn pri">⬆ Subir fondo<input type="file" accept="image/png,image/jpeg,image/gif,image/webp,video/webm,video/mp4" hidden id="pqFondoF"></label>
        ${ARCH.length ? `<select id="pqFondoSel"><option value="">Elegir uno ya subido…</option>${ARCH.map(x => `<option ${x === a ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>` : ''}
        ${a ? '<button class="btn" id="pqFondoTodas" title="Pone este fondo en Empezando, Pausa y Fin">En las 3</button><button class="btn" id="pqFondoQuitar">Quitar</button>' : ''}</div>`;
    $('pqFondoF').onchange = async e => { const fi = e.target.files[0]; if (!fi) return; const n = await subir(fi); if (n) { fo[PANT] = n; cambio(); pintarFondo(); segs(); } };
    if ($('pqFondoSel')) $('pqFondoSel').onchange = e => { if (e.target.value) { fo[PANT] = e.target.value; cambio(); pintarFondo(); segs(); } };
    if ($('pqFondoTodas')) $('pqFondoTodas').onclick = () => { for (const k in fo) fo[k] = a; cambio(); toast('El mismo fondo en las 3 pantallas'); };
    if ($('pqFondoQuitar')) $('pqFondoQuitar').onclick = () => { fo[PANT] = ''; cambio(); pintarFondo(); };
  }
  async function subir(fi) {
    if (fi.size > 200 * 1048576) { toast('⚠ Es muy grande (máximo 200 MB)'); return null; }
    toast('Subiendo ' + fi.name + '…');
    const r = await fetch(`/api/paquetes/${PID}/archivo?nombre=${encodeURIComponent(fi.name)}`, { method: 'POST', body: fi }).then(r => r.json()).catch(() => ({ error: 'No se pudo subir' }));
    if (r.error) { toast('⚠ ' + r.error); return null; }
    ARCH.push(r.archivo); return r.archivo;
  }

  // ---------- cajas que se arrastran sobre la vista previa ----------
  function pintarCajas() {
    const capa = $('pqCapa'); if (!capa) return;
    capa.innerHTML = f().piezas.map(p => {
      const d = ED.PIEZAS[p.tipo], fuera = !p.en[PANT];
      return `<div class="pq-caja ${p.id === SEL ? 'sel' : ''} ${fuera ? 'fuera' : ''}" data-id="${p.id}" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%;transform:rotate(${p.rot}deg) skewY(${p.incl}deg)"
        title="${esc(d.n)}${fuera ? ' (no sale en esta pantalla)' : ''}"><span class="et">${d.ic} ${esc(d.n)}</span><i class="tam"></i></div>`;
    }).join('');
    capa.querySelectorAll('.pq-caja').forEach(c => c.onpointerdown = e => arrastrar(e, c));
    capa.onpointerdown = e => { if (e.target === capa) { SEL = null; pintarCajas(); pintarProps(); } };
  }
  function arrastrar(e, c) {
    e.preventDefault(); const p = f().piezas.find(x => x.id === c.dataset.id); if (!p) return;
    if (SEL !== p.id) { SEL = p.id; pintarProps(); capaSel(); }
    const R = $('pqCapa').getBoundingClientRect(), ini = { ...p }, x0 = e.clientX, y0 = e.clientY, tam = e.target.classList.contains('tam');
    try { c.setPointerCapture(e.pointerId); } catch {}
    const r1 = v => Math.round(v * 10) / 10;
    c.onpointermove = ev => {
      const dx = (ev.clientX - x0) / R.width * 100, dy = (ev.clientY - y0) / R.height * 100;
      if (tam) { p.w = r1(Math.max(1, Math.min(100, ini.w + dx))); p.h = r1(Math.max(1, Math.min(100, ini.h + dy))); }
      else {
        p.x = r1(ini.x + dx); p.y = r1(ini.y + dy);
        // se pega al centro y a los bordes
        if (Math.abs(p.x + p.w / 2 - 50) < .8) p.x = r1(50 - p.w / 2);
        if (Math.abs(p.y + p.h / 2 - 50) < .8) p.y = r1(50 - p.h / 2);
        if (Math.abs(p.x) < .8) p.x = 0; if (Math.abs(p.y) < .8) p.y = 0;
      }
      Object.assign(c.style, { left: p.x + '%', top: p.y + '%', width: p.w + '%', height: p.h + '%' });
      vista(); posProps();
    };
    c.onpointerup = () => { c.onpointermove = null; if (JSON.stringify(ini) !== JSON.stringify(p)) cambio(); };
  }
  const capaSel = () => $('pqCapa').querySelectorAll('.pq-caja').forEach(c => c.classList.toggle('sel', c.dataset.id === SEL));
  addEventListener('keydown', e => {
    if (!SEL || !$('p-paquetes')?.classList.contains('on') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    const p = sel(); if (!p) return;
    const k = e.shiftKey ? 2 : .2, mv = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key];
    if (mv) { e.preventDefault(); p.x = Math.round((p.x + mv[0]) * 10) / 10; p.y = Math.round((p.y + mv[1]) * 10) / 10; cambio(true); posProps(); }
    if (e.key === 'Delete') { borrarPieza(); }
  });
  function borrarPieza() { f().piezas = f().piezas.filter(x => x.id !== SEL); SEL = null; cambio(true); pintarProps(); }

  // ---------- ajustes de la pieza elegida ----------
  const opts = (lista, v) => Object.entries(lista).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(n)}</option>`).join('');
  function fuentesOpts(v) {
    const grupos = {}; Fuentes.LISTA.forEach(x => (grupos[x.g] ||= []).push(x));
    const o = (id, n, fam) => `<option value="${id}" ${id === v ? 'selected' : ''} style="font-family:${fam.replace(/"/g, "'")}">${esc(n)}</option>`;
    return '<option value="">La del tema</option>' + Fuentes.GRUPOS.filter(g => grupos[g]).map(g => `<optgroup label="${g}">${grupos[g].map(x => o(x.id, x.n, x.fam)).join('')}</optgroup>`).join('')
      + (MIS_FUENTES.length ? `<optgroup label="Tus letras (van dentro del paquete)">${MIS_FUENTES.map(x => o(x.id, x.n, `'SLP ${x.n}'`)).join('')}</optgroup>` : '');
  }
  function posProps() { const p = sel(); if (!p) return; ['x', 'y', 'w', 'h'].forEach(k => { const i = document.querySelector(`#pqProps [data-c="${k}"]`); if (i && document.activeElement !== i) i.value = p[k]; }); }
  function pintarProps() {
    const el = $('pqProps'); if (!el) return;
    const p = sel();
    if (!p) {
      const n = f().piezas.length;
      el.innerHTML = `<div class="pq-nada"><div style="font-size:30px">👆</div><b>Elige una pieza</b><span>${n ? 'Toca una caja en la vista para cambiar su letra, color, tamaño o giro.' : 'Añade piezas desde «Añadir pieza»: el reloj sobre el monitor del dibujo, el chat en otra pantalla…'}</span>
        ${n ? `<div class="pq-capas">${f().piezas.map(x => `<button data-id="${x.id}">${ED.PIEZAS[x.tipo].ic} ${esc(ED.PIEZAS[x.tipo].n)}${x.tipo === 'texto' ? ' · ' + esc(x.texto.slice(0, 18)) : ''}</button>`).join('')}</div>` : ''}</div>`;
      el.querySelectorAll('.pq-capas button').forEach(b => b.onclick = () => { SEL = b.dataset.id; capaSel(); pintarProps(); });
      return;
    }
    const d = ED.PIEZAS[p.tipo], tx = !['imagen'].includes(p.tipo);
    const rng = (c, n, a, z, s, suf = '') => `<label class="pq-r"><span>${n}</span><input type="range" data-c="${c}" min="${a}" max="${z}" step="${s}" value="${p[c]}"><output>${p[c]}${suf}</output></label>`;
    el.innerHTML = `
      <div class="pq-ph"><span class="ic">${d.ic}</span><div><b>${d.n}</b><small>${esc(d.d)}</small></div></div>
      <div class="pq-bts"><button class="btn" data-a="dup">⧉ Duplicar</button><button class="btn" data-a="arriba" title="Delante de las demás">⬆ Delante</button><button class="btn" data-a="abajo" title="Detrás de las demás">⬇ Detrás</button><button class="btn danger" data-a="borrar">🗑</button></div>
      <div class="pq-sec"><span>Sale en</span><div class="pq-en">${Object.entries(ED.PANTALLAS).map(([k, n]) => `<label><input type="checkbox" data-en="${k}" ${p.en[k] ? 'checked' : ''}>${n}</label>`).join('')}</div></div>
      ${p.tipo === 'texto' ? `<div class="pq-sec"><span>Texto</span><input data-c="texto" maxlength="120" value="${esc(p.texto)}"></div>` : ''}
      ${p.tipo === 'reloj' ? `<div class="pq-sec"><span>Muestra</span><select data-c="formato">${opts(ED.RELOJ, p.formato)}</select></div>
        <div class="pq-sec"><span>Estilo</span><select data-c="estilo">${opts(ED.ESTILO_RELOJ, p.estilo)}</select></div>` : ''}
      ${p.tipo === 'chat' ? rng('n', 'Mensajes', 1, 12, 1) : ''}
      ${p.tipo === 'red' ? `<div class="pq-sec"><span>Cuáles</span><select data-c="n">${opts({ 0: 'Todas, en fila', 1: 'Solo la n.º 1', 2: 'Solo la n.º 2', 3: 'Solo la n.º 3', 4: 'Solo la n.º 4' }, String(p.n))}</select></div>
        <p class="pq-nota" style="margin:0;opacity:.75;font-size:12px">Salen las que el streamer escriba en Overlays → Redes sociales, con su icono y su @usuario. Si eliges una imagen (una pastilla vacía), el icono y el usuario van encima.</p>` : ''}
      ${['imagen', 'red'].includes(p.tipo) ? `<div class="pq-sec"><span>${p.tipo === 'red' ? 'Pastilla (opcional)' : 'Imagen'}</span><div class="pq-fila"><select data-c="archivo"><option value="">Elige…</option>${ARCH.map(x => `<option ${x === p.archivo ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <label class="btn">⬆ Subir<input type="file" accept="image/png,image/jpeg,image/gif,image/webp,video/webm,video/mp4" hidden id="pqImgF"></label></div></div>` : ''}
      ${tx ? `<div class="pq-sec"><span>Letra</span><select data-c="fuente">${fuentesOpts(p.fuente)}</select></div>
        <div class="pq-sec"><span>Color</span><div class="pq-fila"><input type="color" data-c="color" value="${p.color}">${['#ffffff', '#111111', '#ff4a3d', '#ffd23f', '#53fc18', '#22e4ff', '#ff2bd6', '#a78bfa'].map(c => `<button class="pq-cl" data-col="${c}" style="background:${c}"></button>`).join('')}</div></div>
        ${rng('tam', 'Tamaño de la letra', .2, 1.5, .05)}
        <div class="pq-sec"><span>Alinear</span><span class="seg" data-seg="alinear">${Object.entries(ED.ALINEAR).map(([k, n]) => `<button data-v="${k}" class="${p.alinear === k ? 'on' : ''}">${n}</button>`).join('')}</span></div>
        <div class="pq-sec"><span>Efecto</span><select data-c="efecto">${opts(ED.EFECTOS, p.efecto)}</select></div>
        <div class="pq-sec"><span>Recuadro</span><select data-c="fondo">${opts(ED.FONDOS, p.fondo)}</select></div>` : `<div class="pq-sec"><span>Sombra</span><select data-c="efecto">${opts({ ninguno: 'Sin sombra', sombra: 'Con sombra' }, p.efecto)}</select></div>`}
      <div class="pq-sec"><span>Movimiento</span><select data-c="anim">${opts(ED.ANIMS, p.anim)}</select></div>
      <details class="pq-mas" ${p.rot || p.incl ? 'open' : ''}><summary>Girar e inclinar (para pantallas dibujadas en ángulo)</summary>
        ${rng('rot', 'Girar', -45, 45, .5, '°')}${rng('incl', 'Inclinar', -30, 30, .5, '°')}</details>
      ${rng('opacidad', 'Opacidad', .1, 1, .05)}
      <div class="pq-sec"><span>Posición (%)</span><div class="pq-pos">${['x', 'y', 'w', 'h'].map(k => `<label>${{ x: 'X', y: 'Y', w: 'Ancho', h: 'Alto' }[k]}<input type="number" step=".1" data-c="${k}" value="${p[k]}"></label>`).join('')}</div>
        <div class="pq-fila"><button class="btn" data-a="centroh">↔ Centrar</button><button class="btn" data-a="centrov">↕ Centrar</button></div></div>`;
    el.querySelectorAll('[data-c]').forEach(i => i.oninput = () => {
      const c = i.dataset.c; let v = i.type === 'range' || i.type === 'number' || c === 'n' ? Number(i.value) : i.value;
      if (i.type === 'range') i.nextElementSibling.textContent = v + (c === 'rot' || c === 'incl' ? '°' : '');
      p[c] = v; cambio(['x', 'y', 'w', 'h', 'rot', 'incl'].includes(c));
    });
    el.querySelectorAll('[data-en]').forEach(i => i.onchange = () => { p.en[i.dataset.en] = i.checked; cambio(true); });
    el.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { p.color = b.dataset.col; el.querySelector('[data-c=color]').value = p.color; cambio(); });
    el.querySelectorAll('[data-seg] button').forEach(b => b.onclick = () => { p[b.parentNode.dataset.seg] = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cambio(); });
    if ($('pqImgF')) $('pqImgF').onchange = async e => { const fi = e.target.files[0]; if (!fi) return; const n = await subir(fi); if (n) { p.archivo = n; cambio(); pintarProps(); } };
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const L = f().piezas, i = L.indexOf(p), a = b.dataset.a;
      if (a === 'borrar') return borrarPieza();
      if (a === 'dup') { const q = { ...JSON.parse(JSON.stringify(p)), id: Math.random().toString(36).slice(2, 9), x: p.x + 2, y: p.y + 2 }; L.push(q); SEL = q.id; }
      if (a === 'arriba') { L.splice(i, 1); L.push(p); }
      if (a === 'abajo') { L.splice(i, 1); L.unshift(p); }
      if (a === 'centroh') p.x = Math.round((50 - p.w / 2) * 10) / 10;
      if (a === 'centrov') p.y = Math.round((50 - p.h / 2) * 10) / 10;
      cambio(true); pintarProps();
    });
  }

  // ---------- probar y exportar ----------
  async function probar() {
    clearTimeout(tg); await api('/api/paquetes/' + PID, { proyecto: P });
    const r = await api(`/api/paquetes/${PID}/probar`); if (r.error) return toast('⚠ ' + r.error);
    const u = await api('/api/paquete/aplicar', { id: r.id }); if (u.error) return toast('⚠ ' + u.error);
    toast('▶ Puesto en tu app: ' + (u.hecho.join(', ') || 'nada') + '. Para dejarlo como estaba: Módulos → «Restablecer»');
    if (typeof marcarOverlays === 'function') marcarOverlays();
  }
  async function exportar() {
    const b = $('pqExportar'); b.disabled = true;
    const r = await api(`/api/paquetes/${PID}/exportar`); b.disabled = false;
    if (r.error) return toast('⚠ ' + r.error);
    P.version = r.version; document.querySelector('.pq-ver').textContent = 'v' + r.version;
    const it = LISTA.find(x => x.id === PID); if (it) { it.version = r.version; pintarLista(); }
    const mb = (r.tamano / 1048576).toFixed(1);
    const msg = `¡Hola${P.cliente ? ' ' + P.cliente : ''}! Te paso tu paquete «${P.nombre}» (v${r.version}).\n\nCómo ponerlo:\n1. Abre AlAire.\n2. Ve a Módulos y pulsa «Importar .zip». Elige este archivo.\n3. Te pregunta si quieres usarlo: pulsa «✨ Usar». Se ponen de una vez el estilo de tus overlays, tus alertas y tus pantallas de inicio, pausa y fin.\n\nDespués lo puedes cambiar todo a tu gusto, o dejarlo como estaba con «↺ Restablecer» (en Módulos).`;
    $('pqHecho').innerHTML = `<div class="pq-ok"><b>✓ ${esc(r.nombre)}</b> <small>${mb} MB</small>
      ${r.faltan?.length ? `<p class="mal">⚠ Faltan archivos que ya no están: ${esc(r.faltan.join(', '))}</p>` : ''}
      <div class="pq-fila"><button class="btn" id="pqAbrirC">📂 Ver en la carpeta</button><button class="btn" id="pqCopiarM">📋 Copiar mensaje para el cliente</button></div>
      <pre id="pqMsg">${esc(msg)}</pre></div>`;
    $('pqAbrirC').onclick = () => api('/api/paquetes-carpeta', { archivo: r.archivo });
    $('pqCopiarM').onclick = () => navigator.clipboard.writeText(msg).then(() => toast('✓ Mensaje copiado: pégalo en WhatsApp junto al .zip'));
    toast('📦 Paquete listo para mandar');
  }

  document.head.insertAdjacentHTML('beforeend', `<style>
  .pq-secc { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; }
  .pq-secc button { text-align: left; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--card); color: var(--txt); cursor: pointer; display: flex; flex-direction: column; gap: 2px; position: relative; }
  .pq-secc button small { color: var(--mut); font-size: 12px; }
  .pq-secc button.on { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, var(--card)); }
  .pq-secc button.lleno::after { content: '✓ incluido'; position: absolute; right: 10px; top: 10px; font-size: 11px; color: var(--ok); font-weight: 600; }
  .pq-tab[hidden] { display: none; }
  .pq-est { display: grid; grid-template-columns: 360px 1fr; gap: 14px; align-items: start; }
  .pq-estcfg { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .pq-estvista { padding: 14px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .pq-inc { display: flex; gap: 10px; align-items: flex-start; cursor: pointer; } .pq-inc span { display: flex; flex-direction: column; } .pq-inc small { color: var(--mut); font-size: 12.5px; }
  .pq-lab { font-size: 12px; color: var(--mut); font-weight: 600; margin-top: 4px; } .pq-lab small { font-weight: 400; }
  .pq-temas { display: flex; flex-wrap: wrap; gap: 6px; }
  .pq-temas button, .pq-altipos button { padding: 6px 11px; border-radius: 99px; border: 1px solid var(--line-2); background: var(--bg-2); color: var(--txt); cursor: pointer; font-size: 12.5px; }
  .pq-temas button.on, .pq-altipos button.on { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 22%, var(--bg-2)); }
  .pq-altipos { display: flex; flex-wrap: wrap; gap: 5px; flex: 1; }
  .pq-cols { display: flex; flex-wrap: wrap; gap: 6px; }
  .pq-colc { display: inline-flex; gap: 6px; align-items: center; padding: 4px 10px 4px 6px; border: 1px solid var(--line-2); border-radius: 99px; font-size: 12.5px; cursor: pointer; }
  .pq-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; } .pq-2 label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--mut); }
  .pq-css summary { cursor: pointer; color: var(--mut); font-size: 13px; } .pq-css p { color: var(--mut); font-size: 12.5px; margin: 8px 0; }
  .pq-css textarea { width: 100%; min-height: 200px; background: var(--bg); color: var(--txt); border: 1px solid var(--line-2); border-radius: 8px; padding: 8px; font: 12px/1.45 "Cascadia Mono", Consolas, monospace; resize: vertical; }
  .pq-nota { color: var(--mut); font-size: 12.5px; margin: 0; }
  .pq-ovs { position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 10px; background: radial-gradient(ellipse at 30% 20%, #3b4a6b, #141824 70%); }
  .pq-lienzo { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; }
  .pq-ovs iframe { position: absolute; border: 0; pointer-events: none; background: transparent; }
  .pq-almarco { position: relative; width: 100%; aspect-ratio: 600 / 240; overflow: hidden; border-radius: 10px; background: radial-gradient(ellipse at 30% 20%, #3b4a6b, #141824 70%); container-type: inline-size; }
  .pq-almarco iframe { position: absolute; left: 0; top: 0; width: 600px; height: 240px; border: 0; transform-origin: 0 0; transform: scale(calc(100cqw / 600px)); }
  @media (max-width: 1100px) { .pq-est { grid-template-columns: 1fr; } }
  .pq-grid { display: grid; grid-template-columns: 230px 1fr; gap: 16px; align-items: start; }
  .pq-lista { display: flex; flex-direction: column; gap: 8px; position: sticky; top: 10px; }
  .pq-it { display: flex; gap: 10px; align-items: center; text-align: left; padding: 8px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--card); color: var(--txt); cursor: pointer; }
  .pq-it.on { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 12%, var(--card)); }
  .pq-it .tx { display: flex; flex-direction: column; min-width: 0; } .pq-it b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .pq-it small { color: var(--mut); }
  .pq-mini { width: 54px; height: 31px; flex: none; border-radius: 6px; background: linear-gradient(135deg, #2a1450, #7a2f5c) center / cover; }
  .pq-vacio { text-align: center; padding: 40px; display: flex; flex-direction: column; align-items: center; gap: 8px; } .pq-vacio p { color: var(--mut); max-width: 460px; }
  .pq-cab { display: flex; gap: 10px; align-items: flex-end; flex-wrap: wrap; padding: 12px 14px; }
  .pq-cab label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--mut); flex: 1; min-width: 140px; }
  .pq input:not([type=checkbox]):not([type=color]):not([type=range]):not([type=file]), .pq select { background: var(--bg); color: var(--txt); border: 1px solid var(--line-2); border-radius: 8px; padding: 7px 9px; font: inherit; }
  .pq input[type=color] { width: 44px; height: 28px; padding: 0; border: 0; background: none; cursor: pointer; }
  .pq-ver { padding: 7px 10px; border-radius: 8px; background: var(--bg); color: var(--mut); font-weight: 600; }
  .pq-tabs { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 12px 0; } .pq-ayuda { color: var(--mut); font-size: 12.5px; margin-left: auto; }
  .pq-trabajo { display: grid; grid-template-columns: 1fr 320px; gap: 14px; align-items: start; }
  .pq-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .pq-lienzo { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; background: repeating-conic-gradient(#1a1d25 0 25%, #14161c 0 50%) 0 0 / 24px 24px; box-shadow: 0 0 0 1px var(--line-2); }
  .pq-lienzo.v { aspect-ratio: 9 / 16; width: auto; height: min(78vh, 900px); margin: 0 auto; }
  .pq-lienzo iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; pointer-events: none; }
  .pq-capa { position: absolute; inset: 0; }
  .pq-caja { position: absolute; outline: 1.5px dashed rgba(255, 255, 255, .45); outline-offset: -1px; cursor: move; touch-action: none; }
  .pq-caja:hover { outline-color: #fff; background: rgba(124, 92, 255, .08); }
  .pq-caja.sel { outline: 2px solid var(--acc); background: rgba(124, 92, 255, .12); z-index: 5; }
  .pq-caja.fuera { opacity: .35; outline-style: dotted; }
  .pq-caja .et { position: absolute; left: -1px; top: -20px; font-size: 11px; padding: 1px 6px; border-radius: 5px 5px 0 0; background: rgba(0, 0, 0, .65); color: #fff; white-space: nowrap; pointer-events: none; display: none; }
  .pq-caja:hover .et, .pq-caja.sel .et { display: block; } .pq-caja.sel .et { background: var(--acc); }
  .pq-caja .tam { position: absolute; right: -6px; bottom: -6px; width: 12px; height: 12px; border-radius: 3px; background: var(--acc); cursor: nwse-resize; display: none; }
  .pq-caja.sel .tam { display: block; }
  .pq-vaciov { position: absolute; inset: auto 16px 16px; padding: 14px; border-radius: 12px; background: rgba(10, 11, 15, .88); display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
  .pq-vaciov span { color: var(--mut); font-size: 13px; } .pq-vaciov[hidden] { display: none; }
  .pq-fondo, .pq-exp { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; padding: 12px 14px; }
  .pq-fondo .tx, .pq-exp .tx { flex: 1; min-width: 220px; display: flex; flex-direction: column; } .pq-fondo .tx span, .pq-exp .tx span { color: var(--mut); font-size: 12.5px; }
  .pq-fprev { width: 96px; height: 54px; border-radius: 8px; background: var(--bg) center / cover; display: grid; place-items: center; font-size: 22px; box-shadow: 0 0 0 1px var(--line-2); }
  .pq-fondo .bts, .pq-exp .bts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .pq-add { padding: 12px 14px; } .pq-piezas { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .pq-piezas button { display: inline-flex; gap: 6px; align-items: center; padding: 7px 11px; border-radius: 9px; border: 1px solid var(--line-2); background: var(--bg-2); color: var(--txt); cursor: pointer; font-weight: 500; }
  .pq-piezas button:hover { border-color: var(--acc); }
  #pqHecho { width: 100%; } .pq-ok { margin-top: 4px; padding: 12px; border-radius: 10px; background: color-mix(in srgb, var(--ok) 10%, var(--bg)); border: 1px solid color-mix(in srgb, var(--ok) 40%, transparent); }
  .pq-ok small { color: var(--mut); } .pq-ok pre { white-space: pre-wrap; font: 12.5px/1.45 inherit; color: var(--mut); margin: 10px 0 0; } .pq-ok .mal { color: var(--warn); margin: 6px 0; }
  .pq-props { padding: 14px; display: flex; flex-direction: column; gap: 12px; position: sticky; top: 10px; max-height: calc(100vh - 40px); overflow: auto; }
  .pq-nada { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; color: var(--mut); padding: 10px 0; } .pq-nada b { color: var(--txt); }
  .pq-capas { display: flex; flex-direction: column; gap: 4px; width: 100%; margin-top: 8px; }
  .pq-capas button { text-align: left; padding: 6px 10px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--bg-2); color: var(--txt); cursor: pointer; }
  .pq-ph { display: flex; gap: 10px; align-items: center; } .pq-ph .ic { font-size: 26px; } .pq-ph small { display: block; color: var(--mut); font-size: 12px; }
  .pq-bts { display: flex; gap: 6px; flex-wrap: wrap; } .pq-bts .btn { padding: 5px 9px; font-size: 12.5px; }
  .pq-sec { display: flex; flex-direction: column; gap: 5px; } .pq-sec > span, .pq-r span { font-size: 12px; color: var(--mut); font-weight: 600; }
  .pq-sec select, .pq-sec input:not([type=checkbox]):not([type=color]) { width: 100%; }
  .pq-en { display: flex; gap: 10px; flex-wrap: wrap; } .pq-en label { display: inline-flex; gap: 5px; align-items: center; font-size: 13px; }
  .pq-fila { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .pq-cl { width: 22px; height: 22px; border-radius: 50%; border: 2px solid var(--line-2); cursor: pointer; padding: 0; }
  .pq-r { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; } .pq-r span { grid-column: 1 / -1; } .pq-r output { font-size: 12px; color: var(--mut); min-width: 36px; text-align: right; }
  .pq-mas summary { cursor: pointer; color: var(--mut); font-size: 12.5px; margin-bottom: 6px; } .pq-mas[open] { display: flex; flex-direction: column; gap: 8px; }
  .pq-pos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; } .pq-pos label { display: flex; flex-direction: column; font-size: 11px; color: var(--mut); gap: 2px; } .pq-pos input { width: 100%; }
  @media (max-width: 1250px) { .pq-trabajo { grid-template-columns: 1fr; } .pq-props { position: static; max-height: none; } }
  </style>`);
})();

// ---------- página Estudio (solo en tu versión): editar los temas del catálogo sin tocar código ----------
// Colores, letra, forma, imágenes y textos de cada tema de catalogo-fuente/, con la vista previa de los overlays de verdad.
// Guardar lo instala en esta app; para que salga en Módulos de todos, se suben los cambios con GitHub Desktop.
// Usa lo del script principal: $, esc, api, toast, ir. El servidor está en estudio.js.
(function () {
  let PRIV = false, LISTA = [], BASES = {}, ID = null, M = null, E = null, ED = false, IMGS = {}, VISTA = false, HIST = [], SUCIO = false, FMT = 'h', MODO = 'ov', TAB = 'col';
  const TXT = { follow: 'Nuevo seguidor', sub: 'Suscripción', subs: 'Subs regaladas', gift: 'Regalo', raid: 'Raid / Host', canje: 'Canje' };
  const RAN = { logo: ['Logo', 'Sale en las pantallas de inicio, pausa y fin · PNG'], fondo: ['Fondo de pantallas', 'Inicio, pausa y fin · 1920×1080'], fondov: ['Fondo vertical', 'Las pantallas en TikTok · 1080×1920'],
    marco: ['Marco de cámara', 'PNG con el centro transparente'], icono: ['Icono de alertas', 'Sustituye el dibujito de las alertas · PNG o GIF'] };
  const PALETAS = [['#d4a74a', '#f3e2b5', '#151210', '#f3e2b5'], ['#ff4fa3', '#8b6cff', '#1a0f1f', '#ffe3f1'], ['#25f4ee', '#fe2c55', '#0b1418', '#e6fffe'], ['#53fc18', '#b6ff8f', '#0b0d0a', '#eaffdf'],
    ['#9146ff', '#ff8af0', '#120c1f', '#efe6ff'], ['#ff6b35', '#ffd166', '#1c0f08', '#ffe8dc'], ['#4cc9f0', '#4361ee', '#0b1220', '#e8f4ff'], ['#ffffff', '#9aa0b4', '#0d0e11', '#f3f4f6']];
  const CAM = 'estilo=tema&nombre=%40tu_canal&envivo=1&donde=abajo-izq';
  const CAM_EST = [['', 'El que traiga el tema'], ['cristal', '🧊 Cristal'], ['tema', '▭ Línea de color'], ['minimo', '▫ Mínimo (línea blanca fina)'], ['doble', '═ Doble línea'], ['neon', '💡 Neón'], ['esquinas', '⌜⌟ Solo esquinas'], ['degradado', '🌈 Degradado que gira'], ['retro', '👾 Retro'], ['imagen', '🖼️ Mi imagen de marco']];
  // dónde va cada overlay en la vista previa (lienzo 1920×1080 o 1080×1920)
  const ESC = {
    h: [['meta', 24, 24, 420, 150], ['top', 24, 190, 420, 300, 'n=3&ultimo=0'], ['camara', 1396, 4, 520, 340, CAM + '&forma=horizontal'], ['alertas', 660, 24, 600, 240, 'vista=1'], ['chat', 1476, 560, 420, 470, 'max=6'], ['musica', 24, 900, 520, 150], ['redes', 760, 985, 400, 80]],
    v: [['camara', 90, 150, 900, 1420, CAM + '&forma=vertical'], ['meta', 20, 240, 500, 170], ['top', 560, 240, 500, 250, 'n=3&ultimo=0'], ['alertas', 190, 560, 700, 280, 'vista=1'], ['chat', 20, 1250, 620, 280, 'max=4'], ['musica', 20, 1560, 640, 160], ['redes', 680, 1600, 380, 84]],
  };

  fetch('/api/edicion').then(r => r.json()).then(d => d.edicion === 'mio' && fetch('/api/estudio')).then(r => r && r.json()).then(d => { if (d && d.disponible) montar(); }).catch(() => {});

  function montar() {
    const css = document.createElement('style'); css.textContent = ESTILO; document.head.appendChild(css);
    const fl = document.createElement('link'); fl.rel = 'stylesheet'; fl.href = '/overlay/fuentes/fuentes.css'; document.head.appendChild(fl);
    const b = document.createElement('button'); b.dataset.p = 'estudio'; b.className = 'es-nav';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>Estudio <span class="es-solo">SOLO TÚ</span>';
    b.onclick = () => { ir('estudio'); cargar(); };
    document.getElementById('nav').appendChild(b);
    const s = document.createElement('section'); s.className = 'page es'; s.id = 'p-estudio';
    s.innerHTML = `<header class="es-cab"><div class="tx"><h1>🛠 Estudio de paquetes</h1><p>Crea y edita los estilos sin tocar código</p></div>
        <div class="es-paq"><span class="dot" id="esDot"></span><select id="esSel"></select><span class="es-vis" id="esVis"></span></div>
        <button class="btn" id="esNuevo">＋ Nuevo</button><button class="btn" id="esDup">⧉ Duplicar</button>
        <span class="es-sucio" id="esSucio"></span><button class="btn pri" id="esGuardar">💾 Guardar</button></header>
      <div class="es-cuerpo"><aside class="es-aj">
          <div class="es-tabs" id="esTabs">${[['col', '🎨', 'Colores'], ['let', '🔤', 'Letra'], ['cam', '📷', 'Cámara'], ['img', '🖼️', 'Imágenes'], ['tex', '✍️', 'Textos'], ['dat', 'ℹ️', 'Datos']].map(([k, i, n]) => `<button data-t="${k}"><span>${i}</span>${n}</button>`).join('')}</div>
          <div id="esFijo" class="es-fijo" hidden>🔒 Este tema viene con la app. Pulsa <b>⧉ Duplicar</b> para hacer tu versión y cambiarla.</div>
          <div id="esPanel"></div></aside>
        <section class="es-vista">
          <div class="es-vbar"><div class="seg" id="esFmt"><button data-v="h">🖥 Horizontal</button><button data-v="v">📱 Vertical</button></div>
            <div class="seg" id="esModo"><button data-v="ov">Overlays</button><button data-v="pant">Pantalla de inicio</button></div>
            <div class="seg" id="esFondo"><button data-v="osc">Juego oscuro</button><button data-v="cla">Juego claro</button></div>
            <span style="flex:1"></span><button class="btn" id="esProbar">🔔 Probar alerta</button><button class="btn" id="esRep">▶ Repetir</button></div>
          <div class="es-lienzo" id="esLienzo"><div class="es-escena" id="esEscena"></div></div>
          <div class="es-abajo"><div class="es-exp"><h3>📦 Exportar para un cliente</h3><p>Crea un paquete .zip con este estilo. Se lo mandas por Discord y lo instala con un clic en Módulos → Importar.</p>
              <div class="fila"><input type="text" id="esCliente" maxlength="60" placeholder="Nombre del cliente (ej. NicoPlays)"><button class="btn es-dis" id="esExp">📦 Crear paquete</button></div><div id="esExpOk"></div></div>
            <div class="es-hist"><h3>Cambios guardados</h3><div id="esHist"></div></div></div>
        </section></div>`;
    document.getElementById('p-modulos').after(s);
    $('esSel').onchange = () => abrir($('esSel').value);
    $('esNuevo').onclick = () => nuevo(false); $('esDup').onclick = () => nuevo(true);
    $('esGuardar').onclick = guardar; $('esExp').onclick = exportar;
    $('esTabs').onclick = e => { const b = e.target.closest('button'); if (b) { TAB = b.dataset.t; panel(); if (TAB === 'cam') camVista(); } };
    seg('esFmt', v => { FMT = v; escena(); }); seg('esModo', v => { MODO = v; escena(); }); seg('esFondo', v => $('esLienzo').classList.toggle('claro', v === 'cla'));
    $('esProbar').onclick = probarAlerta; $('esRep').onclick = escena;
    addEventListener('resize', ajustar);
    addEventListener('message', ev => { if (ev.data && ev.data.alertasVista === 'lista') probarAlerta(); });
    addEventListener('beforeunload', e => { if (SUCIO) { e.preventDefault(); e.returnValue = ''; } });
  }
  function seg(id, fn) {
    const s = $(id); s.querySelector('button').classList.add('on');
    s.onclick = e => { const b = e.target.closest('button'); if (!b) return; s.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); };
  }
  async function cargar() {
    const d = await (await fetch('/api/estudio')).json(); LISTA = d.paquetes; BASES = d.bases;
    const priv = LISTA.filter(x => x.editable && x.privado), mios = LISTA.filter(x => x.editable && !x.privado), serie = LISTA.filter(x => !x.editable);
    const grupo = (n, l, extra = '') => l.length ? `<optgroup label="${n}">${l.map(x => `<option value="${x.id}">${esc(x.nombre)}${extra}</option>`).join('')}</optgroup>` : '';
    $('esSel').innerHTML = grupo('🔒 Privados (solo tú y tus clientes)', priv) + grupo('🌐 Públicos (Módulos de todos)', mios) + grupo('De serie (duplica para editar)', serie, ' · de serie');
    const g = localStorage.getItem('esAbierto');
    if (!ID) abrir(LISTA.some(x => x.id === g) ? g : (mios[0] || LISTA[0])?.id); else $('esSel').value = ID;
  }
  async function abrir(id) {
    if (!id) return;
    if (SUCIO && id !== ID && !confirm('Tienes cambios sin guardar en este tema. ¿Salir sin guardarlos?')) { $('esSel').value = ID; return; }
    const r = await (await fetch('/api/estudio/' + id)).json(); if (r.error) return toast('⚠ ' + r.error);
    ID = id; M = r.modulo; E = r.estudio; ED = r.editable; IMGS = r.imagenes; VISTA = r.vista; HIST = r.historial; PRIV = r.privado;
    vis();
    localStorage.setItem('esAbierto', id); $('esSel').value = id; sucio(false);
    $('esFijo').hidden = ED; $('esGuardar').disabled = !ED; $('esExp').disabled = !ED;
    $('esDot').style.background = M.fondo || '#444';
    panel(); escena(); historial();
  }
  function sucio(v) { SUCIO = v; $('esSucio').textContent = v ? '● Cambios sin guardar' : ''; }
  // ---------- paneles de ajustes ----------
  const col = (k, n, d) => `<div class="f"><span>${n}<small>${d}</small></span><span class="es-col"><input type="color" data-c="${k}" value="${E[k] || '#888888'}"${E[k] ? '' : ' class="vacio"'}><button class="mini" data-q="${k}" title="Usar el del tema">↺</button></span></div>`;
  function panel() {
    $('esTabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === TAB));
    const P = $('esPanel'), dis = ED ? '' : ' disabled';
    if (TAB === 'col') P.innerHTML = `<div class="es-caja"><h3>Colores del tema</h3>
        ${col('c1', 'Color principal', 'Bordes, títulos y barras')}${col('c2', 'Segundo color', 'Detalles y degradados')}${col('cfondo', 'Fondo de las tarjetas', 'Detrás de la meta, el top, las alertas…')}${col('ctexto', 'Texto', 'Nombres y cifras')}
        <div class="es-sub">Paletas rápidas</div><div class="es-pal">${PALETAS.map((p, i) => `<button data-p="${i}" style="background:linear-gradient(135deg,${p[0]} 0 50%,${p[2]} 50%)" title="${p[0]}"></button>`).join('')}</div></div>
      <div class="es-caja"><h3>Forma</h3>
        <div class="f"><span>Esquinas<small>${E.esquinas == null ? 'Las del tema' : E.esquinas + ' px'}</small></span><input type="range" id="esEsq" min="0" max="30" value="${E.esquinas ?? 10}"${dis}></div>
        <div class="f"><span>Brillo alrededor<small>${E.brillo ? Math.round(E.brillo * 100) + '%' : 'Sin brillo'}</small></span><input type="range" id="esBri" min="0" max="1" step="0.05" value="${E.brillo}"${dis}></div></div>`;
    if (TAB === 'let') {
      const opts = sel => Fuentes.GRUPOS.map(g => { const l = Fuentes.LISTA.filter(f => f.g === g); return l.length ? `<optgroup label="${g}">${l.map(f => `<option value="${f.id}"${f.id === sel ? ' selected' : ''}>${esc(f.n)}</option>`).join('')}</optgroup>` : ''; }).join('');
      const fam = id => (Fuentes.buscar(id) || {}).fam || 'inherit';
      P.innerHTML = `<div class="es-caja"><h3>Letra</h3>
        <div class="f col"><span>Letra del texto</span><select id="esF1"${dis}><option value="">La del tema</option>${opts(E.fuente)}</select></div>
        <div class="es-mues" style="font-family:${fam(E.fuente)}">valen.gg · ya llegué 🔥 · 3.200 / 5.000</div>
        <div class="f col"><span>Letra de los títulos</span><select id="esF2"${dis}><option value="">La misma que el texto</option>${opts(E.fuentet)}</select></div>
        <div class="es-mues grande" style="font-family:${fam(E.fuentet || E.fuente)}">NUEVO SEGUIDOR · NicoPlays</div></div>`;
    }
    if (TAB === 'cam') {
      const C = E.camara, tri = (k, n) => `<div class="f"><span>${n}</span><select data-cam="${k}"${dis}>${[['', 'Lo del tema'], ['1', 'Sí'], ['0', 'No']].map(([v, t]) => `<option value="${v}"${C[k] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
      const cc = (k, n) => `<div class="f"><span>${n}<small>${C[k] ? C[k] : 'Los colores del tema'}</small></span><span class="es-col"><input type="color" data-camc="${k}" value="${C[k] || E[k] || '#ffffff'}"${C[k] ? '' : ' class="vacio"'}${dis}><button class="mini" data-camq="${k}" title="Usar los del tema"${dis}>↺</button></span></div>`;
      P.innerHTML = `<div class="es-caja"><h3>Marco de la cámara</h3><p class="es-nota">Es el marco que sale cuando eligen «🎨 Como mis overlays» en la cámara. Míralo en horizontal y en vertical (TikTok).</p>
        <div class="f col"><span>Estilo</span><select data-cam="estilo"${dis}>${CAM_EST.map(([v, t]) => `<option value="${v}"${C.estilo === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
        ${cc('c1', 'Color del borde')}${cc('c2', 'Segundo color')}
        <div class="f"><span>Grosor<small>${C.g == null ? 'El del tema' : C.g + ' px'}</small></span><span class="es-col"><input type="range" id="esCamG" min="1" max="20" value="${C.g ?? 6}"${dis}><button class="mini" data-camq="g" title="El del tema"${dis}>↺</button></span></div>
        <div class="f"><span>Esquinas<small>${C.r == null ? 'Las del tema' : C.r === 'tarjetas' ? 'Igual que las tarjetas' : C.r + ' px'}</small></span><span class="es-col"><input type="range" id="esCamR" min="0" max="60" value="${typeof C.r === 'number' ? C.r : 18}"${dis}><button class="mini" id="esCamRT" title="Igual que las tarjetas"${dis}>▢</button><button class="mini" data-camq="r" title="Las del tema"${dis}>↺</button></span></div>
        ${tri('brillo', 'Resplandor')}${tri('animar', 'Animación')}
        <div class="f"><span>Cartel del nombre</span><select data-cam="chip"${dis}>${[['', 'Lo del tema'], ['tarjeta', 'Como las tarjetas'], ['color', 'Del color del marco']].map(([v, t]) => `<option value="${v}"${C.chip === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <div class="es-caja"><h3>Imagen de marco (opcional)</h3><p class="es-nota">Un PNG con el centro transparente se pone encima. Elige «🖼️ Mi imagen de marco» arriba para que salga solo la imagen.</p>
        <div class="es-imgs">${['marco'].map(k => { const [n, d] = RAN[k]; return `<label class="es-img${IMGS[k] ? ' hay' : ''}" data-r="${k}"><span class="mini" style="${IMGS[k] ? `background-image:url('/overlay/estudio-vista/${ID}/${IMGS[k]}?t=${Date.now()}')` : ''}">${IMGS[k] ? '' : '＋'}</span><b>${n}</b><small>${d}</small><input type="file" accept="image/png,image/gif,image/webp" hidden${dis}>${IMGS[k] && ED ? `<button class="mini-x" data-x="${k}" title="Quitar">✕</button>` : ''}</label>`; }).join('')}</div></div>`;
    }
    if (TAB === 'img') P.innerHTML = `<div class="es-caja"><h3>Imágenes · arrastra o toca para cambiar</h3><div class="es-imgs">${Object.entries(RAN).map(([k, [n, d]]) => `
        <label class="es-img${IMGS[k] ? ' hay' : ''}" data-r="${k}"><span class="mini" style="${IMGS[k] ? `background-image:url('/overlay/estudio-vista/${ID}/${IMGS[k]}?t=${Date.now()}')` : ''}">${IMGS[k] ? '' : '＋'}</span><b>${n}</b><small>${d}</small>
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden${dis}>${IMGS[k] && ED ? `<button class="mini-x" data-x="${k}" title="Quitar">✕</button>` : ''}</label>`).join('')}</div></div>`;
    if (TAB === 'tex') P.innerHTML = `<div class="es-caja"><h3>Textos de las alertas</h3><p class="es-nota">Vacío = el de siempre. Ej.: «¡Nuevo miembro del clan!» en vez de «Nuevo seguidor».</p>
        ${Object.entries(TXT).map(([k, n]) => `<div class="f"><span>${n}</span><input type="text" data-tx="${k}" maxlength="40" placeholder="${n}" value="${esc(E.textos[k] || '')}"${dis}></div>`).join('')}</div>`;
    if (TAB === 'dat') P.innerHTML = `<div class="es-caja"><h3>Datos del tema</h3>
        <div class="f"><span>Nombre</span><input type="text" id="esNom" maxlength="40" value="${esc(M.nombre)}"${dis}></div>
        <div class="f"><span>Versión<small>Sube sola al guardar</small></span><input type="text" id="esVer" maxlength="14" value="${esc(M.version)}" style="max-width:90px"${dis}></div>
        <div class="f col"><span>Descripción<small>La que se ve en Módulos</small></span><input type="text" id="esDesc" maxlength="160" value="${esc(M.descripcion)}"${dis}></div>
        <div class="f col"><span>Quién lo puede ver</span><div class="seg es-visseg"><button data-pv="1" class="${PRIV ? 'on' : ''}"${dis}>🔒 Privado</button><button data-pv="0" class="${PRIV ? '' : 'on'}"${dis}>🌐 Público</button></div>
          <small class="es-nota" style="margin:6px 0 0">${PRIV ? 'Se guarda en tu carpeta de AlAire, fuera del proyecto: no sale en GitHub ni en Módulos. Para clientes o pruebas.' : 'Está en catalogo-fuente: al subirlo con GitHub Desktop sale en Módulos para todos y se ve en GitHub.'}</small></div>
        <div class="f"><span>Basado en</span><b>${E.base === 'propio' ? 'Su propio CSS' : BASES[E.base] || E.base}</b></div></div>
      <div class="es-caja"><h3>Imagen de la tienda</h3><p class="es-nota">La tarjeta que se ve en Módulos. PNG, mejor 1280×720 (puedes hacer una captura de la vista previa).</p>
        <label class="es-img ancha${VISTA ? ' hay' : ''}" data-r="vista"><span class="mini" style="${VISTA ? `background-image:url('/api/estudio/${ID}/vista.png?t=${Date.now()}')` : ''}">${VISTA ? '' : '＋'}</span><b>Vista previa</b><small>PNG</small><input type="file" accept="image/png" hidden${dis}></label></div>`;
    enlazar();
  }
  function enlazar() {
    const P = $('esPanel');
    P.querySelectorAll('[data-c]').forEach(i => { i.disabled = !ED; i.oninput = () => { E[i.dataset.c] = i.value; i.classList.remove('vacio'); cambio(); }; });
    P.querySelectorAll('[data-q]').forEach(b => { b.disabled = !ED; b.onclick = () => { E[b.dataset.q] = ''; panel(); cambio(); }; });
    P.querySelectorAll('[data-p]').forEach(b => { b.disabled = !ED; b.onclick = () => { const p = PALETAS[b.dataset.p]; Object.assign(E, { c1: p[0], c2: p[1], cfondo: p[2], ctexto: p[3] }); panel(); cambio(); }; });
    if ($('esEsq')) { $('esEsq').oninput = e => { E.esquinas = +e.target.value; e.target.previousElementSibling.querySelector('small').textContent = E.esquinas + ' px'; cambio(); };
      $('esBri').oninput = e => { E.brillo = +e.target.value; e.target.previousElementSibling.querySelector('small').textContent = E.brillo ? Math.round(E.brillo * 100) + '%' : 'Sin brillo'; cambio(); }; }
    if ($('esF1')) { $('esF1').onchange = e => { E.fuente = e.target.value; panel(); cambio(); }; $('esF2').onchange = e => { E.fuentet = e.target.value; panel(); cambio(); }; }
    // cámara
    const C = E.camara;
    P.querySelectorAll('[data-cam]').forEach(s => s.onchange = () => { C[s.dataset.cam] = s.value; if (s.dataset.cam === 'estilo' && FMT) camVista(); cambio(); });
    P.querySelectorAll('[data-camc]').forEach(i => i.oninput = () => { C[i.dataset.camc] = i.value; i.classList.remove('vacio'); cambio(); });
    P.querySelectorAll('[data-camq]').forEach(b => b.onclick = () => { const k = b.dataset.camq; C[k] = k === 'g' || k === 'r' ? null : ''; panel(); cambio(); });
    if ($('esCamG')) {
      $('esCamG').oninput = e => { C.g = +e.target.value; e.target.closest('.f').querySelector('small').textContent = C.g + ' px'; cambio(); };
      $('esCamR').oninput = e => { C.r = +e.target.value; e.target.closest('.f').querySelector('small').textContent = C.r + ' px'; cambio(); };
      $('esCamRT').onclick = () => { C.r = 'tarjetas'; panel(); cambio(); };
    }
    P.querySelectorAll('[data-tx]').forEach(i => i.oninput = () => { E.textos[i.dataset.tx] = i.value; cambio(); });
    P.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => visibilidad(b.dataset.pv === '1'));
    ['esNom', 'esVer', 'esDesc'].forEach(k => { if ($(k)) $(k).oninput = () => sucio(true); });
    P.querySelectorAll('.es-img').forEach(l => {
      const subir = f => f && subirImagen(l.dataset.r, f);
      l.querySelector('input').onchange = e => { subir(e.target.files[0]); e.target.value = ''; };
      l.ondragover = e => { if (!ED) return; e.preventDefault(); l.classList.add('drop'); }; l.ondragleave = () => l.classList.remove('drop');
      l.ondrop = e => { e.preventDefault(); l.classList.remove('drop'); if (ED) subir(e.dataTransfer.files[0]); };
    });
    P.querySelectorAll('[data-x]').forEach(b => b.onclick = async e => {
      e.preventDefault(); e.stopPropagation();
      const r = await api(`/api/estudio/${ID}/imagen/${b.dataset.x}/quitar`, {}); if (r.error) return toast('⚠ ' + r.error);
      IMGS = r.imagenes; panel(); vivo(true);
    });
  }
  async function subirImagen(r, f) {
    if (f.size > 25e6) return toast('⚠ Demasiado grande (máximo 25 MB)');
    toast('Subiendo ' + f.name + '…');
    const res = await fetch(`/api/estudio/${ID}/imagen/${r}`, { method: 'POST', body: f }).then(x => x.json()).catch(() => ({ error: 'No se pudo subir' }));
    if (res.error) return toast('⚠ ' + res.error);
    if (r === 'vista') VISTA = true; else IMGS = res.imagenes;
    panel(); vivo(true); toast('✓ Imagen puesta');
  }
  // ---------- vista previa en vivo ----------
  let tv;
  function cambio() { sucio(true); vivo(); }
  function vivo(ya) {
    clearTimeout(tv);
    tv = setTimeout(async () => {
      if (ED) await api(`/api/estudio/${ID}/borrador`, { estudio: E });
      $('esEscena').querySelectorAll('iframe').forEach(f => f.contentWindow?.postMessage('estudio-recargar', location.origin));
    }, ya ? 0 : 180);
  }
  async function escena() {
    if (!ID) return;
    if (ED) await api(`/api/estudio/${ID}/borrador`, { estudio: E });
    const W = FMT === 'v' ? 1080 : 1920, H = FMT === 'v' ? 1920 : 1080, s = $('esEscena');
    s.style.width = W + 'px'; s.style.height = H + 'px'; $('esLienzo').classList.toggle('vert', FMT === 'v');
    const q = x => `diseno=${ID}&estudio=1&${/demo=/.test(x || '') ? '' : 'demo=1&'}mudo=1&tarjetas=1&bordes=1${x ? '&' + x : ''}&t=${Date.now()}`;
    s.innerHTML = MODO === 'pant' ? `<iframe src="/overlay/pantalla.html?${q('demo=empezando')}" style="left:0;top:0;width:${W}px;height:${H}px"></iframe>`
      : ESC[FMT].map(([f, x, y, w, h, extra]) => `<iframe data-f="${f}" src="/overlay/${f}.html?${q(extra)}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></iframe>`).join('');
    $('esProbar').hidden = MODO === 'pant';
    ajustar();
  }
  function camVista() { if (MODO !== 'ov') { MODO = 'ov'; $('esModo').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === 'ov')); escena(); } }
  function ajustar() { const l = $('esLienzo'), s = $('esEscena'); if (!l || !s.style.width) return; s.style.transform = `scale(${l.clientWidth / parseInt(s.style.width)})`; }
  let tipoAl = 0;
  function probarAlerta() {
    const f = $('esEscena').querySelector('iframe[data-f="alertas"]'); if (!f) return;
    const tipo = ['follow', 'gift', 'sub', 'subs', 'big'][tipoAl++ % 5];
    f.contentWindow?.postMessage({ alertas: {}, tipo, ciclo: true }, location.origin);
  }
  // ---------- guardar, nuevo, exportar ----------
  async function guardar() {
    if (!ED) return;
    const datos = { nombre: $('esNom')?.value ?? M.nombre, version: $('esVer')?.value ?? M.version, descripcion: $('esDesc')?.value ?? M.descripcion };
    const r = await api(`/api/estudio/${ID}/guardar`, { estudio: E, datos }); if (r.error) return toast('⚠ ' + r.error);
    M.version = r.version; Object.assign(M, { nombre: datos.nombre, descripcion: datos.descripcion }); HIST = r.historial; sucio(false); historial();
    if (TAB === 'dat') panel();
    const o = $('esSel').querySelector(`option[value="${ID}"]`); if (o) o.textContent = M.nombre;
    toast(PRIV ? `✓ Guardado v${r.version} 🔒 (privado). Ya lo puedes elegir en tus overlays.` : `✓ Guardado v${r.version}. Ya lo puedes elegir en tus overlays. Para que salga en Módulos de todos, súbelo con GitHub Desktop.`);
  }
  async function nuevo(dup) {
    if (SUCIO && !confirm('Tienes cambios sin guardar. ¿Seguir sin guardarlos?')) return;
    const d = await dialogo(dup ? `Copia de «${M?.nombre || ''}»` : 'Tema nuevo', dup ? (M?.nombre || '') + ' 2' : '', dup ? PRIV : true); if (!d) return;
    const nombre = d.nombre, cuerpo = dup ? { nombre, desde: ID, privado: d.privado } : { nombre, base: 'clasico', privado: d.privado };
    const r = await api('/api/estudio-nuevo', cuerpo); if (r.error) return toast('⚠ ' + r.error);
    SUCIO = false; ID = null; await cargar(); abrir(r.id); toast('✓ Tema «' + nombre + '» creado');
  }
  function vis() { const v = $('esVis'); v.hidden = !ED; v.textContent = PRIV ? '🔒 Privado' : '🌐 Público'; v.className = 'es-vis' + (PRIV ? ' priv' : ''); }
  async function visibilidad(privado) {
    if (privado === PRIV) return;
    if (!privado && !confirm('¿Hacerlo público? Pasará a catalogo-fuente: cuando hagas Push con GitHub Desktop se verá en GitHub y saldrá en Módulos para todos.')) return;
    const r = await api(`/api/estudio/${ID}/privado`, { privado }); if (r.error) return toast('⚠ ' + r.error);
    PRIV = r.privado; HIST = r.historial; historial(); vis(); panel(); await cargar();
    toast(PRIV ? '🔒 Ahora es privado: ya no está en el proyecto. Si lo habías subido antes, en GitHub Desktop verás que se borra: haz commit y Push para quitarlo de GitHub.' : '🌐 Ahora es público: súbelo con GitHub Desktop para que salga en Módulos.');
  }
  // ventanita para el nombre y si es privado (prompt() no funciona dentro de la app)
  function dialogo(titulo, nombre, privado) {
    return new Promise(fin => {
      const d = document.createElement('div'); d.className = 'es-dlg';
      d.innerHTML = `<form><h3>${esc(titulo)}</h3><label>Nombre<input type="text" maxlength="40" required value="${esc(nombre)}"></label>
        <div class="es-dlg-op"><label><input type="radio" name="pv" value="1"${privado ? ' checked' : ''}><b>🔒 Privado</b><small>Para un cliente o para probar. No sale en GitHub ni en Módulos.</small></label>
        <label><input type="radio" name="pv" value="0"${privado ? '' : ' checked'}><b>🌐 Público</b><small>Va al catálogo: al subirlo, sale en Módulos para todos.</small></label></div>
        <div class="es-dlg-b"><button type="button" class="btn" data-no>Cancelar</button><button class="btn pri">Crear</button></div></form>`;
      document.body.appendChild(d);
      const i = d.querySelector('input[type=text]'); i.focus(); i.select();
      const cerrar = v => { d.remove(); fin(v); };
      d.querySelector('[data-no]').onclick = () => cerrar(null);
      d.onclick = e => { if (e.target === d) cerrar(null); };
      d.onkeydown = e => { if (e.key === 'Escape') cerrar(null); };
      d.querySelector('form').onsubmit = e => { e.preventDefault(); const n = i.value.trim(); if (n) cerrar({ nombre: n, privado: d.querySelector('input[name=pv]:checked').value === '1' }); };
    });
  }
  async function exportar() {
    if (!ED) return;
    const cliente = $('esCliente').value.trim(); if (!cliente) return toast('Escribe el nombre del cliente');
    $('esExp').disabled = true;
    const r = await api(`/api/estudio/${ID}/exportar`, { cliente }); $('esExp').disabled = false;
    if (r.error) return toast('⚠ ' + r.error);
    HIST = r.historial; historial();
    $('esExpOk').innerHTML = `<div class="es-ok">✓ Listo: <b>${esc(r.nombre)}</b> <button class="btn" id="esAbrirZip">📂 Ver el archivo</button></div>`;
    $('esAbrirZip').onclick = () => api('/api/paquetes-carpeta', { archivo: r.archivo });
  }
  function historial() {
    const hace = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' }); };
    $('esHist').innerHTML = HIST.length ? HIST.slice(0, 6).map(h => `<div><span>${esc(h.texto)}</span><i>${hace(h.t)}</i></div>`).join('') : '<p class="es-nota">Todavía nada.</p>';
  }

  const ESTILO = `
  #p-estudio select, #p-estudio input[type=text] { background: var(--bg); border: 1px solid var(--line-2); color: var(--txt); padding: 8px 10px; border-radius: 9px; font: inherit; }
  #p-estudio select:focus, #p-estudio input:focus { outline: none; border-color: var(--acc); }
  #p-estudio .es-paq select { border: 0; background: none; font-weight: 700; min-width: 150px; padding: 4px; }
  .es-vis { font-size: 11px; font-weight: 700; padding: 3px 8px; border-radius: 99px; background: rgba(83, 252, 24, .12); color: #9dff7a; white-space: nowrap; }
  .es-vis.priv { background: rgba(255, 207, 107, .14); color: #ffd98a; }
  .es-visseg { display: flex; } .es-visseg button { flex: 1; }
  .es-dlg { position: fixed; inset: 0; z-index: 100; background: rgba(0, 0, 0, .55); display: grid; place-items: center; }
  .es-dlg form { width: min(440px, 92vw); background: var(--panel, #16171d); border: 1px solid var(--line-2, #333); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
  .es-dlg h3 { margin: 0; font-size: 17px; } .es-dlg form > label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: var(--mut); }
  .es-dlg input[type=text] { background: var(--bg); border: 1px solid var(--line-2); color: var(--txt); padding: 9px 11px; border-radius: 9px; font: inherit; }
  .es-dlg-op { display: grid; gap: 8px; } .es-dlg-op label { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; align-items: center; border: 1px solid var(--line); border-radius: 11px; padding: 10px 12px; cursor: pointer; }
  .es-dlg-op label:has(input:checked) { border-color: var(--acc, #8b6cff); background: rgba(139, 108, 255, .08); } .es-dlg-op small { grid-column: 2; color: var(--mut); font-size: 12px; }
  .es-dlg-b { display: flex; justify-content: flex-end; gap: 8px; }
  #nav .es-nav { margin-top: 10px; border-top: 1px solid var(--line); padding-top: 12px; }
  .es-solo { margin-left: auto; font-size: 9.5px; font-weight: 800; letter-spacing: .06em; padding: 2px 7px; border-radius: 99px; background: linear-gradient(135deg, #8b6cff, #e0459b); color: #fff; }
  #p-estudio.on { display: flex; flex-direction: column; height: 100%; padding: 0; overflow: hidden; }
  .es-cab { display: flex; align-items: center; gap: 10px; padding: 16px 22px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
  .es-cab .tx { flex: 1; min-width: 220px; } .es-cab h1 { margin: 0; font-size: 20px; } .es-cab p { margin: 2px 0 0; color: var(--mut); font-size: 12.5px; }
  .es-paq { display: flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 11px; padding: 4px 6px 4px 12px; }
  .es-paq .dot { width: 14px; height: 14px; border-radius: 50%; border: 1px solid #fff4; flex: none; }
  .es-paq select { border: 0; background: none; font-weight: 700; min-width: 150px; }
  .es-sucio { font-size: 12px; color: #ffcf6b; }
  .es-cuerpo { flex: 1; display: grid; grid-template-columns: 340px 1fr; min-height: 0; }
  .es-aj { border-right: 1px solid var(--line); overflow: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
  .es-tabs { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; padding: 4px; border-radius: 11px; border: 1px solid var(--line); }
  .es-tabs button { background: none; border: 0; color: var(--mut); border-radius: 8px; padding: 7px 0; font: inherit; font-size: 11.5px; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .es-tabs button span { font-size: 16px; } .es-tabs button.on { background: rgba(255,255,255,.08); color: var(--txt, #fff); }
  .es-fijo { background: rgba(255, 207, 107, .1); border: 1px solid rgba(255, 207, 107, .35); color: #ffe2a3; border-radius: 11px; padding: 10px 12px; font-size: 13px; }
  .es-caja { border: 1px solid var(--line); border-radius: 13px; padding: 14px; margin-bottom: 12px; }
  .es-caja h3 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--mut); }
  .es-caja .f { display: flex; align-items: center; gap: 10px; padding: 7px 0; } .es-caja .f > span:first-child { flex: 1; } .es-caja .f small { display: block; color: var(--mut); font-size: 11.5px; }
  .es-caja .f.col { flex-direction: column; align-items: stretch; } .es-caja .f input[type=text] { max-width: 170px; } .es-caja .f.col input, .es-caja .f.col select { max-width: none; width: 100%; }
  .es-col { display: flex; gap: 4px; align-items: center; } .es-col input[type=color] { width: 44px; height: 32px; border: 1px solid var(--line); border-radius: 8px; background: none; padding: 2px; cursor: pointer; }
  .es-col input.vacio { opacity: .35; } .mini { background: none; border: 1px solid var(--line); color: var(--mut); border-radius: 7px; width: 26px; height: 26px; cursor: pointer; }
  .es-caja input[type=range] { width: 130px; }
  .es-sub { font-size: 12.5px; margin: 8px 0 6px; } .es-pal { display: flex; flex-wrap: wrap; gap: 6px; }
  .es-pal button { width: 30px; height: 30px; border-radius: 8px; border: 2px solid transparent; cursor: pointer; } .es-pal button:hover { border-color: #fff; }
  .es-mues { margin: 2px 0 10px; padding: 10px; border-radius: 9px; background: rgba(255,255,255,.04); font-size: 16px; } .es-mues.grande { font-size: 20px; }
  .es-imgs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .es-img { position: relative; border: 1.5px dashed #3a3d4a; border-radius: 10px; padding: 8px; text-align: center; font-size: 11.5px; color: var(--mut); cursor: pointer; display: block; }
  .es-img.ancha { max-width: 220px; } .es-img .mini { display: grid; place-items: center; width: 100%; height: 64px; border-radius: 7px; margin-bottom: 6px; font-size: 20px; border: 0;
    background: repeating-conic-gradient(#22232b 0 25%, #1a1b21 0 50%) 0 0 / 12px 12px; background-size: contain; background-position: center; background-repeat: no-repeat; }
  .es-img.hay .mini { background-color: #1a1b21; } .es-img b { display: block; color: var(--txt, #fff); font-size: 12.5px; } .es-img small { display: block; }
  .es-img.drop { border-color: #8b6cff; background: rgba(139, 108, 255, .08); }
  .mini-x { position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; border-radius: 50%; border: 0; background: #000a; color: #fff; cursor: pointer; }
  .es-nota { color: var(--mut); font-size: 12px; margin: 0 0 8px; }
  .es-vista { display: flex; flex-direction: column; min-width: 0; padding: 14px 18px; gap: 10px; overflow: auto; }
  .es-vbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .es-lienzo { position: relative; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; overflow: hidden; border: 1px solid var(--line); flex: none;
    background: radial-gradient(ellipse at 30% 40%, #3b4a62, #1c2333 60%, #11151f); }
  .es-lienzo.claro { background: radial-gradient(ellipse at 30% 40%, #e8eef8, #b9c6da 60%, #8fa0bb); }
  .es-lienzo.vert { aspect-ratio: 9 / 16; width: min(100%, 380px); align-self: center; }
  .es-escena { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
  .es-escena iframe { position: absolute; border: 0; background: transparent; }
  .es-abajo { display: grid; grid-template-columns: 1.3fr 1fr; gap: 12px; }
  .es-exp { background: linear-gradient(135deg, #1b1630, #1d1324); border: 1px solid #4a3a7a; border-radius: 13px; padding: 14px; }
  .es-exp h3 { margin: 0 0 4px; font-size: 15px; } .es-exp p { margin: 0 0 10px; color: var(--mut); font-size: 12.5px; }
  .es-exp .fila { display: flex; gap: 8px; flex-wrap: wrap; } .es-exp input { flex: 1; min-width: 160px; }
  .es-dis { background: #5865f2 !important; border-color: #5865f2 !important; color: #fff !important; font-weight: 700; }
  .es-ok { margin-top: 10px; font-size: 13px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .es-hist { border: 1px solid var(--line); border-radius: 13px; padding: 14px; font-size: 12.5px; }
  .es-hist h3 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--mut); }
  .es-hist #esHist > div { display: flex; justify-content: space-between; gap: 10px; padding: 5px 0; border-bottom: 1px solid #ffffff0d; } .es-hist #esHist > div:last-child { border: 0; } .es-hist i { font-style: normal; color: var(--mut); white-space: nowrap; }
  @media (max-width: 1100px) { .es-cuerpo { grid-template-columns: 300px 1fr; } .es-abajo { grid-template-columns: 1fr; } }`;
})();

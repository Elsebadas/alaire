// ---------- página Recompensas: un sonido / imagen / efecto propio por regalo, sub o canje ----------
// Usa lo del script principal del launcher: $, esc, api, toast, copiar. Y Sonidos (overlay/sonidos.js).
let REC = null, REC_SND = [], REGALOS = { tiktok: [], kick: [] };
const TIPO_REC = {
  regalo: '🎁 Regalo de TikTok', kicks: '🟩 Kicks de Kick', bits: '💜 Bits de Twitch', superchat: '💲 Super Chat de YouTube', sub: '⭐ Suscripción / miembro', subsregaladas: '🎉 Subs regaladas',
  canje: '🏆 Canje de puntos', follow: '➕ Seguidor nuevo', host: '📢 Host / raid',
};
// separadas por plataforma, como en Alertas: los regalos, Kicks, bits y Super Chats son de una sola; el resto se elige
const PLAT_REC = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' };
const SOLO_DE = { regalo: 'tiktok', kicks: 'kick', bits: 'twitch', superchat: 'youtube' };
const NO_EN = { canje: ['tiktok', 'youtube'], host: ['tiktok'], subsregaladas: ['tiktok'] }; // donde no existen
const PRIMERO = { tiktok: 'regalo', kick: 'kicks', twitch: 'bits', youtube: 'superchat' };
const tipoEn = (t, p) => SOLO_DE[t] ? SOLO_DE[t] === p : !(NO_EN[t] || []).includes(p);
const reglaEn = (r, p) => !p || tipoEn(r.tipo, p) && (SOLO_DE[r.tipo] || !r.plataforma || r.plataforma === 'ambas' || r.plataforma === p);
let REC_PLAT = PLAT_REC[localStorage.getItem('recPlat')] ? localStorage.getItem('recPlat') : '';
const REC_ABIERTA = new Set(); // reglas con un regalo elegido en las que pulsaste «Cambiar»
const EFECTO_REC = { ninguno: 'Sin efecto', ...Object.fromEntries(Object.entries(Efectos.lista).map(([k, v]) => [k, v.n])) };

// ideas para empezar cada especial (se pueden cambiar después)
const IDEAS = {
  halloween: [
    { tipo: 'canje', nombre: 'Susto', efecto: 'susto', sonido: 'susto', tarjeta: false, texto: '¡{user} te mandó un susto!' },
    { tipo: 'regalo', min: 30, efecto: 'calabazas', sonido: 'fantasma', texto: '🎃 {user} trae dulces' },
    { tipo: 'kicks', min: 100, efecto: 'susto', sonido: 'susto', tarjeta: false, texto: '👻 {user}' },
    { tipo: 'sub', efecto: 'murcielagos', sonido: 'latido' },
  ],
  navidad: [
    { tipo: 'regalo', min: 1, efecto: 'nieve', sonido: 'cascabeles' },
    { tipo: 'kicks', min: 1, efecto: 'nieve', sonido: 'cascabeles' },
    { tipo: 'subsregaladas', min: 1, efecto: 'estrellas', sonido: 'cascabeles', texto: '🎄 ¡{user} reparte regalos!' },
    { tipo: 'canje', nombre: 'Nevada', efecto: 'nieve', sonido: 'cascabeles', tarjeta: false, texto: '❄️ {user} hizo nevar' },
  ],
  sanvalentin: [
    { tipo: 'regalo', min: 1, efecto: 'corazones', sonido: 'corazon' },
    { tipo: 'kicks', min: 1, efecto: 'corazones', sonido: 'corazon' },
    { tipo: 'sub', efecto: 'corazones', sonido: 'corazon', texto: '💘 {user} se enamoró del canal' },
  ],
  aniversario: [
    { tipo: 'regalo', min: 1, efecto: 'confeti', sonido: 'fanfarria' },
    { tipo: 'kicks', min: 1, efecto: 'confeti', sonido: 'fanfarria' },
    { tipo: 'sub', efecto: 'estrellas', sonido: 'estrella', texto: '🎂 ¡{user} celebra con nosotros!' },
  ],
  especial: [
    { tipo: 'regalo', min: 100, efecto: 'confeti', sonido: 'fanfarria' },
    { tipo: 'kicks', min: 100, efecto: 'confeti', sonido: 'fanfarria' },
  ],
};

async function cargarRec() {
  try {
    REC = await (await fetch('/api/recompensas')).json();
    REC_SND = (await (await fetch('/api/sonidos')).json()).files || [];
    REGALOS = await (await fetch('/api/recompensas/regalos')).json();
  } catch { return toast('⚠ No se pudo cargar Recompensas'); }
  $('recLink').textContent = `${location.origin}/overlay/efectos.html`;
  pintarRec();
}

function pintarRec() {
  if (!REC) return;
  const temps = REC.temporadas;
  // especial de temporada
  $('recEsp').innerHTML = [['', 'Ninguno'], ...Object.entries(temps)].map(([k, n]) => `<button data-v="${k}" class="${REC.especial === k ? 'on' : ''}">${esc(n)}</button>`).join('');
  $('recEsp').querySelectorAll('button').forEach(b => b.onclick = () => { REC.especial = b.dataset.v; guardarRec(); pintarRec();
    toast(b.dataset.v ? `${temps[b.dataset.v]} encendido` : 'Especial apagado: vuelven las recompensas de siempre'); });
  const e = REC.especial, deEsa = REC.reglas.filter(r => r.temporada === e).length;
  $('recIdeas').hidden = !e || !IDEAS[e];
  if (e) $('recIdeasTx').textContent = deEsa ? `Tienes ${deEsa} recompensa${deEsa > 1 ? 's' : ''} de ${temps[e]}. Puedes añadir más ideas.` : `Aún no tienes recompensas de ${temps[e]}. Te pongo unas ideas para empezar y las cambias a tu gusto.`;

  // filtro
  const f = $('recFiltro'), fv = f.value;
  f.innerHTML = `<option value="">Todas</option><option value="-">Siempre (sin temporada)</option>` + Object.entries(temps).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('');
  f.value = fv;
  $('recPlats').innerHTML = [['', 'Todas'], ...Object.entries(PLAT_REC)].map(([p, n]) => `<button data-p="${p}" class="${p === REC_PLAT ? 'on' : ''}">${p ? `<i class="pt" style="--pc:var(--${{ tiktok: 'tt', kick: 'kick', twitch: 'twitch', youtube: 'yt' }[p]})"></i>` : ''}${n} <small>${REC.reglas.filter(r => reglaEn(r, p)).length}</small></button>`).join('');
  $('recPlats').querySelectorAll('button').forEach(b => b.onclick = () => { REC_PLAT = b.dataset.p; localStorage.setItem('recPlat', REC_PLAT); pintarRec(); });
  const lista = REC.reglas.map((r, i) => ({ r, i })).filter(({ r }) => reglaEn(r, REC_PLAT) && (!fv || (fv === '-' ? !r.temporada : r.temporada === fv)));
  $('recVacio').hidden = REC.reglas.length > 0;
  $('recLista').innerHTML = lista.map(({ r, i }) => reglaHTML(r, i)).join('') || (REC.reglas.length ? `<p class="vacio">No tienes recompensas de ${PLAT_REC[REC_PLAT] || 'este filtro'}. Pulsa <b>＋ Nueva recompensa</b>.</p>` : '');

  // galería
  $('recGaleria').innerHTML = REC.imagenes.length ? REC.imagenes.map(n => `<div class="it" title="${esc(n)}"><img src="/recompensas/img/${encodeURIComponent(n)}" alt=""><button onclick="borrarImg('${esc(n)}')">✕</button></div>`).join('')
    : '<span style="color:var(--mut);font-size:13px">Aún no has subido ninguna.</span>';
}

const opt = (v, t, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`;
function opcionesSonidoRec(sel) {
  const N = (typeof Sonidos !== "undefined" && Sonidos.nombres) || {};
  return opt('', 'El de siempre', sel)
    + `<optgroup label="De temporada">${['susto', 'fantasma', 'latido', 'cascabeles', 'corazon'].filter(k => N[k]).map(k => opt(k, N[k], sel)).join('')}</optgroup>`
    + `<optgroup label="Incluidos">${Object.keys(N).filter(k => !['susto', 'fantasma', 'latido', 'cascabeles', 'corazon'].includes(k)).map(k => opt(k, N[k], sel)).join('')}</optgroup>`
    + (REC_SND.length ? `<optgroup label="Tus sonidos">${REC_SND.map(f => opt('f:' + f, f, sel)).join('')}</optgroup>` : '')
    + opt('0', 'Sin sonido', sel);
}
function sugerencias(r) {
  // regalos de TikTok con su precio (lista de la sala) + nombres que ya te han llegado
  const vistos = (REC.vistos || []).filter(v => v.tipo === r.tipo);
  if (r.tipo === 'regalo') {
    const cat = REC.catalogo || [];
    const nombres = new Map(cat.map(g => [g.nombre, g.monedas]));
    vistos.forEach(v => !nombres.has(v.nombre) && nombres.set(v.nombre, v.valor));
    return [...nombres].map(([n, m]) => `<option value="${esc(n)}">${m ? m + ' monedas' : ''}</option>`).join('');
  }
  return vistos.map(v => `<option value="${esc(v.nombre)}"></option>`).join('');
}
function detalle(r, i) {
  const n = (k, ph, w = 90) => `<input type="number" min="0" data-c="${k}" value="${r[k] || ''}" placeholder="${ph}" style="width:${w}px">`;
  const solo = r.tipo === 'canje' || r.tipo === 'host' || r.tipo === 'subsregaladas' ? '' : opt('tiktok', 'Solo TikTok', r.plataforma);
  const plat = `<select data-c="plataforma">${opt('ambas', 'Todas', r.plataforma)}${solo}${opt('kick', 'Solo Kick', r.plataforma)}${opt('twitch', 'Solo Twitch', r.plataforma)}${r.tipo === 'canje' ? '' : opt('youtube', 'Solo YouTube', r.plataforma)}</select>`;
  const lista = `<datalist id="dl${i}">${sugerencias(r)}</datalist>`;
  switch (r.tipo) {
    case 'regalo': return r.nombre ? `<span class="elegido">${esc(nombreRegalo(r))}</span>` : `<span class="lb">Cualquier regalo desde</span>${n('min', '0')}<span class="lb">monedas</span>`;
    case 'kicks': return r.nombre ? `<span class="elegido">${esc(r.nombre)}</span>` : `<span class="lb">Cualquier regalo desde</span>${n('min', '0')}<span class="lb">Kicks</span>`;
    case 'superchat': return `<span class="lb">desde</span>${n('min', '1', 70)}<span class="lb">US$ (aprox., otras monedas se convierten)</span>`;
    case 'bits': return `<span class="lb">desde</span>${n('min', '1')}<span class="lb">bits</span>`;
    case 'subsregaladas': return `${plat}<span class="lb">desde</span>${n('min', '1', 70)}<span class="lb">subs de golpe</span>`;
    case 'canje': return `<input type="text" data-c="nombre" list="dl${i}" value="${esc(r.nombre)}" placeholder="${r.plataforma === 'twitch' ? 'Twitch no dice el nombre: vale cualquier canje con texto' : 'Nombre exacto de la recompensa en Kick'}" style="width:280px"${r.plataforma === 'twitch' ? ' disabled' : ''}>${lista}${plat}`;
    case 'host': return `${plat}<span class="lb">desde</span>${n('min', '0', 80)}<span class="lb">espectadores</span>`;
    default: return plat;
  }
}
// nombre en español de un regalo de TikTok (si lo tenemos)
const nombreRegalo = r => (REGALOS.tiktok.find(g => g.nombre === r.nombre) || {}).es || r.nombre;
// cinta con los dibujos de los regalos: pinchas uno y abajo eliges qué hace
function cintaHTML(r, i) {
  const lista = r.tipo === 'kicks' ? REGALOS.kick : REGALOS.tiktok;
  const ud = r.tipo === 'kicks' ? 'Kicks' : 'monedas';
  const tile = (g, on) => `<button class="rg${on ? ' on' : ''}" data-g="${g ? esc(g.nombre) : ''}" onclick="elegirRegalo(${i}, this.dataset.g)" title="${g ? esc(g.es || g.nombre) + ' · ' + g.monedas + ' ' + ud : 'Cualquier regalo (puedes poner un mínimo)'}">
    <span class="ic">${g ? (g.imagen ? `<img src="${esc(g.imagen)}" alt="" loading="lazy">` : esc(g.emoji || '🎁')) : '✨'}</span>
    <b>${g ? esc(g.es || g.nombre) : 'Cualquiera'}</b><small>${g ? g.monedas.toLocaleString('es') + ' ' + (g.monedas === 1 ? ud.replace(/s$/, '') : ud) : 'con mínimo'}</small></button>`;
  const buscar = r.tipo === 'regalo' ? `<div class="buscar-reg"><input type="text" placeholder="¿Otro regalo? Escribe su nombre en inglés (Perfume, Hearts…)" oninput="sugerirRegalo(${i}, this)" onkeydown="if(event.key==='Enter')buscarRegalo(${i}, this)">
    <button class="btn" onclick="buscarRegalo(${i}, this.previousElementSibling)">🔍 Buscar</button><span class="nota-cinta">Los que te manden en directo también aparecen solos.</span></div><div class="cinta-reg sug-reg" id="sug-${i}"></div>` : '';
  if (r.nombre && !REC_ABIERTA.has(r.id)) { // ya elegido: solo ese, y un botón para cambiarlo
    const g = lista.find(x => x.nombre === r.nombre) || { nombre: r.nombre, monedas: 0 };
    return `<div class="cinta-reg">${tile(g, true)}<button class="btn" style="align-self:center" onclick="REC_ABIERTA.add('${esc(r.id)}');pintarRec()">↺ Cambiar regalo</button></div>`;
  }
  // los regalos que ya tienen su recompensa (del mismo tipo y temporada) no se repiten
  const usados = new Set(REC.reglas.filter(x => x !== r && x.tipo === r.tipo && x.nombre && (x.temporada || '') === (r.temporada || '')).map(x => x.nombre));
  return `<div class="cinta-reg">${tile(null, !r.nombre)}${lista.filter(g => !usados.has(g.nombre) || g.nombre === r.nombre).map(g => tile(g, g.nombre === r.nombre)).join('')}</div>${buscar}`;
}
// mientras escribes: debajo salen los regalos que se llaman así, con su dibujo y su precio
let SUG_T = 0, SUG_N = 0;
function sugerirRegalo(i, input) {
  clearTimeout(SUG_T);
  SUG_T = setTimeout(async () => {
    const caja = $('sug-' + i), q = input.value.trim(), n = ++SUG_N;
    if (q.length < 2) return void (caja.innerHTML = '');
    caja.innerHTML = '<span class="nota-cinta">Buscando…</span>';
    try {
      const { lista } = await (await fetch('/api/recompensas/regalos/sugerir?q=' + encodeURIComponent(q))).json();
      if (n !== SUG_N) return; // ya escribiste otra cosa
      SUG[i] = lista;
      caja.innerHTML = lista.length ? lista.map((g, k) => `<button class="rg" onclick="elegirSugerido(${i}, ${k})" title="${esc(g.es || g.nombre)} · ${g.monedas} monedas">
        <span class="ic">${g.imagen ? `<img src="${esc(g.imagen)}" alt="" loading="lazy">` : esc(g.emoji || '🎁')}</span><b>${esc(g.es || g.nombre)}</b><small>${g.monedas.toLocaleString('es')} ${g.monedas === 1 ? 'moneda' : 'monedas'}</small></button>`).join('')
        : '<span class="nota-cinta">Ninguno empieza así. Prueba con su nombre en inglés.</span>';
    } catch { caja.innerHTML = ''; }
  }, 350);
}
const SUG = {};
function elegirSugerido(i, k) {
  const g = SUG[i][k];
  if (!REGALOS.tiktok.some(x => x.nombre === g.nombre)) { REGALOS.tiktok.push(g); REGALOS.tiktok.sort((a, b) => a.monedas - b.monedas); }
  elegirRegalo(i, g.nombre);
}
async function buscarRegalo(i, input) {
  const n = input.value.trim(); if (!n) return input.focus();
  toast('Buscando «' + n + '»…');
  try {
    const r = await (await fetch('/api/recompensas/regalos/buscar?n=' + encodeURIComponent(n))).json();
    if (!r.ok) return toast('⚠ ' + r.error);
    if (!REGALOS.tiktok.some(g => g.nombre === r.regalo.nombre)) REGALOS.tiktok.push(r.regalo);
    REGALOS.tiktok.sort((a, b) => a.monedas - b.monedas);
    elegirRegalo(i, r.regalo.nombre); toast(`✓ ${r.regalo.nombre} · ${r.regalo.monedas.toLocaleString('es')} monedas`);
  } catch { toast('⚠ Sin conexión para buscar el regalo'); }
}
function elegirRegalo(i, nombre) {
  const r = REC.reglas[i], g = nombre && (r.tipo === 'kicks' ? REGALOS.kick : REGALOS.tiktok).find(x => x.nombre === nombre);
  r.nombre = nombre || ''; r.alias = g && g.es && g.es !== g.nombre ? [g.es] : []; r.min = 0;
  REC_ABIERTA.delete(r.id); pintarRec(); guardarRec();
}
function reglaHTML(r, i) {
  const temps = REC.temporadas;
  const img = r.imagen ? `<img class="mini" src="/recompensas/img/${encodeURIComponent(r.imagen)}" alt="">` : '';
  return `<div class="regla${r.on ? '' : ' off'}" data-i="${i}">
    <div class="fila">
      <input type="checkbox" data-c="on" ${r.on ? 'checked' : ''} title="Encendida">
      <select data-c="tipo" class="cuando">${Object.entries(TIPO_REC).filter(([k]) => k === r.tipo || !REC_PLAT || tipoEn(k, REC_PLAT)).map(([k, t]) => opt(k, t, r.tipo)).join('')}</select>
      ${detalle(r, i)}
      <select data-c="temporada" class="temp">${opt('', 'Siempre', r.temporada)}${Object.entries(temps).map(([k, t]) => opt(k, 'Solo en ' + t, r.temporada)).join('')}</select>
      <button class="btn" onclick="probarRegla(${i})" title="Sale en OBS / TikTok LIVE Studio como prueba (no cuenta para la meta)">📡 Probar</button>
      <button class="btn danger" onclick="quitarRegla(${i})" title="Quitar">✕</button>
    </div>
    ${r.tipo === 'regalo' || r.tipo === 'kicks' ? cintaHTML(r, i) : ''}
    <div class="fila dos">
      <span class="lb">Sonido</span><select data-c="sonido">${opcionesSonidoRec(r.sonido)}</select>
      <button class="btn" style="padding:7px 10px" onclick="oirRegla(${i})" title="Escuchar aquí">▶</button>
      <input type="range" data-c="volumen" min="0" max="1" step="0.05" value="${r.volumen ?? 0.7}" style="width:90px" title="Volumen">
      <span class="lb">Efecto</span>${selectEfecto('data-c="efecto"', r.efecto, 'ninguno', 'Sin efecto')}${Efectos.lista[r.efecto] ? `<button class="btn" style="padding:7px 10px" onclick="abrirFx(${i}, this)" title="Cantidad, tamaño, velocidad, dirección, tus emojis o tu color… con vista previa">✨ Ajustar${r.fx ? ' •' : ''}</button>` : ''}
      <span class="lb">Imagen</span>${img}<select data-c="imagen">${opt('', 'La de siempre', r.imagen)}${REC.imagenes.map(n => opt(n, n, r.imagen)).join('')}</select>
    </div>
    <div class="fila">
      <input type="text" data-c="texto" value="${esc(r.texto)}" maxlength="120" placeholder="Texto propio (opcional). {user} = quien lo manda" style="flex:1;min-width:220px">
      <span class="lb">Dura</span><input type="number" min="0" max="30" data-c="segundos" value="${r.segundos || ''}" placeholder="auto" style="width:70px"><span class="lb">s</span>
      <label class="lb" style="display:flex;align-items:center;gap:6px"><input type="checkbox" data-c="tarjeta" ${r.tarjeta !== false ? 'checked' : ''}> Mostrar la tarjeta de alerta</label>
    </div>
    <div class="rec-fx" hidden></div>
    ${r.tarjeta === false ? `<div class="fila"><button class="btn" onclick="abrirCaja(${i}, this)" title="Sin tarjeta, la imagen sale suelta en grande: elige dónde y de qué tamaño en cada pantalla">📐 Dónde sale la imagen y su tamaño</button></div><div class="rec-caja" hidden></div>` : ''}
    <div class="fila">
      <label class="lb" style="display:flex;align-items:center;gap:6px"><input type="checkbox" data-c="enMenu" ${r.enMenu !== false ? 'checked' : ''}> Sale en el «Menú de regalos» del directo, con este texto:</label>
      <input type="text" data-c="etiqueta" value="${esc(r.etiqueta || '')}" maxlength="40" placeholder="${esc(EFECTO_REC[r.efecto] && r.efecto !== 'ninguno' ? EFECTO_REC[r.efecto].replace(/ (.*)/, '') : '🔊 Sonido especial')}" style="width:220px">
    </div>
  </div>`;
}

// ---- cambios ----
let recT;
function guardarRec() {
  clearTimeout(recT);
  recT = setTimeout(async () => {
    const r = await api('/api/recompensas', { especial: REC.especial, reglas: REC.reglas });
    if (r.ok) REC.reglas = r.reglas; else toast('⚠ No se pudo guardar');
  }, 350);
}
function cambio(e) {
  const c = e.target.dataset.c, el = e.target.closest('.regla'); if (!c || !el) return;
  const r = REC.reglas[el.dataset.i];
  if (e.target.type === 'checkbox') r[c] = e.target.checked;
  else if (e.target.type === 'number' || e.target.type === 'range') r[c] = Number(e.target.value) || 0;
  else r[c] = e.target.value;
  if (c === 'efecto') r.fx = null;
  if (c === 'tipo') { r.nombre = ''; r.alias = []; r.min = 0; r.plataforma = REC_PLAT && !SOLO_DE[r.tipo] ? REC_PLAT : 'ambas'; } // en la pestaña de una plataforma, solo para esa
  if (c === 'plataforma' && r.tipo === 'canje' && r.plataforma === 'twitch') r.nombre = '';
  if (['tipo', 'on', 'imagen', 'temporada', 'plataforma', 'tarjeta', 'efecto'].includes(c) || (c === 'efecto' && r.efecto === 'susto' && r.tarjeta)) {
    if (c === 'efecto' && r.efecto === 'susto') r.tarjeta = false; // el susto va solo, a pantalla completa
    pintarRec();
  }
  guardarRec();
}
$('recLista').addEventListener('change', cambio);
// el % se ve mientras mueves la barra
// ajustes del efecto de la regla, con vista previa
function abrirFx(i, btn) {
  const el = btn.closest('.regla').querySelector('.rec-fx'), r = REC.reglas[i];
  el.hidden = !el.hidden; if (el.hidden) { el.innerHTML = ''; return; }
  fxEditor(el, r, REC.imagenes, () => { REC.reglas[i].fx = r.fx ? { ...r.fx } : null; btn.textContent = '✨ Ajustar' + (r.fx ? ' •' : ''); guardarRec(); });
}
// la vista de cada pantalla (caja.js), dentro de la regla
function abrirCaja(i, btn) {
  const el = btn.closest('.regla').querySelector('.rec-caja'), r = REC.reglas[i];
  el.hidden = !el.hidden; if (el.hidden) return;
  cajaEditor(el, r, r.imagen ? '/recompensas/img/' + encodeURIComponent(r.imagen) : '',
    () => { REC.reglas[i].caja = JSON.parse(JSON.stringify(r.caja)); guardarRec(); }); // al guardar, la lista se renueva: se copia a la regla de ahora
}
$('recLista').addEventListener('input', e => { if (e.target.type === 'range' && !e.target.dataset.fx && e.target.nextElementSibling?.tagName === 'OUTPUT') e.target.nextElementSibling.textContent = e.target.value + '%'; });
$('recFiltro').onchange = pintarRec;

function nuevaRegla(base = {}) {
  REC.reglas.unshift({ id: Math.random().toString(36).slice(2, 10), on: true, tipo: PRIMERO[REC_PLAT] || 'regalo', plataforma: 'ambas', nombre: '', min: 0,
    temporada: REC.especial || '', sonido: '', volumen: 0.7, imagen: '', efecto: 'ninguno', texto: '', tarjeta: true, segundos: 0, ...base });
  $('recFiltro').value = ''; pintarRec(); guardarRec();
}
function cargarIdeas() {
  const e = REC.especial; if (!IDEAS[e]) return;
  [...IDEAS[e]].reverse().forEach(x => nuevaRegla({ ...x, temporada: e }));
  toast(`✨ ${IDEAS[e].length} ideas de ${REC.temporadas[e]} añadidas: cámbialas a tu gusto`);
}
function quitarRegla(i) {
  if (!confirm('¿Quitar esta recompensa?')) return;
  REC.reglas.splice(i, 1); pintarRec(); guardarRec();
}
function oirRegla(i) { const r = REC.reglas[i]; if (r.sonido) Sonidos.any(r.sonido, r.volumen ?? 0.7); else toast('Usa el sonido de siempre de las alertas'); }
async function probarRegla(i) {
  const r = await api('/api/recompensas/probar', REC.reglas[i]);
  toast(r.ok ? '📡 Enviado: mira OBS / TikTok LIVE Studio' : '⚠ ' + (r.error || 'No se pudo probar'));
}

// ---- subir imágenes y sonidos ----
async function subir(url, files, despues) {
  for (const f of files) {
    toast(`Subiendo ${f.name}…`);
    try {
      const resp = await fetch(url + encodeURIComponent(f.name), { method: 'POST', body: f });
      const r = await resp.json().catch(() => ({ error: 'el servidor respondió ' + resp.status }));
      if (!r.ok) return toast('⚠ ' + (r.error || 'No se pudo subir'));
    } catch (err) { return toast('⚠ ' + err.message); }
  }
  toast('✓ Subido'); await cargarRec(); despues?.();
}
$('recImgF').onchange = e => { const f = [...e.target.files]; e.target.value = ''; subir('/api/recompensas/imagen?nombre=', f); };
$('recSndF').onchange = e => { const f = [...e.target.files]; e.target.value = ''; subir('/api/sonidos?nombre=', f); };
async function borrarImg(n) {
  if (!confirm(`¿Quitar la imagen «${n}»?`)) return;
  await fetch('/api/recompensas/imagen/' + encodeURIComponent(n), { method: 'DELETE' });
  REC.reglas.forEach(r => { if (r.imagen === n) r.imagen = ''; }); guardarRec(); cargarRec();
}

if (document.querySelector('#p-recompensas.on')) cargarRec();

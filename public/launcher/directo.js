// ---------- página Directo: pantallas de pausa, cola de partidas con viewers, resumen del directo y botonera del móvil ----------
// Usa lo del script principal del launcher: $, esc, api, toast, fmt. Recibe por WebSocket 'pantalla' y 'cola' (directoWS).
let DIR = { pantalla: null, textos: {}, cola: null, resumen: null }, DIR_LISTO = false;
const PLAT_DIR = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' };
const PANT = { empezando: '⏳ Empezando pronto', pausa: '☕ Vuelvo enseguida', fin: '👋 Fin del directo' };
const quienDir = g => `<span class="pl-${esc(g.platform)}">${esc(PLAT_DIR[g.platform] || g.platform)}</span> ${esc(g.user)}`;

async function cargarDirecto() {
  try {
    const [p, c, r] = await Promise.all(['/api/pantalla', '/api/cola', '/api/resumen'].map(u => fetch(u).then(x => x.json())));
    DIR.pantalla = p.pantalla; DIR.textos = p.textos; DIR.cola = c; DIR.resumen = r; DIR.escena = p.escena || ''; DIR.escenaEn = p.escenaEn || 'hv';
  } catch { return toast('⚠ No se pudo cargar Directo'); }
  if (!DIR_LISTO) {
    DIR_LISTO = true; pintarTextos(); window.cargarBotones?.();
    $('colCmd').value = DIR.cola.comando; $('colGrupo').value = DIR.cola.grupo; $('colUnaVez').checked = DIR.cola.unaVez;
    $('pantLink').textContent = `${location.origin}/overlay/pantalla.html`;
    $('colaLink').textContent = `${location.origin}/overlay/cola.html`;
    fetch('/api/mobile?ruta=/botonera.html').then(r => r.json()).then(m => {
      $('botQR').innerHTML = m.qr || ''; $('botUrl').textContent = m.url || 'Conecta el PC a la WiFi para usarla desde el móvil';
    }).catch(() => {});
    fetch('/api/pin').then(r => r.json()).then(p => { if (p.pin) $('botPin').textContent = p.pin; }).catch(() => {});
  }
  pintarPantalla(); pintarCola(); pintarResumen(); pintarDiseno();
}
function directoWS(d) {
  if (d.type === 'pantalla') { DIR.pantalla = d.pantalla; pintarPantalla(); }
  if (d.type === 'pantallaEscena') { DIR.escena = d.escena; DIR.escenaEn = d.en || 'hv'; pintarDiseno(); }
  if (d.type === 'cola') { DIR.cola = d.cola; pintarCola(); }
}

// ---------- pantallas ----------
// «Diseño»: el normal (con tu tema) o una escena hecha a medida (se instala con Módulos → Importar .zip)
async function pintarDiseno() {
  const el = $('pantDiseno'); if (!el) return;
  let esc_ = []; try { esc_ = (await (await fetch('/api/modulos/instalados')).json()).filter(m => m.tipo === 'escena' || m.tipo === 'paquete' && ['h', 'v'].some(k => m.escena?.formatos?.[k]?.piezas?.length || Object.values(m.escena?.formatos?.[k]?.fondos || {}).some(Boolean))); } catch {}
  if (!esc_.length && !DIR.escena) { el.innerHTML = ''; return; }
  el.innerHTML = `<b>Diseño</b><select id="pantEsc"><option value="">Normal (con tu tema)</option>${esc_.map(m => `<option value="${esc(m.id)}" ${m.id === DIR.escena ? 'selected' : ''}>🖼️ ${esc(m.nombre)}${m.autor ? ' · ' + esc(m.autor) : ''}</option>`).join('')}</select>
    ${DIR.escena ? `<select id="pantEscEn" title="En qué formato salen estas pantallas; en el otro sale el diseño normal">${[['hv', '🖥📱 En horizontal y vertical'], ['h', '🖥 Solo horizontal (Kick / OBS)'], ['v', '📱 Solo vertical (TikTok)']].map(([v, n]) => `<option value="${v}" ${v === (DIR.escenaEn || 'hv') ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}
    <span class="nota" style="margin:0">${DIR.escena && !esc_.some(m => m.id === DIR.escena) ? '⚠ El paquete elegido ya no está instalado: sale la normal' : 'Los paquetes se instalan en Módulos → Importar .zip'}</span>`;
  $('pantEsc').onchange = async e => { const r = await api('/api/pantalla/escena', { id: e.target.value, en: DIR.escenaEn }); DIR.escena = r.escena; DIR.escenaEn = r.en; pintarDiseno(); toast(r.escena ? '🖼️ Paquete puesto en tus pantallas' : 'Pantallas con el diseño normal'); };
  if ($('pantEscEn')) $('pantEscEn').onchange = async e => { const r = await api('/api/pantalla/escena', { id: DIR.escena, en: e.target.value }); DIR.escenaEn = r.en; toast({ hv: 'Sale en horizontal y en vertical', h: 'Solo en horizontal: en vertical, el diseño normal', v: 'Solo en vertical: en horizontal, el diseño normal' }[r.en]); };
}
function pintarTextos() {
  $('pantCards').innerHTML = Object.entries(PANT).map(([k, n]) => {
    const t = DIR.textos[k] || {};
    return `<div class="pant" data-m="${k}"><b>${n}</b>
      <input type="text" class="pt" maxlength="80" value="${esc(t.titulo || '')}" placeholder="Título">
      <input type="text" class="ps" maxlength="140" value="${esc(t.sub || '')}" placeholder="Frase de abajo (opcional)">
      <select class="pm">${[[0, 'Sin cuenta atrás'], [1, '1 min'], [2, '2 min'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min']]
        .map(([v, l]) => `<option value="${v}" ${Number(t.minutos) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn pri" onclick="ponerPantalla('${k}')">Poner</button></div>`;
  }).join('');
}
async function ponerPantalla(modo) {
  const c = document.querySelector(`.pant[data-m="${modo}"]`);
  const r = await api('/api/pantalla', { modo, titulo: c.querySelector('.pt').value, sub: c.querySelector('.ps').value, minutos: Number(c.querySelector('.pm').value) });
  if (r.error) return toast('⚠ ' + r.error);
  DIR.pantalla = r.pantalla; pintarPantalla(); toast(`${PANT[modo]} en pantalla`);
}
function pintarPantalla() {
  const p = DIR.pantalla;
  document.querySelectorAll('.pant').forEach(c => c.classList.toggle('on', p?.modo === c.dataset.m));
  $('pantVivo').hidden = !p;
  if (p) $('pantVivoTx').textContent = `En pantalla: ${PANT[p.modo]}`;
  relojDir();
}

// ---------- cola ----------
function ajustesCola() { api('/api/cola/ajustes', { comando: $('colCmd').value, grupo: Number($('colGrupo').value), unaVez: $('colUnaVez').checked }).then(r => { if (r.cola) { DIR.cola = r.cola; pintarCola(); } }); }
function pintarCola() {
  const c = DIR.cola; if (!c) return;
  $('colAbrir').textContent = c.abierta ? '⏹ Cerrar la cola' : '▶ Abrir la cola';
  $('colAbrir').classList.toggle('pri', !c.abierta);
  $('colSig').textContent = `🎮 Siguientes ${c.grupo}`;
  $('colSig').disabled = !c.lista.length && !c.jugando.length;
  $('colEstado').innerHTML = `<span class="tag ${c.abierta ? 'vivo' : ''}">${c.abierta ? `● Abierta · ${esc(c.comando)}` : 'Cerrada'}</span><span class="tot">${c.total} en cola${c.jugaron ? ` · ${c.jugaron} ya jugaron` : ''}</span>`;
  const fila = (g, botones) => `<div class="cfila">${quienDir(g)}<span class="sp"></span>${botones}</div>`;
  $('colJuegan').innerHTML = c.jugando.length ? c.jugando.map(g => fila(g, `<button class="btn ghost" title="Quitar" onclick="api('/api/cola/quitar',{k:'${esc(g.k)}'})">✕</button>`)).join('') : '<p class="vacio">Nadie todavía. Pulsa «Siguientes» para sacar al primer grupo.</p>';
  $('colLista').innerHTML = c.lista.length ? c.lista.map((g, i) => fila({ ...g, user: `${i + 1}. ${g.user}` },
    `${i ? `<button class="btn ghost" title="Pasar al primer puesto" onclick="api('/api/cola/primero',{k:'${esc(g.k)}'})">⬆</button>` : ''}<button class="btn ghost" title="Quitar de la cola" onclick="api('/api/cola/quitar',{k:'${esc(g.k)}'})">✕</button>`)).join('')
    : `<p class="vacio">${c.abierta ? `Esperando a que alguien escriba ${esc(c.comando)}…` : 'Abre la cola para que el chat se pueda apuntar.'}</p>`;
}
async function simularCola() { const r = await api('/api/cola/simular'); toast(r.error ? '⚠ ' + r.error : '🧪 Llega gente de prueba…'); }

// ---------- resumen ----------
const durTx = ms => { const h = Math.floor(ms / 3600e3), m = Math.round(ms % 3600e3 / 60000); return h ? `${h} h ${m} min` : `${m} min`; };
function pintarResumen() {
  const r = DIR.resumen; if (!r) return;
  const cifra = (n, t) => `<div class="cifra"><b>${n}</b><span>${t}</span></div>`;
  const porPlat = o => Object.entries(o).filter(([, n]) => n > 0).map(([p, n]) => `<span class="pl-${p}">${PLAT_DIR[p]} ${fmt(n)}</span>`).join(' · ') || '—';
  $('resDesde').textContent = `Desde ${new Date(r.inicio).toLocaleString('es', { weekday: 'long', hour: '2-digit', minute: '2-digit' })} · ${durTx(r.duracion)}`;
  $('resCifras').innerHTML = cifra(fmt(r.picoTotal), 'espectadores a la vez (máx.)') + cifra(fmt(r.totalMensajes), 'mensajes') + cifra(fmt(r.gente), 'personas en el chat')
    + cifra(fmt(r.totalSeguidores), 'seguidores nuevos') + cifra(fmt(r.totalSubs), 'subs y miembros') + cifra(fmt(r.totalPuntos), 'puntos donados');
  $('resPlat').innerHTML = `<div><b>Pico de espectadores</b> ${porPlat(r.picos)}</div><div><b>Mensajes</b> ${porPlat(r.mensajes)}</div><div><b>Seguidores</b> ${porPlat(r.seguidores)}</div>
    ${r.raids.length ? `<div><b>Raids y hosts</b> ${r.raids.map(x => `${quienDir(x)} (${x.viewers})`).join(', ')}</div>` : ''}`;
  const lista = (a, f) => a.length ? a.map((g, i) => `<div class="cfila"><span class="pos">${i + 1}</span>${quienDir(g)}<span class="sp"></span><small>${f(g)}</small></div>`).join('') : '<p class="vacio">Nadie todavía.</p>';
  $('resDon').innerHTML = lista(r.topDonadores, g => `${fmt(g.puntos)} pts`);
  $('resChat').innerHTML = lista(r.topChat, g => `${fmt(g.n)} mensajes`);
}
async function nuevoDirecto() {
  if (!confirm('¿Empezar un directo nuevo? El resumen actual se guarda en el historial y se empieza a contar desde cero.')) return;
  const r = await api('/api/resumen/nuevo'); DIR.resumen = r.resumen; pintarResumen(); toast('Resumen nuevo: empieza a contar desde ahora');
}
async function verHistorial() {
  const h = await (await fetch('/api/resumen/historial')).json();
  $('resHist').hidden = !$('resHist').hidden;
  $('resHist').innerHTML = h.length ? h.map(r => `<div class="cfila"><b>${new Date(r.inicio).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })}</b>
    <span>${durTx(r.duracion)}</span><span class="sp"></span><small>${fmt(r.picoTotal)} máx · ${fmt(r.totalMensajes)} mensajes · ${fmt(r.totalSeguidores)} seguidores</small></div>`).join('')
    : '<p class="vacio">Aún no hay directos anteriores guardados.</p>';
}
// imagen para compartir (1080 x 1350, como un post de Instagram)
async function imagenResumen() {
  await cargarDirecto();
  const r = DIR.resumen, W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), F = '"Segoe UI", system-ui, sans-serif';
  const fondo = g.createLinearGradient(0, 0, W, H); fondo.addColorStop(0, '#1a1036'); fondo.addColorStop(1, '#0b0c11'); g.fillStyle = fondo; g.fillRect(0, 0, W, H);
  const mancha = (x, y, rad, c) => { const m = g.createRadialGradient(x, y, 0, x, y, rad); m.addColorStop(0, c); m.addColorStop(1, 'transparent'); g.fillStyle = m; g.fillRect(0, 0, W, H); };
  mancha(120, 80, 520, 'rgba(124,92,255,.45)'); mancha(980, 1300, 600, 'rgba(255,77,141,.3)');
  g.fillStyle = '#fff'; g.font = `800 76px ${F}`; g.fillText('Así fue el directo', 80, 170);
  g.fillStyle = 'rgba(255,255,255,.65)'; g.font = `500 34px ${F}`;
  g.fillText(`${new Date(r.inicio).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })} · ${durTx(r.duracion)}`, 80, 228);
  const cifras = [[r.picoTotal, 'espectadores a la vez'], [r.totalMensajes, 'mensajes'], [r.totalSeguidores, 'seguidores nuevos'], [r.totalSubs, 'subs y miembros']];
  cifras.forEach(([n, t], i) => {
    const x = 80 + (i % 2) * 470, y = 300 + Math.floor(i / 2) * 210;
    g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.roundRect(x, y, 450, 180, 24); g.fill();
    g.fillStyle = '#b9a6ff'; g.font = `800 84px ${F}`; g.fillText(fmt(n), x + 34, y + 104);
    g.fillStyle = 'rgba(255,255,255,.7)'; g.font = `500 30px ${F}`; g.fillText(t, x + 36, y + 150);
  });
  const col = { tiktok: '#ff4d8d', kick: '#53fc18', twitch: '#b48cff', youtube: '#ff5b5b' };
  const lista = (titulo, a, f, y) => {
    g.fillStyle = '#fff'; g.font = `700 40px ${F}`; g.fillText(titulo, 80, y);
    a.slice(0, 5).forEach((p, i) => {
      const yy = y + 62 + i * 56;
      g.fillStyle = col[p.platform] || '#fff'; g.beginPath(); g.arc(98, yy - 11, 9, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = `600 34px ${F}`; g.fillText(`${i + 1}. ${p.user}`.slice(0, 32), 124, yy);
      g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `500 30px ${F}`; const t = f(p); g.fillText(t, W - 80 - g.measureText(t).width, yy);
    });
  };
  if (r.topDonadores.length) lista('Gracias por el apoyo', r.topDonadores, p => `${fmt(p.puntos)} pts`, 790);
  else lista('Los que más hablaron', r.topChat, p => `${fmt(p.n)} mensajes`, 790);
  g.fillStyle = 'rgba(255,255,255,.4)'; g.font = `500 26px ${F}`; g.fillText('AlAire', 80, H - 60);
  const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = `resumen-directo-${new Date(r.inicio).toISOString().slice(0, 10)}.png`; a.click();
}

function relojDir() {
  const p = DIR.pantalla, el = $('pantReloj'); if (!el) return;
  if (!p?.fin) { el.textContent = ''; return; }
  const s = Math.max(0, Math.ceil((p.fin - Date.now()) / 1000));
  el.textContent = `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
setInterval(relojDir, 500);
setInterval(() => { if ($('p-directo').classList.contains('on')) fetch('/api/resumen').then(r => r.json()).then(r => { DIR.resumen = r; pintarResumen(); }).catch(() => {}); }, 20000);
if ($('p-directo').classList.contains('on') || $('p-dinamicas').classList.contains('on')) cargarDirecto();

// QR, IP y PIN: difuminados hasta que haces clic (así no salen en el directo si enseñas la app). Se vuelven a tapar a los 30 s.
function verSecretos(el) {
  const caja = el.closest('.card'); caja.classList.add('ver');
  clearTimeout(verSecretos.t); verSecretos.t = setTimeout(() => caja.classList.remove('ver'), 30000);
}
async function nuevoPin() {
  if (!confirm('¿Cambiar el PIN? Los móviles que ya entraron tendrán que poner el nuevo.')) return;
  const r = await api('/api/pin/nuevo');
  if (r.pin) { $('botPin').textContent = r.pin; verSecretos($('botPin')); toast('✓ PIN nuevo: ' + r.pin); } else toast('⚠ ' + (r.error || 'No se pudo cambiar'));
}

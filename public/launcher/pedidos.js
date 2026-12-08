// ---------- página Directo: pedidos de música (!play) → ytm-rs (versión personal) o Spotify (versión para clientes) ----------
// Usa lo del script principal del launcher: $, esc, api, toast. Recibe por WebSocket 'pedidos' (pedidosWS).
let PED = null;
const PLAT_PED = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube', app: 'Prueba' };
async function cargarPedidos() {
  try { PED = await (await fetch('/api/pedidos')).json(); } catch { return; }
  $('pedActivo').checked = PED.activo; $('pedPlay').value = PED.play; $('pedSkip').value = PED.skip; $('pedEspera').value = PED.espera;
  $('pedPorPersona').value = PED.porPersona; $('pedDuracion').value = PED.duracionMax; $('pedTodosSaltan').checked = !PED.soloModsSaltan; $('pedBloq').value = PED.bloqueados;
  pintarPedidos();
}
// «ahora suena» leído del PC (Spotify gratis): su modo y lo que suena ahora
async function cargarSistema() {
  let s; try { s = await (await fetch('/api/musica/sistema')).json(); } catch { return; }
  $('sisSet').hidden = !s.soportado;
  if (!s.soportado) return;
  $('sisModo').value = s.modo;
  document.querySelectorAll('#sisSet [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === s.modo));
  $('sisNota').hidden = s.modo !== 'apple';
  $('sisAhora').textContent = s.modo === 'no' ? '⚪ Apagado' : s.error ? '🔴 ' + s.error
    : s.ahora ? `${s.ahora.playing ? '🟢 Suena' : '⏸ En pausa'}: ${s.ahora.title}${s.ahora.artist ? ' – ' + s.ahora.artist : ''}`
    : s.modo === 'spotify' ? '⚪ Abre Spotify y dale play a algo' : s.modo === 'apple' ? '⚪ Abre Apple Music y dale play a algo' : '⚪ No suena nada ahora';
}
async function modoSistema(m) {
  document.querySelectorAll('#sisSet [data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === m)); $('sisNota').hidden = m !== 'apple';
  const r = await api('/api/musica/sistema', { modo: m }); if (r.error) return toast('⚠ ' + r.error);
  toast({ spotify: '🎵 Enseña lo que suena en Spotify', apple: '🎵 Enseña lo que suena en Apple Music', todo: '🎵 Enseña cualquier música del PC', no: 'Apagado' }[r.modo]); setTimeout(cargarSistema, 2500);
}
setInterval(() => { if ($('bot-musica') && !$('bot-musica').hidden && document.visibilityState === 'visible') cargarSistema(); }, 4000);
cargarSistema();
function pintarPedidos() {
  window.estadoBots?.();
  if (!PED) return;
  const sp = PED.motor === 'Spotify', e = PED.spotify || {};
  document.querySelectorAll('.pedDonde').forEach(x => x.textContent = sp ? 'Spotify' : 'ytm-rs');
  $('spBloque').hidden = !sp;
  if (sp) {
    $('spConectado').hidden = !e.conectado; $('spVuelta').textContent = e.vuelta || '';
    if (document.activeElement !== $('spClient')) $('spClient').value = e.clientId || '';
    $('spEntrar').disabled = !e.clientId;
    if (!e.conectado && !$('spGuia').dataset.visto) { $('spGuia').open = true; $('spGuia').dataset.visto = 1; } // sin conectar: la guía abierta
    if (e.conectado) $('spGuia').open = false;
  }
  $('pedEstado').innerHTML = !PED.activo ? '⚪ Apagados'
    : sp ? (e.error ? '🔴 ' + esc(e.error) : PED.conectado ? '🟢 Conectado a Spotify: el chat ya puede pedir' : '🔴 Falta conectar Spotify (mira los pasos de abajo)')
    : PED.conectado ? '🟢 Conectado a ytm-rs: el chat ya puede pedir'
    : '🔴 ytm-rs no está abierto, o tiene el control remoto apagado (Ajustes → Conexiones)';
  const hora = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('pedLista').innerHTML = PED.ultimos.length ? PED.ultimos.slice(0, 10).map(p =>
    `<div class="ped ${p.ok ? '' : 'no'}"><small>${hora(p.time)} · <span class="pl-${esc(p.platform)}">${esc(PLAT_PED[p.platform] || p.platform)}</span></small> ${esc(p.texto)}</div>`).join('')
    : '<p class="vacio">Todavía nadie ha pedido nada.</p>';
}
function pedidosWS(p) { PED = p; pintarPedidos(); }
async function probarPedido() {
  const t = $('pedPrueba').value.trim(); if (!t) return $('pedPrueba').focus();
  const b = $('pedProbarBtn'); b.disabled = true; b.textContent = '⏳ Buscando…';
  const r = await api('/api/pedidos/probar', { texto: t });
  b.disabled = false; b.textContent = '▶ Pedir';
  if (r.error) return toast('⚠ ' + r.error);
  toast(r.ultimo?.texto || 'Enviado');
}
async function ajustesPedidos() {
  const r = await api('/api/pedidos', { activo: $('pedActivo').checked, play: $('pedPlay').value, skip: $('pedSkip').value, espera: $('pedEspera').value,
    porPersona: $('pedPorPersona').value, duracionMax: $('pedDuracion').value, soloModsSaltan: !$('pedTodosSaltan').checked, bloqueados: $('pedBloq').value });
  if (r.error) return toast('⚠ ' + r.error);
  PED = r.pedidos; pintarPedidos(); toast('✓ Guardado');
}
// ---------- Spotify ----------
async function guardarClient() {
  const r = await api('/api/spotify/clientid', { clientId: $('spClient').value.trim() });
  if (r.error) return toast('⚠ ' + r.error);
  toast('✓ Client ID guardado. Ahora inicia sesión con Spotify'); cargarPedidos();
}
async function entrarSpotify() {
  if ($('spClient').value.trim() !== (PED?.spotify?.clientId || '')) await guardarClient();
  let r; try { r = await (await fetch('/api/spotify/entrar')).json(); } catch { r = { error: 'No se pudo' }; }
  if (r.error) return toast('⚠ ' + r.error);
  window.open(r.url, '_blank'); // se abre en tu navegador; al aceptar, esto se pone en verde solo
  toast('Acepta en la página de Spotify que se abrió');
}
async function salirSpotify() { await api('/api/spotify/salir', {}); toast('Spotify desconectado'); }
function copiarVuelta() { navigator.clipboard.writeText($('spVuelta').textContent).then(() => toast('✓ Copiado'), () => toast('Selecciónalo y cópialo a mano')); }
document.head.insertAdjacentHTML('beforeend', '<style>.ped{padding:5px 0;border-bottom:1px solid var(--line,#222);font-size:13px}.ped.no{opacity:.7}.ped small{color:var(--mut,#999);margin-right:4px}.sp-guia{margin:4px 0 8px;padding:8px 12px;border:1px solid var(--line,#333);border-radius:10px}.sp-guia summary{cursor:pointer;padding:4px 0}.sp-guia ol{margin:8px 0;padding-left:22px;line-height:1.55}.sp-guia li{margin-bottom:8px}.sp-guia code{background:#0004;padding:2px 6px;border-radius:6px;user-select:all}</style>');
cargarPedidos();

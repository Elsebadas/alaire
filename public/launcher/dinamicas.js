// ---------- página Encuestas y sorteos: el chat de todas las plataformas vota (!1, !2…) o se apunta (!participar) ----------
// Usa lo del script principal del launcher: $, esc, api, toast. Recibe por WebSocket los mensajes 'encuesta' y 'sorteo' (dinamicasWS).
let DIN = { encuesta: null, sorteo: null }, DIN_OPS = ['', ''], DIN_LISTO = false;
const PLAT_DIN = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' };
const quienDin = g => `<span class="pl-${esc(g.platform)}">${esc(PLAT_DIN[g.platform] || g.platform)}</span> ${esc(g.user)}`;

async function cargarDinamicas() {
  if (!DIN_LISTO) {
    DIN_LISTO = true;
    $('dinEncLink').textContent = `${location.origin}/overlay/encuesta.html`;
    $('dinSorLink').textContent = `${location.origin}/overlay/sorteo.html`;
    pintarOpciones();
  }
  try { DIN = await (await fetch('/api/dinamicas')).json(); } catch { return toast('⚠ No se pudo cargar Encuestas'); }
  pintarEncuesta(); pintarSorteo();
}
function dinamicasWS(d) {
  if (d.type === 'encuesta') { DIN.encuesta = d.encuesta; pintarEncuesta(); }
  if (d.type === 'sorteo') { DIN.sorteo = d.sorteo; pintarSorteo(); }
}

// ---- encuesta ----
function pintarOpciones() {
  $('dinOps').innerHTML = DIN_OPS.map((o, i) => `<div class="din-op"><span class="n">!${i + 1}</span>
    <input type="text" maxlength="60" placeholder="Opción ${i + 1}" value="${esc(o)}" oninput="DIN_OPS[${i}]=this.value">
    ${DIN_OPS.length > 2 ? `<button class="btn ghost" title="Quitar" onclick="DIN_OPS.splice(${i},1);pintarOpciones()">✕</button>` : ''}</div>`).join('');
  $('dinMas').hidden = DIN_OPS.length >= 9;
}
function masOpcion() { if (DIN_OPS.length < 9) { DIN_OPS.push(''); pintarOpciones(); $('dinOps').lastElementChild.querySelector('input').focus(); } }
async function empezarEncuesta() {
  const r = await api('/api/encuesta', { pregunta: $('dinPreg').value, opciones: DIN_OPS, segundos: Number($('dinEncSeg').value), cambiar: $('dinCambiar').checked });
  if (r.error) return toast('⚠ ' + r.error);
  toast('🗳️ Encuesta en marcha'); DIN.encuesta = r.encuesta; pintarEncuesta();
}
function pintarEncuesta() {
  const e = DIN.encuesta, v = $('dinEncVivo');
  $('dinEncCerrar').disabled = !e?.abierta; $('dinEncQuitar').disabled = !e;
  if (!e) { v.innerHTML = '<p class="vacio">No hay ninguna encuesta en pantalla.</p>'; return; }
  const max = Math.max(...e.opciones.map(o => o.votos));
  v.innerHTML = `<div class="din-estado"><b>${esc(e.pregunta)}</b><span class="tag ${e.abierta ? 'vivo' : ''}">${e.abierta ? '● Votando' : 'Cerrada'}</span><span class="reloj" data-fin="${e.fin || ''}"></span><span class="tot">${e.total} ${e.total === 1 ? 'voto' : 'votos'}</span></div>
    ${e.opciones.map(o => `<div class="din-barra ${!e.abierta && e.total && o.votos === max ? 'gana' : ''}"><i style="width:${o.pct}%"></i><span class="n">!${o.n}</span><span class="t">${esc(o.texto)}</span>
      <span class="pl">${Object.entries(o.plataformas || {}).filter(([, n]) => n > 0).map(([p, n]) => `<span class="pl-${p}">${PLAT_DIN[p] || p} ${n}</span>`).join('')}</span><b>${o.pct}%</b><small>${o.votos}</small></div>`).join('')}`;
  relojDin();
}

// ---- sorteo ----
async function abrirSorteo() {
  const r = await api('/api/sorteo', { palabra: $('dinPalabra').value, titulo: $('dinSorTit').value, segundos: Number($('dinSorSeg').value) });
  if (r.error) return toast('⚠ ' + r.error);
  toast(`🎟️ Sorteo abierto: escribid ${r.sorteo.palabra}`); DIN.sorteo = r.sorteo; pintarSorteo();
}
async function sortear() {
  const r = await api('/api/sorteo/sortear');
  if (r.error) toast('⚠ ' + r.error);
}
let tGente = null;
function pintarSorteo() {
  const s = DIN.sorteo, v = $('dinSorVivo');
  $('dinSorCerrar').disabled = !s?.abierto; $('dinSorQuitar').disabled = !s;
  $('dinSortear').disabled = !s || s.girando || (!s.total && !s.ganador);
  $('dinSortear').textContent = s?.ganador ? '🎲 Volver a sortear' : '🎲 Sortear';
  if (!s) { v.innerHTML = '<p class="vacio">No hay ningún sorteo en pantalla.</p>'; return; }
  const g = s.ganador;
  v.innerHTML = `<div class="din-estado"><b>${esc(s.titulo || 'Sorteo')}</b><span class="tag ${s.abierto ? 'vivo' : ''}">${s.girando ? '🎲 Sorteando…' : s.abierto ? `● Abierto · ${esc(s.palabra)}` : 'Inscripción cerrada'}</span><span class="reloj" data-fin="${s.fin || ''}"></span><span class="tot">${s.total} ${s.total === 1 ? 'participante' : 'participantes'}</span></div>
    ${g ? `<div class="din-gan"><span>🎉 Ganador</span><b>${quienDin(g)}</b>
      <div class="msgs">${s.mensajes?.length ? s.mensajes.map(m => `<div>💬 ${esc(m.text)}</div>`).join('') : '<div class="vacio">Aún no ha escrito nada desde que ganó. Si no contesta, pulsa «Volver a sortear».</div>'}</div></div>` : ''}
    ${s.anteriores?.length ? `<p class="vacio">Ya sorteados (no vuelven a salir): ${s.anteriores.map(quienDin).join(', ')}</p>` : ''}
    <div class="din-gente" id="dinGente"></div>`;
  relojDin();
  // la lista completa se pide aparte (puede ser larga), como mucho una vez por segundo
  clearTimeout(tGente);
  tGente = setTimeout(async () => {
    const gente = await (await fetch('/api/sorteo/gente')).json().catch(() => []);
    const el = $('dinGente'); if (!el) return;
    el.innerHTML = gente.length ? gente.slice().reverse().map(p => `<span>${quienDin(p)}</span>`).join('') : '<p class="vacio">Todavía no se ha apuntado nadie.</p>';
  }, 300);
}

async function simularDin(que) { const r = await api('/api/dinamicas/simular', { que }); toast(r.error ? '⚠ ' + r.error : '🧪 Llega gente de prueba…'); }

function relojDin() {
  document.querySelectorAll('#p-dinamicas .reloj').forEach(r => {
    const fin = Number(r.dataset.fin); if (!fin) { r.textContent = ''; return; }
    const s = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
    r.textContent = `⏱ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
}
setInterval(relojDin, 500);
if ($('p-dinamicas').classList.contains('on')) cargarDinamicas();

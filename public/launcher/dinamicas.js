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
// opciones del sorteo (se recuerdan para el siguiente): formato en pantalla y quién puede participar
const SOR_Q = { tiktok: 'dinQTT', kick: 'dinQKK', twitch: 'dinQTW', youtube: 'dinQYT' };
const SOR_FMT_TX = { rodillo: 'Los nombres pasan como en una tragaperras.', ruleta: 'Una ruleta con los nombres que gira y frena en el ganador.', luces: 'Una luz salta de nombre en nombre y se para en el ganador.', caja: 'Una caja de regalo se agita y se abre con el ganador.' };
function opcionesSorteo() {
  const quien = {}; for (const [p, id] of Object.entries(SOR_Q)) quien[p] = $(id).value;
  return { quien, nivelFans: Number($('dinNivelFans').value) || 1, suerte: $('dinSuerte').checked, formato: $('dinSorFmt').querySelector('.on')?.dataset.v || 'rodillo' };
}
function pintarOpcionesSorteo() {
  $('dinFansRow').hidden = $('dinQTT').value !== 'fans';
  $('dinFmtTx').textContent = SOR_FMT_TX[opcionesSorteo().formato];
  try { localStorage.setItem('alaire-sorteo', JSON.stringify(opcionesSorteo())); } catch {}
}
(function () {
  let o = {}; try { o = JSON.parse(localStorage.getItem('alaire-sorteo') || '{}'); } catch {}
  for (const [p, id] of Object.entries(SOR_Q)) if (o.quien?.[p] && [...$(id).options].some(x => x.value === o.quien[p])) $(id).value = o.quien[p];
  if (o.nivelFans) $('dinNivelFans').value = o.nivelFans; $('dinSuerte').checked = !!o.suerte;
  if (o.formato) $('dinSorFmt').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === o.formato));
  $('dinSorFmt').querySelectorAll('button').forEach(b => b.onclick = () => { $('dinSorFmt').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); pintarOpcionesSorteo(); });
  [...Object.values(SOR_Q), 'dinNivelFans', 'dinSuerte'].forEach(id => $(id).addEventListener('change', pintarOpcionesSorteo));
  pintarOpcionesSorteo();
})();
async function abrirSorteo() {
  const r = await api('/api/sorteo', { palabra: $('dinPalabra').value, titulo: $('dinSorTit').value, segundos: Number($('dinSorSeg').value), ...opcionesSorteo() });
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
    <p class="din-reglas"><b>${esc(s.reglas || 'Abierto a todos')}</b>${s.suerte ? ' · doble de suerte para subs y fans' : ''}${s.noPueden ? ` · ${s.noPueden} ${s.noPueden === 1 ? 'persona escribió' : 'personas escribieron'} la palabra pero no cumple${s.noPueden === 1 ? '' : 'n'} las condiciones` : ''}</p>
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

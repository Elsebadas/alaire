// 📊 Estadísticas (antes «Patrocinios»): tus estadísticas, tu ficha para marcas y el informe de tus patrocinadores (todo sale de /api/estadisticas, en este PC)
let PAT_DIAS = 30, PAT = null;
const PAT_NOM = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' };
const patNum = n => Number(n || 0).toLocaleString('es');
const patFecha = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });
const patDescarga = 'https://github.com/Elsebadas/alaire/releases/latest';

async function cargarPatrocinios() {
  try { PAT = await (await fetch('/api/estadisticas?dias=' + PAT_DIAS)).json(); } catch { PAT = null; }
  pintarPatrocinios();
}
function pintarPatrocinios() {
  if (!PAT || !PAT.resumen) { $('patCifras').innerHTML = '<div class="card">No se pudieron leer tus estadísticas.</div>'; return; }
  const r = PAT.resumen, pl = Object.entries(r.plataformas || {});
  const pico = Math.max(0, ...pl.map(([, x]) => x.pico));
  $('patCifras').innerHTML = [[r.directos, 'directos'], [String(r.horas).replace('.', ','), 'horas en directo'], [patNum(r.mediaTotal), 'espectadores de media'], [patNum(pico), 'pico de espectadores']]
    .map(([n, t]) => `<div class="card"><b>${n}</b><span>${t}</span></div>`).join('');
  $('patPlat').innerHTML = pl.length
    ? `<table><tr><th>Plataforma</th><th>Directos</th><th>Horas</th><th>Media</th><th>Pico</th></tr>${pl.map(([p, x]) => `<tr><td>${PAT_NOM[p] || p}</td><td>${x.directos}</td><td>${(Math.round(x.minutos / 6) / 10).toString().replace('.', ',')}</td><td>${patNum(x.media)}</td><td>${patNum(x.pico)}</td></tr>`).join('')}</table>`
    : '<p class="pat-nota" style="margin:0">Todavía no hay directos apuntados en estos días. Se empiezan a contar desde esta versión: haz un directo con AlAire abierto y conectado en Inicio.</p>';
  pintarFicha();
  // últimos directos: se puede quitar uno (de prueba) o borrarlo todo
  $('patUltimos').innerHTML = (r.ultimos || []).length ? r.ultimos.map(u => `<div class="pat-marca"><div class="tx"><b>${patFecha(u.inicio)} · ${new Date(u.inicio).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</b>
      <span>${Math.round(u.minutos)} min · ${Object.entries(u.pl).map(([p, x]) => `${PAT_NOM[p] || p}: media ${patNum(x.media)}, pico ${patNum(x.pico)}`).join(' · ')}</span></div>
      <button class="btn danger" data-quitar="${u.inicio}">Quitar</button></div>`).join('')
    : '<p class="pat-nota" style="margin:0">No hay directos apuntados en estos días.</p>';
  $('patUltimos').querySelectorAll('[data-quitar]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Quitar este directo de tus estadísticas? No se puede deshacer.')) return;
    await api('/api/estadisticas/borrar', { inicio: Number(b.dataset.quitar) }); cargarPatrocinios();
  });
  $('patBorrarTodo').onclick = async () => {
    if (!confirm('¿Borrar TODAS tus estadísticas (directos, horas, medias y picos)? El informe de tus patrocinadores no se toca. No se puede deshacer.')) return;
    await api('/api/estadisticas/borrar', {}); cargarPatrocinios();
  };
  // informe por marca
  const ms = Object.entries(PAT.impresiones || {}).sort((a, b) => b[1].ultima - a[1].ultima);
  $('patMarcas').innerHTML = ms.length ? ms.map(([m, x]) => `<div class="pat-marca"><div class="tx"><b>${esc(m)}</b>
      <span>Salió <b>${patNum(x.veces)}</b> veces ante <b>${patNum(x.vistas)}</b> espectadores en total (de media ${patNum(Math.round(x.vistas / Math.max(1, x.veces)))} por salida) · desde el ${patFecha(x.desde)}</span></div>
      <button class="btn" data-copiar="${esc(m)}">📋 Copiar informe</button><button class="btn danger" data-borrar="${esc(m)}">Empezar de cero</button></div>`).join('')
    : '<p class="pat-nota" style="margin:0">Cuando tengas una marca, ponla en <a onclick="ir(\'overlays\')" style="color:var(--txt);text-decoration:underline;cursor:pointer">Overlays</a> → <b>🤝 Patrocinador</b>. Aquí verás cuántas veces salió y ante cuánta gente, para mandárselo a la marca.</p>';
  $('patMarcas').querySelectorAll('[data-copiar]').forEach(b => b.onclick = () => copiarTexto(informeMarca(b.dataset.copiar)));
  $('patMarcas').querySelectorAll('[data-borrar]').forEach(b => b.onclick = async () => {
    if (!confirm(`¿Empezar de cero el informe de «${b.dataset.borrar}»? Se pierden sus números.`)) return;
    await api('/api/patrocinio/borrar', { marca: b.dataset.borrar }); cargarPatrocinios();
  });
}
function canales() {
  return [['cTT', 'TikTok', '@'], ['cKK', 'Kick', 'kick.com/'], ['cTW', 'Twitch', 'twitch.tv/'], ['cYT', 'YouTube', '']]
    .map(([id, n, pre]) => { const v = ($(id)?.value || '').trim(); return v ? `${n}: ${pre && !v.startsWith(pre) ? pre + v.replace(/^@/, '') : v}` : ''; }).filter(Boolean);
}
function pintarFicha() {
  if (!PAT) return;
  const r = PAT.resumen, pl = Object.entries(r.plataformas || {}), nicho = $('patNicho').value.trim(), pub = $('patPublico').value.trim();
  const ls = ['📊 Mi ficha de streamer', ...canales().map(c => '• ' + c)];
  if (nicho) ls.push('🎮 Contenido: ' + nicho);
  if (pub) ls.push('🌎 Público: ' + pub);
  ls.push(`📅 Últimos ${r.dias} días: ${r.directos} directos, ${String(r.horas).replace('.', ',')} horas en directo`);
  if (pl.length) ls.push('👀 Espectadores: ' + pl.map(([p, x]) => `${PAT_NOM[p] || p} ${patNum(x.media)} de media (pico ${patNum(x.pico)})`).join(' · '));
  ls.push('🖥 Overlays con AlAire: puedo poner el logo y el mensaje de tu marca en mi directo y darte un informe de cuántas veces salió y ante cuánta gente.');
  $('patFicha').value = ls.join('\n');
  $('patInvita').value = `Uso AlAire para mis directos: overlays, alertas, multichat y bots para Kick, TikTok, Twitch y YouTube, todo en una app y gratis. Pruébala: ${patDescarga}`;
}
function informeMarca(m) {
  const x = PAT.impresiones[m]; if (!x) return '';
  const dias = Object.entries(x.dias || {}).sort().slice(-14).map(([d, v]) => `• ${patFecha(d + 'T12:00')}: ${v.veces} salidas, ${patNum(v.vistas)} espectadores`);
  return [`📈 Informe para ${m}`, ...canales().map(c => '• ' + c),
    `Desde el ${patFecha(x.desde)} tu marca salió ${patNum(x.veces)} veces en mis directos, ante ${patNum(x.vistas)} espectadores en total (de media ${patNum(Math.round(x.vistas / Math.max(1, x.veces)))} por salida).`,
    ...(dias.length ? ['Por día:', ...dias] : []), '(Contado por AlAire con los espectadores en directo en el momento de cada salida.)'].join('\n');
}
async function copiarTexto(t) { try { await navigator.clipboard.writeText(t); toast('Copiado ✓'); } catch { toast('No se pudo copiar'); } }
function copiarPat(id) { copiarTexto($(id).value); }
// guardar nicho y público en este PC
for (const id of ['patNicho', 'patPublico']) {
  const el = $(id); if (!el) continue;
  el.value = localStorage.getItem(id) || '';
  el.addEventListener('input', () => { localStorage.setItem(id, el.value); pintarFicha(); });
}
$('patDias')?.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  PAT_DIAS = Number(b.dataset.d); $('patDias').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cargarPatrocinios();
});

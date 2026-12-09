// ---------- página Bots: ayudantes que trabajan solos en el directo ----------
// Cada bot tiene su tarjeta arriba (con si está encendido) y su configuración debajo.
// Usa lo del script principal: $, LEC (lector) y PED (pedidos de música, de pedidos.js).
let BOT_PAG = localStorage.getItem('bot') || 'musica';
function abrirBot(b) {
  BOT_PAG = b; localStorage.setItem('bot', b);
  document.querySelectorAll('#botsSel button').forEach(x => x.classList.toggle('on', x.dataset.b === b));
  document.querySelectorAll('.bot-pag').forEach(x => x.hidden = x.id !== 'bot-' + b);
}
function estadoBots() {
  const m = $('botEstMusica'), l = $('botEstLector');
  const ped = typeof PED !== 'undefined' ? PED : null; // PED es «let» en pedidos.js: no está en window
  if (m) m.textContent = !ped ? '' : !ped.activo ? '⚪ Apagado' : ped.conectado ? '🟢 Funcionando' : '🔴 Sin reproductor';
  if (l) l.textContent = typeof LEC !== 'undefined' && LEC && LEC.activo ? '🟢 Encendido' : '⚪ Apagado';
  const c = $('botEstChat'); if (c && window.CB) c.textContent = CB.activo ? '🟢 Encendido' : '⚪ Apagado';
}
function cargarBots() { abrirBot(BOT_PAG); estadoBots(); }
document.querySelectorAll('#botsSel button').forEach(b => b.onclick = () => { abrirBot(b.dataset.b); estadoBots(); });
setInterval(() => { if ($('p-bots').classList.contains('on')) estadoBots(); }, 2000);
document.head.insertAdjacentHTML('beforeend', `<style>
.bots-sel { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 10px; margin: 4px 0 18px; }
.bots-sel button { display: flex; align-items: center; gap: 12px; text-align: left; padding: 14px 16px; border-radius: 14px; border: 1px solid var(--line-2);
  background: var(--card); color: var(--txt); cursor: pointer; transition: border-color .15s, background .15s; }
.bots-sel button:hover { border-color: var(--acc, #8b5cf6); }
.bots-sel button.on { border-color: var(--acc, #8b5cf6); background: color-mix(in srgb, var(--acc, #8b5cf6) 12%, var(--card)); }
.bots-sel .ic { font-size: 26px; }
.bots-sel .tx { flex: 1; display: flex; flex-direction: column; }
.bots-sel small { color: var(--mut); font-size: 12.5px; }
.bots-sel i { font-style: normal; font-size: 12px; color: var(--mut); margin-top: 4px; }
</style>`);
abrirBot(BOT_PAG); estadoBots(); setTimeout(estadoBots, 500); // el estado de los pedidos llega un momento después

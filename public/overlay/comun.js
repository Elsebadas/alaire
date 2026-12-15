// Funciones comunes de los overlays: conexión en vivo con el panel, parámetros de la URL y texto con emojis
const Q = new URLSearchParams(location.search);
const param = (name, def) => Q.has(name) ? Q.get(name) : def;
const numParam = (name, def) => { const v = Number(param(name, def)); return isNaN(v) ? def : v; };
// ?escala=1.3 agranda todo el overlay
// «Hecho con AlAire» (anuncio.html sin tipo=marca): siempre visible, ni transparente ni diminuto
const ES_ALAIRE = /\/anuncio\.html$/.test(location.pathname) && param('tipo', 'alaire') !== 'marca';
if (ES_ALAIRE) { Q.set('escala', String(Math.max(0.9, numParam('escala', 1)))); Q.delete('opacidad'); Q.delete('opa'); }
document.documentElement.style.fontSize = (16 * numParam('escala', 1)) + 'px';
// OBS 30 o más viejo trae un navegador de 2022 que no entiende color-mix(): las tarjetas de los temas salían transparentes sin avisar
if (window.CSS && !CSS.supports('color', 'color-mix(in srgb, red 50%, blue)')) {
  const aviso = () => { const d = document.createElement('div'); d.textContent = '⚠ Actualiza OBS (versión 31 o más nueva) o tu programa de directo para ver bien este overlay';
    d.style.cssText = 'position:fixed;left:8px;top:8px;right:8px;z-index:2147483647;padding:8px 12px;border-radius:8px;background:#c62828;color:#fff;font:600 16px/1.3 sans-serif';
    document.body.appendChild(d); setTimeout(() => d.remove(), 30000); };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', aviso) : aviso();
}
// ?opa=0.8 (todo el overlay más transparente; ?opacidad= es solo el fondo de las tarjetas) · ?sombra=12 (sombra detrás de lo que se ve): se eligen en 🎨 Overlays para cada uno
(() => {
  const op = ES_ALAIRE ? 1 : Math.max(0.05, Math.min(1, numParam('opa', 1))), so = Math.max(0, Math.min(40, numParam('sombra', 0)));
  if (op >= 1 && !so) return;
  const st = document.createElement('style');
  st.textContent = (op < 1 ? `html { opacity: ${op}; }` : '')
    + (so ? `body > *:not(script):not(style):not(link) { filter: drop-shadow(0 ${Math.round(so * .3)}px ${so}px rgba(0, 0, 0, .7)); }` : '');
  (document.head || document.documentElement).append(st);
})();

// Que nunca se corte: si lo de dentro (con tu diseño, tu letra y tu tamaño) no cabe en la caja que le diste
// en 🎨 Overlays, se encoge solo lo justo para caber. Si cabe, se queda como está.
// (El chat no: ahí lo de arriba se va cortando a propósito para dejar sitio a lo nuevo.)
const AJUSTE_NO = /\/(chat|camara|imagen|efectos|pantalla|escena)\.html$/;
function ajustarCaja() {
  const b = document.body; if (!b || AJUSTE_NO.test(location.pathname) || param('ajustar', '1') === '0') return;
  const base = 16 * numParam('escala', 1), raiz = document.documentElement, W = innerWidth, H = innerHeight;
  if (!W || !H) return;
  const cs = getComputedStyle(b), padB = parseFloat(cs.paddingBottom) || 0, padR = parseFloat(cs.paddingRight) || 0;
  const mide = () => {
    let arr = 0, aba = 0, izq = 0, der = 0, hay = false;
    for (const el of b.children) {
      if (/^(SCRIPT|STYLE|LINK)$/.test(el.tagName) || !el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
      if (getComputedStyle(el).position === 'fixed') continue;
      hay = true;
      arr = Math.min(arr, el.offsetTop); aba = Math.max(aba, el.offsetTop + el.offsetHeight);
      izq = Math.min(izq, el.offsetLeft); der = Math.max(der, el.offsetLeft + el.offsetWidth);
    }
    return hay ? { h: aba + padB - arr, w: der + padR - izq } : { h: 0, w: 0 };
  };
  let f = 1;
  raiz.style.fontSize = base + 'px'; b.style.zoom = '';
  for (let i = 0; i < 6; i++) {
    const m = mide(), k = Math.min(H / (m.h || 1), W / (m.w || 1));
    if (k >= 0.995) break;
    f = Math.max(0.7, f * k * 0.98);
    raiz.style.fontSize = (base * f) + 'px';
    if (f === 0.7) break;
  }
  // si aun así no cabe (hay partes de tamaño fijo, o lo hiciste muy pequeño), se encoge entero, como una foto: nunca se corta
  const m = mide(), k = Math.min(H / (m.h || 1), W / (m.w || 1));
  if (k < 0.995) b.style.zoom = String(Math.max(0.05, k * 0.98));
}
{
  let pend = false;
  const pedir = () => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; ajustarCaja(); }); };
  const empezar = () => {
    pedir();
    new MutationObserver(pedir).observe(document.body, { childList: true, subtree: true, characterData: true });
    if (window.ResizeObserver) new ResizeObserver(pedir).observe(document.body);
    addEventListener('resize', pedir);
    document.fonts?.ready.then(pedir);
    addEventListener('load', pedir);
  };
  if (document.body) empezar(); else addEventListener('DOMContentLoaded', empezar);
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('es', { useGrouping: 'always' }); // 5.000 y no 5000
const pill = p => `<span class="pill ${p}">${p === 'tiktok' ? 'TikTok' : 'Kick'}</span>`;

// Se conecta al panel y se reconecta solo si se corta (por ejemplo, si reinicias el panel)
function conectar({ onInit, onState, onEvent, onMusica, onEspectro, onAlertas }) {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    // si la app se ha actualizado (otra versión), el overlay se recarga solo: OBS y TikTok LIVE Studio no se quedan con el viejo
    if (d.type === 'init' && d.version && window.top === window) { if (conectar.version && conectar.version !== d.version) return location.reload(); conectar.version = d.version; }
    if (d.type === 'init') { onInit?.(d); onState?.(d.state); onMusica?.(d.musica); }
    if (d.type === 'musica') onMusica?.(d.musica);
    if (d.type === 'state') onState?.(d.state);
    if (d.type === 'event') onEvent?.(d.event);
    if (d.type === 'espectro') onEspectro?.(d.b);
    if (d.type === 'alertas') onAlertas?.(d.alertas);
    if (d.type === 'fiesta') dispatchEvent(new Event('fiesta')); // probar la animación de meta cumplida
  };
  ws.onclose = () => setTimeout(() => conectar({ onInit, onState, onEvent, onMusica, onEspectro, onAlertas }), 2000);
}

// --- texto del chat con emotes de Kick, emotes de TikTok y emojis [nombre] de TikTok ---
const TT_EMOJI = { smile:'🙂', happy:'😊', angry:'😠', cry:'😭', embarrassed:'😳', surprised:'😮', wronged:'🥺', shout:'😤', flushed:'😳', yummy:'😋', complacent:'😌', drool:'🤤', scream:'😱', weep:'😢', speechless:'😶', funnyface:'🤪', laughwithtears:'😂', wicked:'😈', facewithrollingeyes:'🙄', sulk:'😒', thinking:'🤔', lovely:'🥰', greedy:'🤑', wow:'😯', joyful:'😁', hehe:'😆', slap:'👋', tears:'🥲', stun:'😵', cute:'🥹', blink:'😉', disdain:'😏', astonish:'😲', rage:'🤬', cool:'😎', excited:'🤩', proud:'😤', smileface:'😃', evil:'👿', angel:'😇', laugh:'😄', pride:'🏳️‍🌈', nap:'😴', loveface:'😍', awkward:'😬', shock:'😨', heart:'❤️', like:'👍', thumbsup:'👍', ok:'👌', clap:'👏', rose:'🌹', fire:'🔥', gift:'🎁', kiss:'😘', sad:'😢', love:'😍', party:'🥳' };
const TT_GUESS = [[/think/,'🤔'],[/laugh|lol|haha/,'😂'],[/cry|tear|sob/,'😭'],[/love|heart/,'❤️'],[/angry|mad|rage/,'😠'],[/cool/,'😎'],[/wow|shock|omg/,'😮'],[/sad/,'😢'],[/happy|smile|joy/,'😊'],[/fire/,'🔥'],[/clap/,'👏'],[/kiss/,'😘'],[/sleep|nap/,'😴']];
function ttEmoji(name) {
  const n = name.toLowerCase();
  if (TT_EMOJI[n]) return TT_EMOJI[n];
  for (const [re, e] of TT_GUESS) if (re.test(n)) return e;
  return null;
}
function textoConEmojis(e) {
  if (e.platform === 'kick')
    return esc(e.text).replace(/\[emote:(\d+):([^\]]*)\]/g, (_, id, name) => `<img class="emo" src="https://files.kick.com/emotes/${id}/fullsize" alt="${name}">`);
  const chars = Array.from(e.text || ''), byIndex = {};
  (e.emotes || []).forEach(x => (byIndex[x.index] = byIndex[x.index] || []).push(x.url));
  let out = '';
  for (let i = 0; i <= chars.length; i++) {
    (byIndex[i] || []).forEach(u => out += `<img class="emo" src="${esc(u)}" alt="">`);
    if (i < chars.length) out += esc(chars[i]);
  }
  return out.replace(/\[([a-zA-Z0-9_]+)\]/g, (m, name) => { const em = ttEmoji(name); return em || `<span class="temo">${name}</span>`; });
}

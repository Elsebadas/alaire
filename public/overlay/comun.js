// Funciones comunes de los overlays: conexión en vivo con el panel, parámetros de la URL y texto con emojis
const Q = new URLSearchParams(location.search);
const param = (name, def) => Q.has(name) ? Q.get(name) : def;
const numParam = (name, def) => { const v = Number(param(name, def)); return isNaN(v) ? def : v; };
// ?escala=1.3 agranda todo el overlay
document.documentElement.style.fontSize = (16 * numParam('escala', 1)) + 'px';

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

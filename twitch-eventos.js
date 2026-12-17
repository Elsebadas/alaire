// ---------- Twitch: seguidores y canjes de puntos por la vía oficial (EventSub por WebSocket) ----------
// El chat de Twitch no dice quién te sigue. Para eso, el streamer pulsa una vez «Conectar» en Inicio, acepta en twitch.tv/activate
// con su cuenta y listo: usa la app pública de AlAire (proyecto.json), sin clave secreta. Las claves se quedan en este PC
// (datos/twitch-eventos.json): nunca van a los overlays ni al móvil.
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const ESCOPOS = 'moderator:read:followers channel:read:redemptions';
const WS_URL = 'wss://eventsub.wss.twitch.tv/ws';

module.exports = function twitchEventos({ app, DATA_DIR, canalTwitch, pushEvent, log, esEstePC, clientIdApp, urls = {} }) {
  const FILE = path.join(DATA_DIR, 'twitch-eventos.json');
  const ID_URL = urls.id || 'https://id.twitch.tv', API = urls.api || 'https://api.twitch.tv', EVENTSUB = urls.ws || WS_URL;
  let C = {}; try { C = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch {}
  const guardar = () => { try { fs.writeFileSync(FILE, JSON.stringify(C)); } catch {} };
  let pend = null, pendT = null, error = '', ws = null, vigilaT = null, escuchando = false, gen = 0;
  const vistos = new Set();
  const pedir = (url, op = {}) => fetch(url, { ...op, signal: AbortSignal.timeout(10000) });
  const form = o => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });
  const conectado = () => !!(C.access && C.refresh && C.userId);
  const canal = () => String(canalTwitch() || '').trim().replace(/^.*twitch\.tv\//i, '').replace(/^[@#]/, '').split(/[/?]/)[0].toLowerCase();
  const estado = () => ({ conectado: conectado(), login: C.login || '', escuchando, disponible: !!clientIdApp(), error,
    otroCanal: conectado() && canal() && canal() !== String(C.login || '').toLowerCase() ? canal() : '',
    codigo: pend ? { codigo: pend.codigo, url: pend.url } : null });

  // ---------- claves ----------
  let renovando = null;
  async function renovar() {
    const r = await pedir(ID_URL + '/oauth2/token', form({ client_id: C.app, grant_type: 'refresh_token', refresh_token: C.refresh }));
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.access_token) {
      if (r.status === 400 || r.status === 401) { C = {}; guardar(); error = 'Twitch cerró la sesión: vuelve a conectar'; cerrar(); }
      return false;
    }
    Object.assign(C, { access: d.access_token, refresh: d.refresh_token || C.refresh, expira: Date.now() + (d.expires_in || 14000) * 1000 }); guardar();
    return true;
  }
  async function token() {
    if (!conectado()) return '';
    if (Date.now() > (C.expira || 0) - 60e3) { renovando ||= renovar().finally(() => { renovando = null; }); if (!(await renovando)) return ''; }
    return C.access;
  }
  const cab = tok => ({ Authorization: 'Bearer ' + tok, 'Client-Id': C.app });

  // ---------- entrar con un código (twitch.tv/activate) ----------
  app.post('/api/twitch-eventos/entrar', async (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    const id = clientIdApp(); if (!id) return res.status(400).json({ error: 'Esta versión no trae la app de Twitch de AlAire' });
    try {
      const r = await pedir(ID_URL + '/oauth2/device', form({ client_id: id, scopes: ESCOPOS }));
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.device_code) return res.status(400).json({ error: 'Twitch no dio el código' + (d.message ? ': ' + d.message : '') });
      pend = { id, device: d.device_code, codigo: d.user_code, url: d.verification_uri, hasta: Date.now() + (d.expires_in || 1800) * 1000, cada: Math.max(5, d.interval || 5) };
      error = ''; clearTimeout(pendT); pendT = setTimeout(esperar, pend.cada * 1000);
      res.json({ ok: true, ...estado() });
    } catch { res.status(500).json({ error: 'No se pudo hablar con Twitch (¿hay internet?)' }); }
  });
  async function esperar() {
    const p = pend; if (!p) return;
    if (Date.now() > p.hasta) { pend = null; error = 'El código caducó: pulsa otra vez «Conectar»'; return; }
    try {
      const r = await pedir(ID_URL + '/oauth2/token', form({ client_id: p.id, scopes: ESCOPOS, device_code: p.device, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }));
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.access_token) {
        pend = null;
        C = { app: p.id, access: d.access_token, refresh: d.refresh_token, expira: Date.now() + (d.expires_in || 14000) * 1000 };
        const u = await pedir(API + '/helix/users', { headers: cab(d.access_token) }).then(x => x.json()).catch(() => ({}));
        C.userId = u?.data?.[0]?.id || ''; C.login = String(u?.data?.[0]?.login || '').slice(0, 40);
        if (!C.userId) { C = {}; error = 'Twitch no dijo qué cuenta es: vuelve a probar'; return; }
        error = ''; guardar(); log('twitch', `Seguidores y canjes conectados (${C.login})`); abrir(); return;
      }
      const msg = String(d.message || '');
      if (/pending/i.test(msg)) { pendT = setTimeout(esperar, p.cada * 1000); return; }
      if (/slow/i.test(msg)) { p.cada += 5; pendT = setTimeout(esperar, p.cada * 1000); return; }
      pend = null; error = /denied/i.test(msg) ? 'No diste permiso en Twitch' : 'Twitch no aceptó la conexión' + (msg ? ': ' + msg.slice(0, 80) : '');
    } catch { pendT = setTimeout(esperar, p.cada * 1000); } // sin internet un momento: se sigue esperando
  }
  app.get('/api/twitch-eventos', (req, res) => esEstePC(req) ? res.json(estado()) : res.status(403).json({ error: 'Solo desde el PC' }));
  app.post('/api/twitch-eventos/salir', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    C = {}; pend = null; clearTimeout(pendT); error = ''; guardar(); cerrar(); res.json({ ok: true, ...estado() });
  });

  // ---------- escuchar (EventSub por WebSocket) ----------
  function cerrar() {
    gen++; clearTimeout(vigilaT); escuchando = false;
    if (ws) { ws.removeAllListeners(); ws.on('error', () => {}); try { ws.close(); } catch {} ws = null; }
  }
  // url: la de reconexión que manda Twitch (ahí las suscripciones ya están hechas)
  function abrir(url, yaSuscrito) {
    if (!url) cerrar(); else { gen++; clearTimeout(vigilaT); }
    if (!conectado()) return;
    const g = gen, s = new WebSocket(url || EVENTSUB), viejo = ws; ws = s;
    let espera = 30;
    const vigilar = () => { clearTimeout(vigilaT); vigilaT = setTimeout(() => { if (g === gen) { escuchando = false; abrir(); } }, (espera + 10) * 1000); };
    s.on('message', async raw => {
      if (g !== gen) return;
      let m; try { m = JSON.parse(raw); } catch { return; }
      const tipo = m.metadata?.message_type; vigilar();
      if (tipo === 'session_welcome') {
        espera = m.payload?.session?.keepalive_timeout_seconds || 30; vigilar();
        if (viejo && viejo !== s) { viejo.removeAllListeners(); viejo.on('error', () => {}); try { viejo.close(); } catch {} }
        // sin poder suscribirse no se reintenta enseguida (si no, Twitch corta y vuelve a empezar sin parar): otra vez en 1 minuto
        if (!yaSuscrito && !(await suscribir(m.payload.session.id))) { if (g === gen) { cerrar(); vigilaT = setTimeout(abrir, 60000); } return; }
        escuchando = true; return;
      }
      if (tipo === 'session_reconnect') return abrir(m.payload?.session?.reconnect_url, true);
      if (tipo === 'revocation') { escuchando = false; error = 'Twitch quitó el permiso: vuelve a conectar'; return; }
      if (tipo === 'notification') {
        const id = m.metadata?.message_id; if (id) { if (vistos.has(id)) return; vistos.add(id); if (vistos.size > 500) vistos.delete(vistos.values().next().value); }
        evento(m.metadata?.subscription_type || m.payload?.subscription?.type, m.payload?.event || {});
      }
    });
    s.on('close', () => { if (g === gen && ws === s) { escuchando = false; clearTimeout(vigilaT); vigilaT = setTimeout(() => g === gen && abrir(), 5000); } });
    s.on('error', () => {});
  }
  async function suscribir(sesion) {
    const tok = await token(); if (!tok) return false;
    const pon = (type, version, condition) => pedir(API + '/helix/eventsub/subscriptions', { method: 'POST', headers: { ...cab(tok), 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, version, condition, transport: { method: 'websocket', session_id: sesion } }) });
    const yo = C.userId;
    const f = await pon('channel.follow', '2', { broadcaster_user_id: yo, moderator_user_id: yo }).catch(() => null);
    if (!f || !f.ok) {
      if (f?.status === 401 && await renovar()) { setTimeout(abrir, 0); return false; }
      error = 'Twitch no deja escuchar los seguidores' + (f ? ` (${f.status})` : ' (sin internet)'); return false;
    }
    // canjes: solo canales afiliados o partner tienen puntos; si no hay, no pasa nada
    await pon('channel.channel_points_custom_reward_redemption.add', '1', { broadcaster_user_id: yo }).catch(() => null);
    error = ''; return true;
  }
  async function foto(id) {
    try {
      const tok = await token(); if (!tok || !id) return '';
      const d = await pedir(API + '/helix/users?id=' + encodeURIComponent(id), { headers: cab(tok), signal: AbortSignal.timeout(1500) }).then(x => x.json());
      const u = d?.data?.[0]?.profile_image_url || '';
      return /^https:\/\/static-cdn\.jtvnw\.net\//.test(u) ? u : '';
    } catch { return ''; }
  }
  async function evento(tipo, e) {
    const user = e.user_name || e.user_login || '?';
    if (tipo === 'channel.follow') return pushEvent({ platform: 'twitch', kind: 'follow', type: 'follow', user, avatar: await foto(e.user_id), text: 'te empezó a seguir' });
    if (tipo === 'channel.channel_points_custom_reward_redemption.add') {
      const titulo = e.reward?.title || 'recompensa', nota = e.user_input || '';
      return pushEvent({ platform: 'twitch', kind: 'follow', type: 'reward', reward: titulo, note: nota, user, text: `canjeó «${titulo}»${nota ? `: ${nota}` : ''}` });
    }
  }

  if (conectado()) setTimeout(abrir, 1500);
  // con esto conectado, los canjes ya llegan por aquí (todos, no solo los que piden texto): el chat no los repite
  return { canjes: () => escuchando, estado, _prueba: { evento, abrir, cerrar } };
};

// ---------- Bot de chat, fase 2: escribir en el chat de verdad de Kick y Twitch ----------
// Con la API oficial de cada una y la cuenta que conecte el streamer (la suya o una cuenta aparte para el bot).
//  · Kick: pide una clave secreta, que no puede ir en el instalador. Dos formas:
//      - «app de AlAire»: el creador tiene su app de Kick y un pequeño servidor (servidor-kick/worker.js en Cloudflare)
//        que guarda el secreto y solo hace el cambio de permisos y las renovaciones. El streamer solo pulsa «Conectar».
//      - «app propia»: el streamer crea su app en kick.com/settings/developer y pega aquí su Client ID y su secreto.
//    Inicio de sesión con OAuth 2.1 + PKCE; vuelve a http://localhost:PUERTO/kick/vuelta
//  · Twitch: «Device Code Flow» con una app pública (sin clave secreta): el Client ID lo pone el creador de AlAire
//    (proyecto.json) o el propio streamer. Se escribe un código en twitch.tv/activate y listo.
// Los tokens se guardan solo en este PC (chatbot-cuentas.json): no van ni a los overlays ni al móvil.
const fs = require('fs'), path = require('path'), crypto = require('crypto');

module.exports = ({ app, DATA_DIR, PORT, config, twitchClientIdApp, kickAppAlaire = () => null, esEstePC }) => {
  const FILE = path.join(DATA_DIR, 'chatbot-cuentas.json');
  let C = { kick: {}, twitch: {} };
  try { const d = JSON.parse(fs.readFileSync(FILE, 'utf8')); C = { kick: d.kick || {}, twitch: d.twitch || {} }; } catch {}
  const guardar = () => { try { fs.writeFileSync(FILE, JSON.stringify(C, null, 1)); } catch {} };
  const errores = { kick: '', twitch: '' };
  const KICK_VUELTA = `http://localhost:${PORT}/kick/vuelta`;
  const pedir = (url, op = {}) => fetch(url, { ...op, signal: AbortSignal.timeout(10000) });
  const form = o => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });

  const twitchId = () => C.twitch.clientId || twitchClientIdApp() || '';
  const propiaKick = () => !!(C.kick.clientId && C.kick.secret);
  // con qué app se conecta Kick: la propia si la hay; si no, la de AlAire (si el creador la puso)
  const kickModo = () => propiaKick() ? 'propia' : kickAppAlaire() ? 'alaire' : '';
  const kickClientId = () => (C.kick.modo || kickModo()) === 'alaire' ? kickAppAlaire()?.clientId || '' : C.kick.clientId || '';
  // pide claves a Kick: directamente con el secreto propio, o a través del servidor de AlAire
  async function kickClaves(datos) {
    if ((C.kick.modo || kickModo()) === 'alaire') {
      const a = kickAppAlaire(); if (!a) return { r: { ok: false, status: 503 }, d: { error: 'La app de Kick de AlAire no está disponible' } };
      const r = await pedir(a.servidor + (datos.grant_type === 'refresh_token' ? '/renovar' : '/token'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos.grant_type === 'refresh_token' ? { refresh_token: datos.refresh_token } : { code: datos.code, code_verifier: datos.code_verifier }) });
      return { r, d: await r.json().catch(() => ({})) };
    }
    const r = await pedir('https://id.kick.com/oauth/token', form({ ...datos, client_id: C.kick.clientId, client_secret: C.kick.secret }));
    return { r, d: await r.json().catch(() => ({})) };
  }
  const conectado = p => !!(C[p]?.access && C[p]?.refresh);
  function estado() {
    return {
      kick: { conectado: conectado('kick'), login: C.kick.login || '', tieneApp: !!kickModo(), propia: propiaKick(), alaire: !!kickAppAlaire(), clientId: C.kick.clientId || '', vuelta: KICK_VUELTA, canal: config.kick || '', error: errores.kick },
      twitch: { conectado: conectado('twitch'), login: C.twitch.login || '', disponible: !!twitchId(), propio: !!C.twitch.clientId, canal: config.twitch || '', codigo: twPend ? { codigo: twPend.codigo, url: twPend.url } : null, error: errores.twitch },
    };
  }

  // ---------------- Kick ----------------
  let kickPend = null;
  async function kickRenovar() {
    const { r, d } = await kickClaves({ grant_type: 'refresh_token', refresh_token: C.kick.refresh });
    if (!r.ok || !d.access_token) { if (r.status === 400 || r.status === 401) { C.kick = { clientId: C.kick.clientId, secret: C.kick.secret }; guardar(); errores.kick = 'Kick cerró la sesión: vuelve a conectar'; } return false; }
    Object.assign(C.kick, { access: d.access_token, refresh: d.refresh_token || C.kick.refresh, expira: Date.now() + (d.expires_in || 3600) * 1000 }); guardar();
    return true;
  }
  async function kickToken() {
    if (!conectado('kick')) return '';
    if (Date.now() > (C.kick.expira || 0) - 60e3 && !(await kickRenovar())) return '';
    return C.kick.access;
  }
  // el canal donde se escribe: el de Ajustes (puede ser distinto de la cuenta conectada, p. ej. una cuenta «bot»)
  const kickCanales = new Map();
  async function kickCanalId(tok) {
    const slug = String(config.kick || C.kick.login || '').toLowerCase();
    if (!slug) return null;
    if (kickCanales.has(slug)) return kickCanales.get(slug);
    const r = await pedir('https://api.kick.com/public/v1/channels?slug=' + encodeURIComponent(slug), { headers: { Authorization: 'Bearer ' + tok } });
    const d = await r.json().catch(() => ({}));
    const id = d?.data?.[0]?.broadcaster_user_id || (slug === String(C.kick.login).toLowerCase() ? C.kick.userId : null);
    if (id) kickCanales.set(slug, id);
    return id;
  }
  async function kickEnviar(texto) {
    const tok = await kickToken(); if (!tok) return false;
    const canal = await kickCanalId(tok);
    if (!canal) { errores.kick = 'No encuentro tu canal de Kick: revisa el nombre en Ajustes'; return false; }
    const r = await pedir('https://api.kick.com/public/v1/chat', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'user', broadcaster_user_id: Number(canal), content: texto }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok && d?.data?.is_sent !== false) { errores.kick = ''; return true; }
    errores.kick = r.status === 401 || r.status === 403 ? 'Kick no deja escribir con esa cuenta (¿está baneada o el chat es solo para seguidores?)'
      : r.status === 429 ? 'Kick: demasiados mensajes seguidos' : 'Kick no aceptó el mensaje' + (d?.message ? ': ' + String(d.message).slice(0, 120) : '');
    return false;
  }
  app.post('/api/chatbot/kick/app', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    const id = String(req.body?.clientId || '').trim(), sec = String(req.body?.secret || '').trim();
    if (!id && !sec) { C.kick = {}; errores.kick = ''; guardar(); return res.json({ ok: true, cuentas: estado() }); } // quitar la app propia
    if (!/^[\w.-]{8,200}$/.test(id) || !/^[\w.-]{8,300}$/.test(sec)) return res.status(400).json({ error: 'Pega el Client ID y el Client Secret de tu app de Kick' });
    if (id !== C.kick.clientId || sec !== C.kick.secret) C.kick = { clientId: id, secret: sec }; // otra app: hay que volver a entrar
    errores.kick = ''; guardar(); res.json({ ok: true, cuentas: estado() });
  });
  app.get('/api/chatbot/kick/entrar', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    const modo = kickModo();
    if (!modo) return res.status(400).json({ error: 'Primero pega el Client ID y el Client Secret de tu app de Kick' });
    const verificador = crypto.randomBytes(48).toString('base64url');
    kickPend = { estado: crypto.randomBytes(16).toString('hex'), verificador, modo, hasta: Date.now() + 10 * 60e3 };
    res.json({ url: 'https://id.kick.com/oauth/authorize?' + new URLSearchParams({ client_id: modo === 'alaire' ? kickAppAlaire().clientId : C.kick.clientId, response_type: 'code', redirect_uri: KICK_VUELTA,
      scope: 'user:read channel:read chat:write', code_challenge: crypto.createHash('sha256').update(verificador).digest('base64url'), code_challenge_method: 'S256', state: kickPend.estado }) });
  });
  const pagina = (ok, texto) => `<!DOCTYPE html><meta charset="utf-8"><title>AlAire · Bot de chat</title>
<body style="font:16px system-ui;background:#111;color:#eee;display:grid;place-items:center;height:100vh;margin:0;text-align:center">
<div><div style="font-size:48px">${ok ? '✅' : '⚠️'}</div><h2>${texto}</h2><p style="color:#999">${ok ? 'Ya puedes cerrar esta pestaña y volver a AlAire.' : 'Vuelve a AlAire y pulsa otra vez «Conectar Kick».'}</p></div>`;
  app.get('/kick/vuelta', async (req, res) => {
    if (!esEstePC(req)) return res.status(403).send('Solo desde el PC');
    const { code, state, error: err } = req.query, p = kickPend;
    if (!p || state !== p.estado || p.hasta < Date.now()) return res.send(pagina(false, 'Este inicio de sesión ya no vale'));
    kickPend = null;
    if (err || !code) return res.send(pagina(false, 'Kick no dio permiso'));
    try {
      C.kick.modo = p.modo;
      const { r, d } = await kickClaves({ grant_type: 'authorization_code', code: String(code), redirect_uri: KICK_VUELTA, code_verifier: p.verificador });
      if (!r.ok || !d.access_token) { delete C.kick.modo; return res.send(pagina(false, p.modo === 'alaire' ? 'Kick no aceptó la conexión. Inténtalo de nuevo en un momento.' : 'Kick no aceptó la conexión (revisa el Client Secret)')); }
      Object.assign(C.kick, { access: d.access_token, refresh: d.refresh_token, expira: Date.now() + (d.expires_in || 3600) * 1000 });
      const u = await pedir('https://api.kick.com/public/v1/users', { headers: { Authorization: 'Bearer ' + d.access_token } }).then(x => x.json()).catch(() => ({}));
      C.kick.userId = u?.data?.[0]?.user_id || null; C.kick.login = String(u?.data?.[0]?.name || '').slice(0, 40);
      kickCanales.clear(); errores.kick = ''; guardar();
      res.send(pagina(true, 'Kick conectado' + (C.kick.login ? ' como ' + C.kick.login.replace(/[<>&"]/g, '') : '')));
    } catch { res.send(pagina(false, 'No se pudo hablar con Kick (¿hay internet?)')); }
  });

  // ---------------- Twitch ----------------
  let twPend = null, twTimer = null;
  async function twitchRenovar() {
    // app pública: sin clave secreta; cada token de renovar vale una sola vez (hay que guardar el nuevo)
    const r = await pedir('https://id.twitch.tv/oauth2/token', form({ client_id: C.twitch.app || twitchId(), grant_type: 'refresh_token', refresh_token: C.twitch.refresh }));
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.access_token) { if (r.status === 400 || r.status === 401) { C.twitch = { clientId: C.twitch.clientId }; guardar(); errores.twitch = 'Twitch cerró la sesión: vuelve a conectar'; } return false; }
    Object.assign(C.twitch, { access: d.access_token, refresh: d.refresh_token || C.twitch.refresh, expira: Date.now() + (d.expires_in || 14000) * 1000 }); guardar();
    return true;
  }
  let renovandoTw = null;
  async function twitchToken() {
    if (!conectado('twitch')) return '';
    if (Date.now() > (C.twitch.expira || 0) - 60e3) { renovandoTw ||= twitchRenovar().finally(() => { renovandoTw = null; }); if (!(await renovandoTw)) return ''; }
    return C.twitch.access;
  }
  const twH = tok => ({ Authorization: 'Bearer ' + tok, 'Client-Id': C.twitch.app || twitchId() });
  const twCanales = new Map();
  async function twitchEnviar(texto) {
    const tok = await twitchToken(); if (!tok) return false;
    const login = String(config.twitch || C.twitch.login || '').toLowerCase();
    let canal = twCanales.get(login);
    if (!canal) {
      const d = await pedir('https://api.twitch.tv/helix/users?login=' + encodeURIComponent(login), { headers: twH(tok) }).then(x => x.json()).catch(() => ({}));
      canal = d?.data?.[0]?.id; if (canal) twCanales.set(login, canal);
    }
    if (!canal) { errores.twitch = 'No encuentro tu canal de Twitch: revisa el nombre en Ajustes'; return false; }
    const r = await pedir('https://api.twitch.tv/helix/chat/messages', { method: 'POST', headers: { ...twH(tok), 'Content-Type': 'application/json' },
      body: JSON.stringify({ broadcaster_id: canal, sender_id: C.twitch.userId, message: texto }) });
    const d = await r.json().catch(() => ({}));
    const m = d?.data?.[0];
    if (r.ok && m?.is_sent) { errores.twitch = ''; return true; }
    errores.twitch = m?.drop_reason?.message ? 'Twitch no lo publicó: ' + String(m.drop_reason.message).slice(0, 120)
      : r.status === 401 ? 'Twitch cerró la sesión: vuelve a conectar' : r.status === 429 ? 'Twitch: demasiados mensajes seguidos' : 'Twitch no aceptó el mensaje';
    return false;
  }
  app.post('/api/chatbot/twitch/app', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    const id = String(req.body?.clientId || '').trim();
    if (id && !/^[a-z0-9]{20,40}$/i.test(id)) return res.status(400).json({ error: 'El Client ID de Twitch son unas 30 letras y números' });
    if (id !== (C.twitch.clientId || '')) C.twitch = id ? { clientId: id } : {};
    errores.twitch = ''; guardar(); res.json({ ok: true, cuentas: estado() });
  });
  app.post('/api/chatbot/twitch/entrar', async (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    const id = twitchId();
    if (!id) return res.status(400).json({ error: 'Falta el Client ID de Twitch' });
    try {
      const r = await pedir('https://id.twitch.tv/oauth2/device', form({ client_id: id, scopes: 'user:write:chat' }));
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.device_code) return res.status(400).json({ error: 'Twitch no dio el código' + (d.message ? ': ' + d.message : '') + '. ¿La app es de tipo «Público»?' });
      twPend = { id, device: d.device_code, codigo: d.user_code, url: d.verification_uri, hasta: Date.now() + (d.expires_in || 1800) * 1000, cada: Math.max(5, d.interval || 5) };
      clearTimeout(twTimer); twTimer = setTimeout(twitchEsperar, twPend.cada * 1000);
      res.json({ ok: true, codigo: d.user_code, url: d.verification_uri });
    } catch { res.status(500).json({ error: 'No se pudo hablar con Twitch (¿hay internet?)' }); }
  });
  // mientras el streamer acepta en twitch.tv/activate, se pregunta cada pocos segundos
  async function twitchEsperar() {
    const p = twPend; if (!p) return;
    if (Date.now() > p.hasta) { twPend = null; errores.twitch = 'El código caducó: pulsa otra vez «Conectar Twitch»'; return; }
    try {
      const r = await pedir('https://id.twitch.tv/oauth2/token', form({ client_id: p.id, scopes: 'user:write:chat', device_code: p.device, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }));
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.access_token) {
        twPend = null;
        C.twitch = { clientId: C.twitch.clientId, app: p.id, access: d.access_token, refresh: d.refresh_token, expira: Date.now() + (d.expires_in || 14000) * 1000 };
        const u = await pedir('https://api.twitch.tv/helix/users', { headers: twH(d.access_token) }).then(x => x.json()).catch(() => ({}));
        C.twitch.userId = u?.data?.[0]?.id || ''; C.twitch.login = String(u?.data?.[0]?.login || '').slice(0, 40);
        twCanales.clear(); errores.twitch = ''; guardar(); return;
      }
      const msg = String(d.message || '');
      if (/pending/i.test(msg)) { twTimer = setTimeout(twitchEsperar, p.cada * 1000); return; }
      if (/slow/i.test(msg)) { p.cada += 5; twTimer = setTimeout(twitchEsperar, p.cada * 1000); return; }
      twPend = null; errores.twitch = /denied/i.test(msg) ? 'No diste permiso en Twitch' : 'Twitch no aceptó la conexión' + (msg ? ': ' + msg.slice(0, 80) : '');
    } catch { twTimer = setTimeout(twitchEsperar, p.cada * 1000); } // sin internet un momento: se sigue esperando
  }

  app.post('/api/chatbot/salir', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    const p = req.body?.plataforma;
    if (p === 'kick') { C.kick = { clientId: C.kick.clientId, secret: C.kick.secret }; kickCanales.clear(); }
    else if (p === 'twitch') { C.twitch = { clientId: C.twitch.clientId }; twPend = null; clearTimeout(twTimer); twCanales.clear(); }
    else return res.status(400).json({ error: 'Plataforma desconocida' });
    errores[p] = ''; guardar(); res.json({ ok: true, cuentas: estado() });
  });
  app.get('/api/chatbot/cuentas', (req, res) => esEstePC(req) ? res.json(estado()) : res.status(403).json({ error: 'Solo desde el PC' }));

  // lo que la cuenta conectada escribe vuelve por la lectura del chat: con esto se reconoce (para no enseñarlo dos veces)
  const login = p => String(C[p]?.login || '').toLowerCase();
  const enviar = (p, texto) => (p === 'kick' ? kickEnviar(texto) : p === 'twitch' ? twitchEnviar(texto) : Promise.resolve(false))
    .catch(() => { errores[p] = 'Sin conexión con ' + (p === 'kick' ? 'Kick' : 'Twitch'); return false; });
  // el canal por la API oficial (kick.com/api/v2 a veces responde 403): para saber si está en directo y cuántos lo ven
  async function kickCanal(slug) {
    const tok = await kickToken(); if (!tok) return null;
    const r = await pedir('https://api.kick.com/public/v1/channels?slug=' + encodeURIComponent(slug), { headers: { Authorization: 'Bearer ' + tok } });
    return r.ok ? (await r.json().catch(() => ({})))?.data?.[0] || null : null;
  }
  return { enviar, conectado, login, estado, kickCanal };
};

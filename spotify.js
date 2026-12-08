// ---------- Spotify: pedidos de música y «ahora suena» con la API oficial de Spotify ----------
// Cada streamer crea su propia app en developer.spotify.com (gratis, con su cuenta Premium) y pega aquí su Client ID.
// Se entra con PKCE: no hace falta ninguna clave secreta, y los permisos (tokens) se guardan solo en este PC
// (datos/spotify.json); nunca se mandan a los overlays ni al móvil.
// Permisos que se piden: ver qué suena y controlar la reproducción (cola y saltar). Nada de la biblioteca ni del perfil.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const FALSO = process.env.SL_SPOTIFY; // solo para pruebas: un Spotify falso en este PC
const CUENTAS = FALSO || 'https://accounts.spotify.com', API = FALSO ? FALSO + '/v1' : 'https://api.spotify.com/v1';
const PERMISOS = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';

module.exports = function spotify({ app, DATA_DIR, PORT, alCambiar, alSonar }) {
  const FILE = path.join(DATA_DIR, 'spotify.json');
  let s = {}; // { clientId, refresh, access, expira }
  try { s = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch {}
  const guardar = () => { try { fs.writeFileSync(FILE, JSON.stringify(s, null, 2)); } catch {} };
  // Spotify solo acepta direcciones de vuelta con la IP 127.0.0.1 (no «localhost»)
  const VUELTA = `http://127.0.0.1:${PORT}/spotify/vuelta`;
  let error = '', pendiente = null; // pendiente: { estado, verificador, hasta } mientras se inicia sesión

  // ---------- tokens ----------
  async function token() {
    if (s.access && s.expira > Date.now() + 30e3) return s.access;
    if (!s.refresh || !s.clientId) return null;
    const r = await fetch(CUENTAS + '/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refresh, client_id: s.clientId }), signal: AbortSignal.timeout(10000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      // permiso retirado o app borrada: hay que volver a iniciar sesión
      if (d.error === 'invalid_grant' || d.error === 'invalid_client') { s.refresh = s.access = ''; guardar(); falla('Spotify cerró la sesión. Vuelve a pulsar «Iniciar sesión con Spotify».'); }
      return null;
    }
    s.access = d.access_token; s.expira = Date.now() + (d.expires_in || 3600) * 1000;
    if (d.refresh_token) s.refresh = d.refresh_token; // con PKCE, Spotify puede darlo nuevo
    guardar();
    return s.access;
  }
  function falla(t) { if (t !== error) { error = t; alCambiar(); } }

  // llamada a la API; devuelve { status, data }
  async function api(metodo, ruta, reintento = true) {
    const t = await token();
    if (!t) return { status: 0 };
    const r = await fetch(API + ruta, { method: metodo, headers: { Authorization: 'Bearer ' + t }, signal: AbortSignal.timeout(10000) });
    if (r.status === 401 && reintento) { s.access = ''; return api(metodo, ruta, false); }
    if (r.status === 429) { espera = Date.now() + (Number(r.headers.get('retry-after')) || 5) * 1000; }
    const txt = await r.text();
    let data = null; try { data = txt ? JSON.parse(txt) : null; } catch {}
    return { status: r.status, data };
  }
  let espera = 0; // Spotify pidió frenar (429)

  // qué significa cada error de Spotify, dicho claro
  const porque = ({ status, data }) => {
    const raz = data?.error?.reason || '';
    if (status === 0) return 'Spotify no está conectado';
    if (raz === 'NO_ACTIVE_DEVICE' || status === 404) return 'Abre Spotify y dale play a algo (no hay ningún Spotify sonando)';
    if (raz === 'PREMIUM_REQUIRED') return 'Tu cuenta de Spotify no es Premium';
    if (status === 403) return 'Spotify no deja usar tu app: ¿tu cuenta está en «User Management» de tu app de Spotify, y es Premium?';
    if (status === 429) return 'Spotify pide ir más despacio; prueba en unos segundos';
    return 'Spotify no contestó bien (' + status + ')';
  };

  // ---------- reproductor (lo que usan los pedidos) ----------
  const conectado = () => !!(s.clientId && s.refresh);
  let ahora = {}; // lo que suena: { title, artist, uri, … }
  async function pedir(consulta, por, maxSecs) {
    if (Date.now() < espera) return { ok: false, error: 'Spotify pide ir más despacio; prueba en unos segundos' };
    let uri = null, pista = null;
    const id = (consulta.match(/open\.spotify\.com\/(?:intl-\w+\/)?track\/([A-Za-z0-9]{22})/) || consulta.match(/^spotify:track:([A-Za-z0-9]{22})$/) || [])[1];
    if (id) {
      // un enlace de Spotify: no se puede preguntar por la canción suelta (Spotify lo quitó), va directa a la cola
      uri = 'spotify:track:' + id;
    } else {
      const r = await api('GET', '/search?type=track&limit=5&q=' + encodeURIComponent(consulta.slice(0, 100)));
      if (r.status !== 200) return { ok: false, error: porque(r) };
      const items = (r.data?.tracks?.items || []).filter(Boolean);
      if (!items.length) return { ok: false, error: 'nothing found' };
      pista = items.find(t => !maxSecs || t.duration_ms / 1000 <= maxSecs);
      if (!pista) return { ok: false, error: 'too long', title: items[0].name };
      uri = pista.uri;
    }
    const q = await api('POST', '/me/player/queue?uri=' + encodeURIComponent(uri));
    if (q.status !== 200 && q.status !== 204) return { ok: false, error: porque(q) };
    // cuántas hay antes (si Spotify todavía lo deja ver)
    let ahead = null;
    const c = await api('GET', '/me/player/queue').catch(() => null);
    if (c?.status === 200 && Array.isArray(c.data?.queue)) { const i = c.data.queue.findIndex(t => t?.uri === uri); if (i >= 0) ahead = i; }
    sondear(); // que el overlay se entere pronto
    return { ok: true, title: pista?.name || 'la canción del enlace', artist: (pista?.artists || []).map(a => a.name).join(', '), ahead };
  }
  async function siguiente() { const r = await api('POST', '/me/player/next'); setTimeout(sondear, 600); return r.status === 200 || r.status === 204; }

  // ---------- qué suena (para el overlay de música) ----------
  let sondeando = false, timer = null;
  async function sondear() {
    clearTimeout(timer);
    if (!conectado()) { if (ahora.title) { ahora = {}; alSonar(null); } return; }
    if (sondeando) return; sondeando = true;
    let cada = 3000;
    try {
      if (Date.now() < espera) { cada = espera - Date.now(); return; }
      const r = await api('GET', '/me/player/currently-playing');
      if (r.status === 200 && r.data?.item) {
        const t = r.data.item;
        ahora = { title: t.name || '', artist: (t.artists || t.show && [t.show] || []).map(a => a.name).join(', '), uri: t.uri,
          cover: ((t.album || t).images || [])[0]?.url || '', playing: !!r.data.is_playing, position: (r.data.progress_ms || 0) / 1000, duration: (t.duration_ms || 0) / 1000 };
        alSonar(ahora); if (error) falla('');
      } else if (r.status === 204 || r.status === 200) { if (ahora.title) { ahora = {}; alSonar(null); } cada = 5000; if (error) falla(''); }
      else { if (r.status !== 0) falla(porque(r)); cada = 10000; }
    } catch { cada = 10000; } // sin internet: se vuelve a probar
    finally { sondeando = false; timer = setTimeout(sondear, cada); }
  }

  // ---------- rutas: solo desde este PC (la app pone el PIN para el resto) ----------
  const soloPC = (req, res) => {
    const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
    if (ip === '127.0.0.1' || ip === '::1') return true;
    res.status(403).json({ error: 'Spotify se conecta solo desde el PC del directo' }); return false;
  };
  app.post('/api/spotify/clientid', (req, res) => {
    if (!soloPC(req, res)) return;
    const id = String(req.body?.clientId || '').trim();
    if (!/^[0-9a-f]{32}$/i.test(id)) return res.status(400).json({ error: 'El Client ID son 32 letras y números. Cópialo de tu app en developer.spotify.com' });
    if (id !== s.clientId) s = { clientId: id }; // otra app: hay que iniciar sesión de nuevo
    guardar(); falla(''); alCambiar(); res.json({ ok: true });
  });
  // empieza el inicio de sesión: la app abre esta dirección en el navegador
  app.get('/api/spotify/entrar', (req, res) => {
    if (!soloPC(req, res)) return;
    if (!s.clientId) return res.status(400).json({ error: 'Primero pega tu Client ID' });
    const verificador = crypto.randomBytes(48).toString('base64url');
    pendiente = { estado: crypto.randomBytes(16).toString('hex'), verificador, hasta: Date.now() + 10 * 60e3 };
    const reto = crypto.createHash('sha256').update(verificador).digest('base64url');
    res.json({ url: CUENTAS + '/authorize?' + new URLSearchParams({ client_id: s.clientId, response_type: 'code', redirect_uri: VUELTA,
      code_challenge_method: 'S256', code_challenge: reto, scope: PERMISOS, state: pendiente.estado }) });
  });
  const pagina = (ok, texto) => `<!DOCTYPE html><meta charset="utf-8"><title>AlAire · Spotify</title>
<body style="font:16px system-ui;background:#111;color:#eee;display:grid;place-items:center;height:100vh;margin:0;text-align:center">
<div><div style="font-size:48px">${ok ? '✅' : '⚠️'}</div><h2>${texto}</h2><p style="color:#999">${ok ? 'Ya puedes cerrar esta pestaña y volver a AlAire.' : 'Vuelve a AlAire y pulsa otra vez «Iniciar sesión con Spotify».'}</p></div>`;
  app.get('/spotify/vuelta', async (req, res) => {
    if (!soloPC(req, res)) return;
    const { code, state, error: err } = req.query;
    const p = pendiente;
    if (!p || state !== p.estado || p.hasta < Date.now()) return res.send(pagina(false, 'Este inicio de sesión ya no vale'));
    pendiente = null;
    if (err || !code) return res.send(pagina(false, err === 'access_denied' ? 'No diste permiso a AlAire' : 'Spotify no dio permiso'));
    try {
      const r = await fetch(CUENTAS + '/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code: String(code), redirect_uri: VUELTA, client_id: s.clientId, code_verifier: p.verificador }),
        signal: AbortSignal.timeout(10000) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.refresh_token) return res.send(pagina(false, 'Spotify no aceptó la conexión' + (d.error_description ? ': ' + String(d.error_description).replace(/[<>&]/g, '') : '')));
      Object.assign(s, { access: d.access_token, refresh: d.refresh_token, expira: Date.now() + (d.expires_in || 3600) * 1000 });
      guardar(); falla(''); alCambiar(); sondear();
      res.send(pagina(true, 'Spotify conectado'));
    } catch { res.send(pagina(false, 'No se pudo hablar con Spotify (¿hay internet?)')); }
  });
  app.post('/api/spotify/salir', (req, res) => {
    if (!soloPC(req, res)) return;
    s = { clientId: s.clientId }; guardar(); ahora = {}; alSonar(null); falla(''); alCambiar(); res.json({ ok: true });
  });

  sondear();
  return {
    nombre: 'Spotify', conectado, pedir, siguiente, ahora: () => ahora,
    // lo que la app puede ver (sin tokens)
    estado: () => ({ clientId: s.clientId || '', conectado: conectado(), error, vuelta: VUELTA }),
  };
};

// ---------- Conexión con OBS (el WebSocket que trae OBS 28 o más nuevo: Herramientas → Ajustes del servidor WebSocket) ----------
// Para que tus escenas de AlAire («Para jugar», «Para hablar»…) cambien también la escena de OBS (tu cámara, tu juego…).
// La contraseña de OBS se queda en este PC: nunca sale hacia los overlays ni el móvil.
const crypto = require('crypto');
const WebSocket = require('ws');

module.exports = function obs({ app, config, saveConfig, broadcast, log, PORT }) {
  const cfg = () => (config.obs ||= { on: false, puerto: 4455, clave: '' });
  let ws = null, conectado = false, escenas = [], escenasV = [], actual = '', error = '', reintento = null, n = 0;
  const pendientes = new Map(), VERTICAL = 'aitum-vertical-canvas'; // el plugin Aitum Vertical (lienzo vertical para TikTok) recibe órdenes por el WebSocket de OBS
  const estado = () => ({ on: !!cfg().on, puerto: cfg().puerto, hayClave: !!cfg().clave, conectado, escenas, escenasV, actual, error });
  const avisar = () => broadcast({ type: 'obs', obs: estado() });
  const sha = s => crypto.createHash('sha256').update(s).digest('base64');

  function pedir(tipo, datos) {
    return new Promise((ok, mal) => {
      if (!conectado) return mal(new Error('OBS no está conectado'));
      const id = String(++n);
      const t = setTimeout(() => { pendientes.delete(id); mal(new Error('OBS no contesta')); }, 5000);
      pendientes.set(id, r => { clearTimeout(t); r.requestStatus?.result ? ok(r.responseData || {}) : mal(new Error(r.requestStatus?.comment || 'OBS dijo que no')); });
      ws.send(JSON.stringify({ op: 6, d: { requestType: tipo, requestId: id, requestData: datos } }));
    });
  }
  async function leerEscenas() {
    try {
      const r = await pedir('GetSceneList');
      escenas = (r.scenes || []).map(s => s.sceneName).reverse(); // OBS las da al revés de como salen en su lista
      actual = r.currentProgramSceneName || '';
    } catch {}
    try { // las del lienzo vertical de Aitum Vertical (si lo tienes): así se eligen de una lista en vez de escribirlas
      const r = (await pedir('CallVendorRequest', { vendorName: VERTICAL, requestType: 'get_scenes', requestData: {} })).responseData || {};
      escenasV = (r.scenes || []).map(x => typeof x === 'string' ? x : x?.name || x?.sceneName).filter(Boolean);
    } catch { escenasV = []; }
    avisar();
  }
  // OBS abierto antes que AlAire: sus fuentes de navegador cargaron una página vacía (transparente) y no lo reintentan solas.
  // Una vez por arranque de AlAire se recargan las que apuntan a este PC
  let refrescado = false;
  async function refrescarOverlays() {
    let inputs = [];
    try { inputs = (await pedir('GetInputList', { inputKind: 'browser_source' })).inputs || []; } catch { return; }
    let n = 0;
    for (const { inputName } of inputs) {
      try {
        const url = (await pedir('GetInputSettings', { inputName })).inputSettings?.url || '';
        if (!new RegExp(`^https?://(localhost|127\\.0\\.0\\.1):${PORT}/`).test(url)) continue;
        await pedir('PressInputPropertiesButton', { inputName, propertyName: 'refreshnocache' }); n++;
      } catch {}
    }
    if (n) log?.(`🎬 ${n} overlays recargados en OBS`);
  }
  function desconectar() {
    clearTimeout(reintento); reintento = null;
    if (ws) { ws.removeAllListeners(); ws.on('error', () => {}); try { ws.close(); } catch {} ws = null; } // sin escuchar 'error', cerrar a medio conectar tumbaría la app
    conectado = false;
  }
  function conectar() {
    desconectar();
    if (!cfg().on) { error = ''; return avisar(); }
    const s = new WebSocket(`ws://127.0.0.1:${cfg().puerto}`); ws = s;
    s.on('message', b => {
      let m; try { m = JSON.parse(b); } catch { return; }
      if (m.op === 0) { // Hello: si OBS pide contraseña, se responde al reto sin mandarla
        const a = m.d.authentication, d = { rpcVersion: 1, eventSubscriptions: 4 }; // 4 = eventos de escenas
        if (a) { if (!cfg().clave) { error = 'OBS pide contraseña: escríbela en AlAire'; avisar(); return s.close(); } d.authentication = sha(sha(cfg().clave + a.salt) + a.challenge); }
        s.send(JSON.stringify({ op: 1, d }));
      }
      if (m.op === 2) { conectado = true; error = ''; log?.('🎬 OBS conectado'); leerEscenas(); if (!refrescado) { refrescado = true; refrescarOverlays(); } }
      if (m.op === 7) { pendientes.get(m.d.requestId)?.(m.d); pendientes.delete(m.d.requestId); }
      if (m.op === 5 && /Scene/.test(m.d.eventType || '')) leerEscenas(); // creaste, borraste o cambiaste de escena en OBS
    });
    s.on('close', code => {
      if (ws !== s) return;
      if (code === 4009) error = 'La contraseña de OBS no es correcta';
      else if (!conectado && !error) error = 'No encuentro OBS: ¿está abierto y con el servidor WebSocket activado?';
      conectado = false; avisar();
      if (cfg().on && code !== 4009) reintento = setTimeout(conectar, 5000); // OBS cerrado: se vuelve a intentar solo
    });
    s.on('error', () => {});
  }

  app.get('/api/obs', (req, res) => res.json(estado()));
  app.post('/api/obs', (req, res) => {
    const b = req.body || {}, c = cfg();
    if (b.on !== undefined) c.on = !!b.on;
    if (b.puerto !== undefined) c.puerto = Math.max(1, Math.min(65535, Math.round(Number(b.puerto)) || 4455));
    if (typeof b.clave === 'string') c.clave = b.clave.slice(0, 200);
    error = ''; saveConfig(); conectar();
    // se contesta cuando ya se sabe cómo fue: si no, esta respuesta («conectando») llegaba después del aviso de «conectado» y lo tapaba
    const t0 = Date.now(), i = setInterval(() => {
      if (!c.on || conectado || error || Date.now() - t0 > 4000) { clearInterval(i); res.json({ ok: true, ...estado() }); }
    }, 100);
  });
  app.post('/api/obs/escena', async (req, res) => {
    try { await ponerEscena(String(req.body?.nombre || ''), String(req.body?.vertical || '')); res.json({ ok: true }); } catch (e) { res.json({ error: e.message }); }
  });
  // nombre: escena normal (horizontal) · vertical: escena del lienzo de Aitum Vertical. Cada una solo si la elegiste
  async function ponerEscena(nombre, vertical) {
    if (nombre) await pedir('SetCurrentProgramScene', { sceneName: nombre });
    if (vertical) await pedir('CallVendorRequest', { vendorName: VERTICAL, requestType: 'switch_scene', requestData: { scene: vertical } })
      .catch(e => { throw new Error('vertical: ' + (/vendor/i.test(e.message) ? 'no encuentro el plugin Aitum Vertical en OBS' : e.message)); });
  }

  setTimeout(conectar, 1500);
  return { ponerEscena, conectado: () => conectado };
};

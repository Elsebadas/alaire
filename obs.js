// ---------- Conexión con OBS (el WebSocket que trae OBS 28 o más nuevo: Herramientas → Ajustes del servidor WebSocket) ----------
// Para que tus escenas de AlAire («Para jugar», «Para hablar»…) cambien también la escena de OBS (tu cámara, tu juego…).
// La contraseña de OBS se queda en este PC: nunca sale hacia los overlays ni el móvil.
const crypto = require('crypto');
const WebSocket = require('ws');

module.exports = function obs({ app, config, saveConfig, broadcast, log }) {
  const cfg = () => (config.obs ||= { on: false, puerto: 4455, clave: '' });
  let ws = null, conectado = false, escenas = [], actual = '', error = '', reintento = null, n = 0;
  const pendientes = new Map();
  const estado = () => ({ on: !!cfg().on, puerto: cfg().puerto, hayClave: !!cfg().clave, conectado, escenas, actual, error });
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
    avisar();
  }
  function desconectar() {
    clearTimeout(reintento); reintento = null;
    if (ws) { ws.removeAllListeners(); try { ws.close(); } catch {} ws = null; }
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
      if (m.op === 2) { conectado = true; error = ''; log?.('🎬 OBS conectado'); leerEscenas(); }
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
    error = ''; saveConfig(); conectar(); res.json({ ok: true, ...estado() });
  });
  app.post('/api/obs/escena', async (req, res) => {
    try { await ponerEscena(String(req.body?.nombre || '')); res.json({ ok: true }); } catch (e) { res.json({ error: e.message }); }
  });
  async function ponerEscena(nombre) {
    if (!nombre) return;
    await pedir('SetCurrentProgramScene', { sceneName: nombre });
  }

  setTimeout(conectar, 1500);
  return { ponerEscena, conectado: () => conectado };
};

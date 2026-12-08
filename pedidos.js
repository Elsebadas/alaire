// ---------- Pedidos de música: !play <canción> desde el chat de todas las plataformas → cola del reproductor ----------
// Sin programas aparte: AlAire lee el chat, comprueba los límites y le pide la canción al reproductor:
// - ytm-rs (versión personal): por su control remoto (ws://127.0.0.1:26540); la busca en YouTube Music y la pone en su cola.
//   Hace falta ytm-rs con los pedidos por texto (rama «pedidos-stream») y su control remoto encendido.
// - Spotify (versión para clientes): ver spotify.js.
// Comandos: !play / !sr <canción> · !skip (moderadores) · !cancion / !song (qué suena).
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');

const YTM = process.env.SL_YTM || 'ws://127.0.0.1:26540'; // SL_YTM solo para pruebas
const PLAT = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube', app: 'Prueba' };
const DEF = { activo: true, play: '!play, !sr', skip: '!skip', cancion: '!cancion, !song', porPersona: 3, espera: 30, duracionMax: 8, bloqueados: '', soloModsSaltan: true };

module.exports = function pedidos({ app, broadcast, DATA_DIR, reproductor }) {
  const FILE = path.join(DATA_DIR, 'pedidos.json');
  let cfg = { ...DEF };
  try { cfg = { ...DEF, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
  const guardar = () => { try { fs.writeFileSync(FILE, JSON.stringify(cfg, null, 2)); } catch {} };
  const lista = t => String(t || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);

  const R = reproductor || ytm(() => avisar());
  // ---------- historial de pedidos (para la app y el overlay) ----------
  let ultimos = [];
  const pedidaPor = new Map(); // título en minúsculas → { by, platform }
  const pub = () => ({ ...cfg, motor: R.nombre, conectado: R.conectado(), ultimos, ...(R.estado ? { spotify: R.estado() } : {}) });
  function avisar() { broadcast({ type: 'pedidos', pedidos: pub() }); }
  function apuntar(m, texto, ok) {
    ultimos = [{ time: Date.now(), platform: m.platform, user: m.user, texto, ok }, ...ultimos].slice(0, 30);
    avisar();
  }
  const responder = (m, texto, ok = false) => { console.log('[pedidos]', texto); apuntar(m, texto, ok); };

  // ---------- límites ----------
  const ultimo = new Map(), historial = new Map();
  async function play(m, consulta) {
    if (!consulta) return;
    const clave = m.platform + ':' + m.user.toLowerCase(), t = Date.now();
    if (lista(cfg.bloqueados).includes(m.user.toLowerCase())) return;
    const falta = cfg.espera * 1000 - (t - (ultimo.get(clave) || 0));
    if (!m.mod && falta > 0) return responder(m, `⏳ @${m.user} espera ${Math.ceil(falta / 1000)} s para pedir otra`);
    const mias = (historial.get(clave) || []).filter(x => t - x < 15 * 60e3); historial.set(clave, mias);
    if (!m.mod && cfg.porPersona > 0 && mias.length >= cfg.porPersona) return responder(m, `⏳ @${m.user} ya pediste ${mias.length} en 15 min, espera un poco`);
    if (!R.conectado()) return responder(m, R.nombre === 'Spotify' ? '❌ Spotify no está conectado (Bots → Bot de música)' : '❌ El reproductor (ytm-rs) no está abierto ahora mismo');
    ultimo.set(clave, t); // mientras busca, no deja pedir otra
    const r = await R.pedir(consulta.slice(0, 100), `${PLAT[m.platform] || m.platform}: ${m.user}`, Math.round(cfg.duracionMax * 60) || undefined);
    if (!r) { ultimo.delete(clave); return responder(m, `❓ @${m.user} el reproductor no contestó. ¿Es la versión de ytm-rs con pedidos?`); }
    if (!r.ok) {
      ultimo.delete(clave);
      const por = r.error === 'too long' ? `${r.title || 'esa canción'} dura más de ${cfg.duracionMax} min`
        : r.error === 'nothing found' ? `no encontré «${consulta}»` : r.error === 'explicit songs are hidden' ? 'esa canción es explícita'
        : R.nombre === 'Spotify' && r.error ? r.error : 'no se pudo agregar';
      return responder(m, `❌ @${m.user} ${por}`);
    }
    mias.push(t);
    pedidaPor.set(String(r.title || '').toLowerCase(), { by: '@' + m.user, platform: m.platform });
    const suena = R.ahora().title;
    const cuando = r.ahead == null ? 'en la cola' : r.ahead === 0 && suena === r.title && R.nombre !== 'Spotify' ? 'suena ahora' : r.ahead === 0 ? 'suena después de esta' : `hay ${r.ahead} antes`;
    responder(m, `✅ @${m.user} agregó ${r.title}${r.artist ? ' – ' + r.artist : ''} (${cuando})`, true);
  }

  // ---------- el chat ----------
  function evento(e) {
    if (!cfg.activo || e.kind !== 'chat' || !e.text || e.test) return;
    const texto = String(e.text).trim(); if (!texto.startsWith('!')) return;
    const i = texto.indexOf(' '), cmd = (i < 0 ? texto : texto.slice(0, i)).toLowerCase(), resto = i < 0 ? '' : texto.slice(i + 1).trim();
    const m = { platform: e.platform, user: String(e.user || '?'), mod: !!e.mod };
    if (lista(cfg.play).includes(cmd)) play(m, resto).catch(err => console.log('[pedidos]', err.message));
    else if (lista(cfg.skip).includes(cmd) && (m.mod || !cfg.soloModsSaltan)) {
      Promise.resolve(R.siguiente()).then(ok => { if (ok) responder(m, `⏭️ @${m.user} saltó la canción`, true); }).catch(() => {});
    }
    else if (lista(cfg.cancion).includes(cmd) && R.ahora().title) { const a = R.ahora(); responder(m, `🎵 Suena: ${a.title}${a.artist ? ' – ' + a.artist : ''}`, true); }
  }

  // ---------- rutas de la app ----------
  app.get('/api/pedidos', (req, res) => res.json(pub()));
  // «Probar aquí» de la app: como si lo escribieras tú en el chat (cuentas como moderador)
  app.post('/api/pedidos/probar', async (req, res) => {
    const texto = String(req.body?.texto || '').trim().slice(0, 100);
    if (!texto) return res.status(400).json({ error: 'Escribe una canción' });
    if (!R.conectado()) return res.status(400).json({ error: R.nombre === 'Spotify' ? 'Primero conecta Spotify' : 'ytm-rs no está abierto, o tiene el control remoto apagado' });
    await play({ platform: 'app', user: 'tú', mod: true }, texto).catch(() => {});
    res.json({ ok: true, ultimo: ultimos[0] });
  });
  app.post('/api/pedidos', (req, res) => {
    const b = req.body || {}, n = (v, a, z, d) => { const x = Number(v); return isFinite(x) ? Math.max(a, Math.min(z, Math.round(x))) : d; };
    const txt = (v, d, max = 120) => typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, max) : d;
    cfg = { activo: b.activo !== undefined ? !!b.activo : cfg.activo, play: txt(b.play, cfg.play), skip: txt(b.skip, cfg.skip), cancion: txt(b.cancion, cfg.cancion),
      porPersona: n(b.porPersona, 0, 50, cfg.porPersona), espera: n(b.espera, 0, 3600, cfg.espera), duracionMax: n(b.duracionMax, 1, 60, cfg.duracionMax),
      bloqueados: txt(b.bloqueados, cfg.bloqueados, 2000), soloModsSaltan: b.soloModsSaltan !== undefined ? !!b.soloModsSaltan : cfg.soloModsSaltan };
    guardar(); avisar(); res.json({ ok: true, pedidos: pub() });
  });

  return {
    evento, avisar,
    // quién pidió lo que suena (para el overlay de música)
    quien: titulo => pedidaPor.get(String(titulo || '').toLowerCase()) || null,
    // ¿el chat puede pedir ahora? (pedidos encendidos y reproductor conectado: con Spotify, solo con Premium conectado)
    sePuedePedir: () => !!cfg.activo && R.conectado(),
  };
};

// ---------- reproductor ytm-rs (versión personal) ----------
function ytm(alCambiar) {
  let ws = null, conectado = false, ahora = {}, esperando = [];
  const usados = new Set();
  function conectar() {
    ws = new WebSocket(YTM);
    ws.on('open', () => { conectado = true; alCambiar(); });
    ws.on('message', raw => {
      try { ahora = JSON.parse(raw); } catch { return; }
      // ytm-rs cuenta los últimos 10 pedidos (`requests`; las versiones viejas, solo el último): cada resultado
      // se le da a quien lo pidió, una sola vez (dos personas pueden pedir lo mismo a la vez)
      const res = Array.isArray(ahora.requests) ? ahora.requests : ahora.request ? [ahora.request] : [];
      for (const r of res) {
        if (usados.has(r.seq)) continue;
        const e = esperando.find(e => r.seq > e.antes && (r.query === e.consulta || r.id === e.consulta));
        if (!e) continue;
        usados.add(r.seq); if (usados.size > 200) usados.delete(usados.values().next().value);
        esperando = esperando.filter(x => x !== e); e.listo(r);
      }
    });
    ws.on('error', () => {});
    ws.on('close', () => { if (conectado) alCambiar(); conectado = false; ws = null; setTimeout(conectar, 3000); });
  }
  conectar();
  const enviar = m => { if (!ws || ws.readyState !== WebSocket.OPEN) return false; ws.send(JSON.stringify(m)); return true; };
  // pide la canción y espera lo que diga ytm-rs (como mucho 20 s)
  function pedir(consulta, por, maxSecs) {
    const antes = ahora.request?.seq || 0;
    if (!enviar({ cmd: 'queue', value: consulta, by: por, max_secs: maxSecs })) return Promise.resolve(null);
    return new Promise(listo => {
      const e = { consulta, antes, listo };
      esperando.push(e);
      setTimeout(() => { if (esperando.includes(e)) { esperando = esperando.filter(x => x !== e); listo(null); } }, 20000);
    });
  }

  return {
    nombre: 'ytm-rs', conectado: () => conectado, ahora: () => ahora, pedir,
    siguiente: () => enviar({ cmd: 'next' }),
  };
}

// ---------- Bot de chat: comandos propios, mensajes automáticos y filtro de spam ----------
// Lee el chat de las 4 plataformas. Contesta en el chat de los overlays y en el Multichat y, si el streamer
// conecta su cuenta, también en el chat de verdad de Kick y Twitch (chatbot-envio.js). TikTok y YouTube no dejan.
// El filtro no borra nada del chat de la plataforma: esconde el mensaje en los overlays y el lector no lo lee.
const fs = require('fs'), path = require('path');
const MALAS = require('./lector-malas');

module.exports = ({ app, DATA_DIR, PORT, config, state, pushEvent, esEstePC, twitchClientIdApp, kickAppAlaire }) => {
  const FILE = path.join(DATA_DIR, 'chatbot.json');
  const ENVIO = require('./chatbot-envio')({ app, DATA_DIR, PORT, config, twitchClientIdApp, kickAppAlaire, esEstePC });
  const DEF = {
    activo: false,
    nombre: 'AlAire',
    comandos: [
      { cmd: '!redes', resp: 'Sígueme en mis redes: ¡pon aquí tus enlaces!', activo: true, espera: 15 },
      { cmd: '!discord', resp: 'Únete a mi Discord: ¡pon aquí tu invitación!', activo: true, espera: 15 },
    ],
    listaComandos: true, // !comandos dice cuáles hay
    temporizadores: [
      { texto: '¿Te está gustando el directo? ¡Sígueme para no perderte el próximo! 💜', cada: 15, activo: true },
    ],
    minMensajes: 5, // mensajes del chat entre dos automáticos (si el chat está parado no habla solo)
    bienvenida: false, textoBienvenida: '¡Bienvenido/a, {user}! 👋',
    filtro: { activo: false, enlaces: true, malas: true, mayusculas: true, repetidos: true, propias: '', avisar: false },
    real: { kick: true, twitch: true }, // con la cuenta conectada, escribir también en el chat de verdad
  };
  let cfg = { ...DEF };
  try { cfg = limpiar(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch {}
  const guardar = () => { try { fs.writeFileSync(FILE, JSON.stringify(cfg, null, 1)); } catch {} };

  function txt(v, max, def = '') { return typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : def; }
  function num(v, min, max, def) { v = Number(v); return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : def; }
  function limpiar(b) {
    const n = { ...DEF, filtro: { ...DEF.filtro }, real: { ...DEF.real } };
    if (!b || typeof b !== 'object') return n;
    for (const k of ['activo', 'listaComandos', 'bienvenida']) if (k in b) n[k] = !!b[k];
    n.nombre = txt(b.nombre, 24, DEF.nombre) || DEF.nombre;
    n.textoBienvenida = txt(b.textoBienvenida, 200, DEF.textoBienvenida) || DEF.textoBienvenida;
    n.minMensajes = num(b.minMensajes, 0, 100, DEF.minMensajes);
    if (Array.isArray(b.comandos)) {
      const vistos = new Set();
      n.comandos = b.comandos.slice(0, 50).map(c => {
        let cmd = txt(c?.cmd, 24).toLowerCase().split(/\s+/)[0] || '';
        if (cmd && !cmd.startsWith('!')) cmd = '!' + cmd;
        return { cmd, resp: txt(c?.resp, 400), activo: c?.activo !== false, espera: num(c?.espera, 0, 600, 15) };
      }).filter(c => /^![\p{L}\p{N}_-]{1,23}$/u.test(c.cmd) && c.resp && !vistos.has(c.cmd) && vistos.add(c.cmd));
    }
    if (Array.isArray(b.temporizadores)) n.temporizadores = b.temporizadores.slice(0, 20)
      .map(t => ({ texto: txt(t?.texto, 400), cada: num(t?.cada, 2, 240, 15), activo: t?.activo !== false })).filter(t => t.texto);
    if (b.real && typeof b.real === 'object') for (const p of ['kick', 'twitch']) if (p in b.real) n.real[p] = !!b.real[p];
    if (b.filtro && typeof b.filtro === 'object') {
      for (const k of ['activo', 'enlaces', 'malas', 'mayusculas', 'repetidos', 'avisar']) if (k in b.filtro) n.filtro[k] = !!b.filtro[k];
      n.filtro.propias = txt(b.filtro.propias, 1000);
    }
    return n;
  }

  // ---- variables en las respuestas: {user} {plataforma} {espectadores} {hora}
  const PLAT = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' };
  function variables(t, e) {
    const vs = ['tiktok', 'kick', 'twitch', 'youtube'].map(p => state[p]?.viewers).filter(v => v != null);
    return t.replace(/\{user\}/gi, e?.user ? '@' + String(e.user).replace(/^@/, '') : '')
      .replace(/\{plataforma\}/gi, PLAT[e?.platform] || '')
      .replace(/\{espectadores\}/gi, vs.length ? String(vs.reduce((a, b) => a + b, 0)) : '0')
      .replace(/\{hora\}/gi, new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }));
  }
  // el mensaje del bot sale en el chat de la plataforma de quien preguntó (o en todos, si es automático):
  // al momento en los overlays y, con la cuenta conectada, también en el chat de verdad de Kick y Twitch
  const enviados = []; // [plataforma, texto normalizado, hora]: para reconocer el eco que vuelve por la lectura del chat
  const normal = t => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
  function decir(texto, e) {
    if (!texto) return;
    texto = texto.slice(0, 500);
    pushEvent({ platform: e?.platform || 'bot', kind: 'chat', user: cfg.nombre, text: texto, bot: true });
    const donde = e?.platform ? [e.platform] : ['kick', 'twitch'];
    for (const p of donde) if ((p === 'kick' || p === 'twitch') && cfg.real[p] && ENVIO.conectado(p)) {
      enviados.push([p, normal(texto), Date.now()]); if (enviados.length > 30) enviados.shift();
      ENVIO.enviar(p, texto);
    }
  }
  function esEco(e) {
    if (e.platform !== 'kick' && e.platform !== 'twitch') return false;
    if (String(e.user || '').toLowerCase() !== ENVIO.login(e.platform)) return false;
    const t = normal(e.text), i = enviados.findIndex(([p, x, h]) => p === e.platform && x === t && Date.now() - h < 60e3);
    if (i < 0) return false;
    enviados.splice(i, 1); return true;
  }

  // ---- filtro de spam
  const ENLACE = /(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|net|org|gg|io|tv|xyz|ly|me|co|es|mx|ar|link|site|shop|ru)\b(\/\S*)?/i;
  const ultimos = new Map(); // plataforma:user → [texto, hora]
  function motivo(e) {
    const f = cfg.filtro, t = String(e.text || '');
    if (!f.activo || !t) return '';
    if (f.enlaces && ENLACE.test(t)) return 'enlace';
    if (f.malas && (MALAS.tieneMala(t) || MALAS.tieneMala(e.user || ''))) return 'grosería';
    const propias = f.propias.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (propias.length) { const l = t.toLowerCase(); if (propias.some(p => l.includes(p))) return 'palabra prohibida'; }
    const letras = t.replace(/[^\p{L}]/gu, '');
    if (f.mayusculas && letras.length >= 12 && letras.replace(/[^\p{Lu}]/gu, '').length / letras.length > .7) return 'mayúsculas';
    if (f.repetidos) {
      if (/(.{1,4})\1{9,}/u.test(t.replace(/\s/g, ''))) return 'repetido'; // «jajajajaja…» o «aaaaaaaa…» muy largos
      const k = e.platform + ':' + e.user, a = ultimos.get(k), ahora = Date.now();
      ultimos.set(k, [t.toLowerCase(), ahora]);
      if (ultimos.size > 2000) ultimos.delete(ultimos.keys().next().value);
      if (a && a[0] === t.toLowerCase() && ahora - a[1] < 30e3) return 'repetido';
    }
    return '';
  }
  const AVISO = { enlace: 'sin enlaces en el chat, por favor', 'grosería': 'cuidado con el vocabulario', 'palabra prohibida': 'ese mensaje no se permite aquí', 'mayúsculas': 'sin gritar, porfa 😅', repetido: 'no repitas el mismo mensaje' };
  const avisados = new Map();

  // se llama ANTES de mandar el mensaje a los overlays: si hay que esconderlo, lo marca
  function filtrar(e) {
    if (e.kind !== 'chat' || e.bot || e.test) return;
    if (enviados.length && esEco(e)) { e.eco = true; return; } // ya salió en los overlays como mensaje del bot
    if (!cfg.activo) return;
    const m = motivo(e);
    if (!m) return;
    e.filtrado = m;
    const k = e.platform + ':' + e.user;
    if (cfg.filtro.avisar && Date.now() - (avisados.get(k) || 0) > 60e3) {
      avisados.set(k, Date.now());
      setTimeout(() => decir(`@${String(e.user).replace(/^@/, '')}, ${AVISO[m] || 'ese mensaje no se permite'}`, e), 300);
    }
  }

  // ---- comandos y bienvenida (después de mandar el mensaje, para que la respuesta salga debajo)
  const usado = new Map(); // comando → hora
  const saludados = new Set();
  let mensajes = 0;
  function evento(e) {
    if (!cfg.activo || e.kind !== 'chat' || e.bot || e.test || e.filtrado) return;
    mensajes++;
    const t = String(e.text || '').trim();
    if (cfg.bienvenida && e.user && !saludados.has(e.platform + ':' + e.user)) {
      saludados.add(e.platform + ':' + e.user);
      if (!t.startsWith('!')) setTimeout(() => decir(variables(cfg.textoBienvenida, e), e), 400);
    }
    if (!t.startsWith('!')) return;
    const cmd = t.split(/\s+/)[0].toLowerCase();
    let resp = '';
    const c = cfg.comandos.find(x => x.activo && x.cmd === cmd);
    if (c) {
      if (Date.now() - (usado.get(cmd) || 0) < c.espera * 1000) return;
      resp = variables(c.resp, e);
    } else if (cmd === '!comandos' && cfg.listaComandos) {
      if (Date.now() - (usado.get(cmd) || 0) < 15e3) return;
      const l = cfg.comandos.filter(x => x.activo).map(x => x.cmd);
      if (!l.length) return;
      resp = 'Comandos: ' + l.join(' · ');
    } else return;
    usado.set(cmd, Date.now());
    setTimeout(() => decir(resp, e), 400);
  }

  // ---- mensajes automáticos: de uno en uno, cada uno a su ritmo, y solo si el chat se mueve
  const ultimoT = new Map(); let msgsEnUltimo = 0, turno = 0;
  setInterval(() => {
    if (!cfg.activo) return;
    const ts = cfg.temporizadores.filter(t => t.activo);
    if (!ts.length || mensajes - msgsEnUltimo < cfg.minMensajes) return;
    const ahora = Date.now();
    for (let i = 0; i < ts.length; i++) {
      const t = ts[(turno + i) % ts.length], k = t.texto;
      if (!ultimoT.has(k)) { ultimoT.set(k, ahora); continue; } // el primero, tras «cada» minutos desde que se enciende
      if (ahora - ultimoT.get(k) < t.cada * 60e3) continue;
      ultimoT.set(k, ahora); msgsEnUltimo = mensajes; turno = (turno + i + 1) % ts.length;
      return decir(variables(t.texto));
    }
  }, 20e3);

  app.get('/api/chatbot', (req, res) => res.json({ config: cfg, cuentas: esEstePC(req) ? ENVIO.estado() : null }));
  app.post('/api/chatbot', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    cfg = limpiar({ ...cfg, ...(req.body || {}) }); guardar();
    res.json({ ok: true, config: cfg });
  });
  // probar sin estar en directo: qué contestaría a ese mensaje (y si lo filtraría)
  app.post('/api/chatbot/probar', (req, res) => {
    const t = txt(req.body?.texto, 300), e = { platform: 'kick', kind: 'chat', user: 'tú', text: t };
    const cmd = t.split(/\s+/)[0].toLowerCase(), c = cfg.comandos.find(x => x.activo && x.cmd === cmd);
    const filtro = cfg.filtro.activo ? motivo({ ...e, user: 'prueba' + Math.random() }) : '';
    let resp = c ? variables(c.resp, e) : cmd === '!comandos' && cfg.listaComandos ? 'Comandos: ' + cfg.comandos.filter(x => x.activo).map(x => x.cmd).join(' · ') : '';
    if (req.body?.enDirecto && esEstePC(req) && (resp || req.body?.decir)) decir(resp || variables(t));
    res.json({ respuesta: resp, filtro });
  });

  return { filtrar, evento, kickCanal: slug => ENVIO.kickCanal(slug).catch(() => null) };
};

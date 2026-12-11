// ---------- Lector de chat (TTS): lee en voz alta los mensajes del chat en el directo ----------
// Flujo: llega un mensaje → filtros → cola → se genera el audio con la voz elegida → los overlays
// «lector» (en OBS / TikTok LIVE Studio) lo reproducen con su efecto → avisan al acabar → el siguiente.
// Motores: Windows (gratis, sin internet) · Edge (voces neuronales de Microsoft, necesita internet).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const MALAS = require('./lector-malas'); // lista incluida de groserías e insultos

const EFECTOS = ['ninguno', 'ardilla', 'gigante', 'robot', 'eco', 'radio'];
const MOTORES = ["windows", "edge"];
const PREMIUM = new Set(["edge"]); // la voz de Windows es gratis

const DEFECTO = {
  activo: false,
  modo: 'comando',            // comando: solo «!tts mensaje» · todo: todos los mensajes · donaciones: solo donaciones con mensaje
  comando: '!tts',
  plataformas: { tiktok: true, kick: true, twitch: true, youtube: true },
  // a quién se lee el chat. TikTok: todos · seguidores · amigos · fans (club de fans desde nivelFans) · regalo (ya te regaló algo)
  // Kick, Twitch, YouTube: todos · subs (suscriptores o miembros, y VIP) · mods. Los moderadores y el streamer siempre se leen.
  quien: { tiktok: 'todos', kick: 'todos', twitch: 'todos', youtube: 'todos' },
  nivelFans: 1,
  donaciones: true,           // lee también las donaciones que traen mensaje (aunque el modo sea «comando»)
  leerRegalos: false,         // y también regalos, subs y bits sin mensaje («Pablo envió 5 Rosa»), con la voz de las donaciones
  leerNombre: true,           // «Pablo dice: …»
  maxLetras: 150,
  saltarEnlaces: true,
  prohibidas: '',             // separadas por comas
  malasPalabras: false,       // además, la lista incluida de groserías e insultos (lector-malas.js)
  espera: 15,                 // segundos entre mensajes de la misma persona
  maxCola: 8,
  volumen: 0.9,
  donde: 'overlay',           // dónde suena la voz: overlay (en OBS / TikTok LIVE Studio) · app (una sola vez, desde AlAire, por los altavoces del PC)
  vozDefecto: 'sabina',
  vozDonaciones: 'alvaro',
  voces: [
    { alias: 'sabina', nombre: 'Sabina', motor: 'windows', voz: 'Microsoft Sabina Desktop', efecto: 'ninguno', velocidad: 1 },
    { alias: 'alvaro', nombre: 'Álvaro (España)', motor: 'edge', voz: 'es-ES-AlvaroNeural', efecto: 'ninguno', velocidad: 1 },
    { alias: 'dalia', nombre: 'Dalia (México)', motor: 'edge', voz: 'es-MX-DaliaNeural', efecto: 'ninguno', velocidad: 1 },
    { alias: 'ardilla', nombre: 'Ardilla', motor: 'edge', voz: 'es-MX-JorgeNeural', efecto: 'ardilla', velocidad: 1 },
    { alias: 'gigante', nombre: 'Gigante', motor: 'edge', voz: 'es-ES-AlvaroNeural', efecto: 'gigante', velocidad: 1 },
    { alias: 'robot', nombre: 'Robot', motor: 'windows', voz: 'Microsoft Sabina Desktop', efecto: 'robot', velocidad: 1 },
  ],
};

module.exports = function lector({ app, wss, broadcast, DATA_DIR, esPremium, instalado }) {
  const FILE = path.join(DATA_DIR, 'lector.json');
  const AUDIO = path.join(DATA_DIR, 'lector-audio');
  fs.rmSync(AUDIO, { recursive: true, force: true });
  fs.mkdirSync(AUDIO, { recursive: true });

  let cfg = cargar();
  function cargar() {
    let c = {};
    try { c = JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^﻿/, '')); } catch {}
    // solo quedan Windows y Edge: una voz guardada con otro motor vuelve a la de Windows
    const voces = (c.voces || DEFECTO.voces).map(v => MOTORES.includes(v.motor) ? v : { ...v, motor: "windows", voz: "Microsoft Sabina Desktop" })
      .map(({ rvc, tono, ...v }) => v);
    const { elevenlabs, local, ...resto } = c;
    return { ...DEFECTO, ...resto, plataformas: { ...DEFECTO.plataformas, ...c.plataformas }, quien: { ...DEFECTO.quien, ...c.quien }, voces };
  }
  // avisa a la app (Electron) si hace falta el reproductor escondido de «La voz suena en la app»
  const avisarApp = () => { try { process.parentPort?.postMessage({ tipo: 'vozApp', on: !!(cfg.activo && cfg.donde === 'app') }); } catch {} };
  const guardar = () => { fs.writeFileSync(FILE, JSON.stringify(cfg, null, 2)); avisarApp(); };
  setTimeout(avisarApp, 500);
  const disponible = () => instalado('lector-tts');
  // la clave de ElevenLabs nunca sale del servidor: al panel solo le decimos si hay una puesta
  const publico = () => cfg;

  // ---------- filtros ----------
  const ultimaVez = new Map();
  const URL_RE = /(https?:\/\/|www\.)\S+|\b\S+\.(com|net|org|gg|tv|io|me|ly|xyz|es|mx)\b\S*/i;
  function limpiar(t) {
    return String(t || '')
      .replace(/\[[a-z_]+\]/gi, ' ')                     // emojis de TikTok tipo [smile]
      .replace(/\p{Extended_Pictographic}|️|‍/gu, ' ')
      .replace(/(.)\1{3,}/gu, '$1$1$1')                  // «holaaaaaaa» → «holaaa»
      .replace(/\s+/g, ' ').trim();
  }
  const quitarAcentos = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  function prohibido(t) {
    const lista = cfg.prohibidas.split(',').map(x => quitarAcentos(x.trim())).filter(Boolean);
    const n = quitarAcentos(t);
    return lista.some(p => n.includes(p)) || (cfg.malasPalabras && MALAS.tieneMala(t));
  }
  const vozPorAlias = a => cfg.voces.find(v => v.alias.toLowerCase() === String(a || '').toLowerCase());

  // decide si un evento del chat se lee, y cómo. Devuelve null si no.
  // «A quién leo»: según quién es la persona en esa plataforma (las donaciones y regalos se leen siempre)
  const QUIEN = { tiktok: ['todos', 'seguidores', 'amigos', 'fans', 'regalo'], kick: ['todos', 'subs', 'mods'], twitch: ['todos', 'subs', 'mods'], youtube: ['todos', 'subs', 'mods'] };
  function puedeLeer(ev) {
    const q = cfg.quien?.[ev.platform] || 'todos';
    if (q === 'todos' || ev.mod || ev.test) return true;
    const r = ev.rol || {};
    switch (q) {
      case 'seguidores': return !!r.seguidor;
      case 'amigos': return !!r.amigo;
      case 'fans': return (Number(r.fans) || 0) >= (Number(cfg.nivelFans) || 1);
      case 'regalo': return !!r.regalo;
      case 'subs': return !!(r.sub || r.vip);
      default: return false; // mods: solo moderadores (ya pasaron arriba)
    }
  }
  function aMensaje(ev) {
    if (!cfg.activo || !disponible() || !ev || !ev.user) return null;
    if (!['tiktok', 'kick', 'twitch', 'youtube'].includes(ev.platform)) return null;
    if (!cfg.plataformas[ev.platform]) return null;
    let texto = '', voz = null, donacion = false, regalo = false;
    if (ev.kind === 'chat' && ev.text) {
      // varios comandos separados por espacios («!tts . *»): una palabra va seguida de espacio; un símbolo puede ir pegado («.hola»)
      const t = ev.text.trim(), tl = t.toLowerCase();
      const cmd = (cfg.comando || '!tts').toLowerCase().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length)
        .find(c => tl.startsWith(c) && (tl.length === c.length || tl[c.length] === ' ' || !/\w$/.test(c)));
      const conComando = !!cmd;
      if (cfg.modo === 'donaciones') return null;
      if (!puedeLeer(ev)) return null;
      if (cfg.modo === 'comando' && !conComando) return null;
      if (cfg.modo === 'todo' && !conComando && t.startsWith('!')) return null; // otros comandos (!play…) no se leen
      texto = conComando ? t.slice(cmd.length).trim() : t;
      // «!tts ardilla hola» → voz «ardilla»
      const [primera, ...resto] = texto.split(' ');
      if (vozPorAlias(primera) && resto.length) { voz = vozPorAlias(primera); texto = resto.join(' '); }
    } else if (ev.kind === 'gift' && (cfg.donaciones || cfg.leerRegalos) && !ev.test) {
      const m = (ev.text || '').match(/: “(.+)”$/); // las donaciones de Kick pueden traer mensaje
      if (m && cfg.donaciones) texto = m[1];
      else if (cfg.leerRegalos && ev.text) { texto = ev.text.replace(/: “.+”$/, '').replace(/(\d+)×\s*/g, '$1 '); regalo = true; } // «envió 5 Rosa»
      else return null;
      donacion = true;
      voz = vozPorAlias(cfg.vozDonaciones);
    } else return null;

    if (cfg.saltarEnlaces && URL_RE.test(texto)) return null;
    texto = limpiar(texto);
    if (texto.replace(/[^\p{L}\p{N}]/gu, '').length < 2) return null;
    if (prohibido(texto) || prohibido(ev.user)) return null;
    const max = Math.max(20, Number(cfg.maxLetras) || 150);
    if (texto.length > max) texto = texto.slice(0, max).replace(/\s+\S*$/, '') + '…';
    // espera por persona (las donaciones no esperan)
    const clave = ev.platform + ':' + ev.user, ahora = Date.now();
    if (!donacion && ahora - (ultimaVez.get(clave) || 0) < (Number(cfg.espera) || 0) * 1000) return null;
    ultimaVez.set(clave, ahora);
    voz = voz || vozPorAlias(cfg.vozDefecto) || cfg.voces[0];
    if (!voz) return null;
    const nombre = limpiar(ev.user).replace(/[_\d]+$/, '').replace(/_/g, ' ') || ev.user;
    const habla = regalo ? `${nombre} ${texto}` : cfg.leerNombre ? `${nombre} ${donacion ? 'donó y dice' : 'dice'}: ${texto}` : texto;
    return { id: crypto.randomUUID(), user: ev.user, platform: ev.platform, texto, habla, voz, donacion };
  }

  // ---------- cola ----------
  let cola = [], actual = null, silenciado = false, ultimoError = '';
  const estado = () => ({ activo: cfg.activo, disponible: disponible(), silenciado, error: ultimoError,
    actual: actual && { id: actual.id, user: actual.user, platform: actual.platform, texto: actual.texto, voz: actual.voz.nombre },
    cola: cola.map(m => ({ id: m.id, user: m.user, platform: m.platform, texto: m.texto, voz: m.voz.nombre })) });
  const avisar = () => broadcast({ type: 'lector-estado', estado: estado() });

  function encolar(m) {
    if (!m) return;
    if (cola.length >= (Number(cfg.maxCola) || 8)) return; // si hay demasiados, se ignoran los nuevos
    cola.push(m); avisar(); siguiente();
  }
  async function siguiente() {
    if (actual || silenciado || !cola.length) return;
    actual = cola.shift(); avisar();
    const m = actual;
    try {
      const archivo = await sintetizar(m.voz, m.habla);
      if (actual !== m) return; // lo saltaron mientras se generaba
      ultimoError = '';
      broadcast({ type: 'lector', id: m.id, url: '/lector/audio/' + path.basename(archivo), efecto: m.voz.efecto,
        volumen: cfg.volumen, user: m.user, platform: m.platform, texto: m.texto, donacion: m.donacion, donde: cfg.donde || 'overlay' });
      // si no hay ningún overlay abierto que avise de que acabó, pasamos al siguiente igualmente
      // de sobra: si se corta antes de tiempo, el siguiente mensaje pisa al que aún suena (sonaba entrecortado). Ardilla y gigante cambian la duración
      const ritmo = { ardilla: 1.45, gigante: 0.72 }[m.voz.efecto] || 1;
      const estimado = Math.min(90000, (6000 + m.habla.length * 110 / (Number(m.voz.velocidad) || 1)) / ritmo);
      m.timer = setTimeout(() => terminar(m.id), estimado);
      setTimeout(() => fs.rm(archivo, { force: true }, () => {}), 5 * 60000);
    } catch (e) {
      ultimoError = `${m.voz.nombre}: ${e.message}`;
      console.log('[lector]', ultimoError);
      if (actual === m) { actual = null; avisar(); siguiente(); }
    }
  }
  function terminar(id) {
    if (!actual || (id && actual.id !== id)) return;
    clearTimeout(actual.timer); actual = null; avisar();
    setTimeout(siguiente, 400); // una pausa corta entre mensajes
  }
  function saltar() {
    if (actual) broadcast({ type: 'lector-parar', id: actual.id });
    terminar();
  }

  async function sintetizar(voz, texto) {
    const motor = MOTORES.includes(voz.motor) ? voz.motor : "windows";
    if (PREMIUM.has(motor) && !esPremium()) throw new Error("Esta voz no está disponible");
    const base = path.join(AUDIO, crypto.randomUUID());
    const vel = Math.max(0.5, Math.min(2, Number(voz.velocidad) || 1));
    if (motor === "edge") return vozEdge(voz.voz, texto, vel, base + ".mp3");
    return vozWindows(voz.voz, texto, vel, base + ".wav");
  }

  // Windows: System.Speech con PowerShell (el texto entra por stdin, nunca en la línea de comandos)
  function vozWindows(nombre, texto, vel, salida) {
    if (process.platform !== 'win32') return Promise.reject(new Error('La voz de Windows solo funciona en Windows'));
    const ps = `[Console]::InputEncoding=[Text.Encoding]::UTF8;Add-Type -AssemblyName System.Speech;$s=New-Object System.Speech.Synthesis.SpeechSynthesizer;`
      + `if($env:SL_VOZ){try{$s.SelectVoice($env:SL_VOZ)}catch{}};$s.Rate=[int]$env:SL_RATE;$s.SetOutputToWaveFile($env:SL_OUT);$s.Speak([Console]::In.ReadToEnd());$s.Dispose()`;
    return new Promise((ok, mal) => {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
        windowsHide: true, env: { ...process.env, SL_VOZ: nombre || '', SL_RATE: String(Math.round(Math.max(-10, Math.min(10, (vel - 1) * 10)))), SL_OUT: salida } });
      let err = '';
      p.stderr.on('data', d => err += d);
      p.on('error', mal);
      p.on('close', code => code === 0 && fs.existsSync(salida) ? ok(salida) : mal(new Error(err.trim().split('\n')[0] || 'No se pudo generar la voz')));
      p.stdin.end(texto, 'utf8');
      setTimeout(() => p.kill(), 20000);
    });
  }
  function vocesWindows() {
    if (process.platform !== 'win32') return Promise.resolve([]);
    const ps = `[Console]::OutputEncoding=[Text.Encoding]::UTF8;Add-Type -AssemblyName System.Speech;(New-Object System.Speech.Synthesis.SpeechSynthesizer).GetInstalledVoices()|%{$_.VoiceInfo.Name+'|'+$_.VoiceInfo.Culture+'|'+$_.VoiceInfo.Gender}`;
    return new Promise(ok => {
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true });
      let out = '';
      p.stdout.on('data', d => out += d);
      p.on('close', () => ok(out.split(/\r?\n/).filter(Boolean).map(l => { const [id, idioma, genero] = l.split('|'); return { id, nombre: id.replace(/^Microsoft /, '').replace(/ Desktop$/, ''), idioma, genero }; })));
      p.on('error', () => ok([]));
    });
  }

  // Edge: voces neuronales (necesita internet)
  const edges = new Map(); // una conexión por voz (así probar una voz no corta la que está leyendo)
  const xml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  async function vozEdge(nombre, texto, vel, salida) {
    const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
    const v = nombre || 'es-ES-AlvaroNeural';
    let edge = edges.get(v);
    if (!edge) {
      edge = new MsEdgeTTS({ connectionTimeoutMs: 8000, synthesisTimeoutMs: 20000 });
      try { await edge.setMetadata(v, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3); }
      catch (e) { throw new Error('Edge: ' + (e.message || 'sin conexión')); }
      edges.set(v, edge);
    }
    const r = Math.round((vel - 1) * 100);
    const intentar = () => new Promise((ok, mal) => {
      const { audioStream } = edge.toStream(xml(texto), { rate: (r >= 0 ? '+' : '') + r + '%' });
      const f = fs.createWriteStream(salida);
      audioStream.on('error', mal);
      audioStream.pipe(f);
      f.on('finish', () => fs.statSync(salida).size > 500 ? ok(salida) : mal(new Error('Edge no devolvió audio')));
    });
    try { return await intentar(); }
    catch (e) { edges.delete(v); try { edge.close(); } catch {} throw new Error('Edge: ' + (e.message || 'sin conexión')); } // la próxima vez reconecta
  }
  async function vocesEdge() {
    const { MsEdgeTTS } = require('msedge-tts');
    const t = new MsEdgeTTS();
    try { return (await t.getVoices()).map(v => ({ id: v.ShortName, nombre: v.ShortName.replace(/^\w+-\w+-/, '').replace(/Neural$/, '') + ` (${v.Locale})`, idioma: v.Locale, genero: v.Gender })); }
    finally { try { t.close(); } catch {} }
  }


  // ---------- conexiones ----------
  // los overlays avisan cuando terminan de leer (el primero que avise vale)
  wss.on('connection', ws => {
    ws.send(JSON.stringify({ type: 'lector-estado', estado: estado() }));
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m && m.type === 'lector-fin') terminar(String(m.id || ''));
    });
  });

  app.get('/lector/audio/:f', (req, res) => {
    const f = path.basename(req.params.f);
    if (!/^[\w-]+\.(wav|mp3|ogg)$/.test(f)) return res.status(404).end();
    res.set('Cache-Control', 'no-store').sendFile(path.join(AUDIO, f), e => e && !res.headersSent && res.status(404).end());
  });
  app.get('/api/lector', (req, res) => res.json({ config: publico(), estado: estado(), premium: esPremium(), efectos: EFECTOS, motores: MOTORES, malas: MALAS.LISTA }));
  app.post('/api/lector', (req, res) => {
    const b = req.body || {}, n = { ...cfg };
    for (const k of ['activo', 'donaciones', 'leerRegalos', 'leerNombre', 'saltarEnlaces', 'malasPalabras']) if (k in b) n[k] = !!b[k];
    if (['comando', 'todo', 'donaciones'].includes(b.modo)) n.modo = b.modo;
    if (['overlay', 'app'].includes(b.donde)) n.donde = b.donde;
    if (typeof b.comando === 'string') { const l = b.comando.trim().split(/\s+/).filter(Boolean); if (l.length && l.length <= 10 && l.every(c => /^[^\s<>"'`]{1,15}$/.test(c))) n.comando = l.join(' '); }
    if (b.plataformas) n.plataformas = { tiktok: !!b.plataformas.tiktok, kick: !!b.plataformas.kick, twitch: !!b.plataformas.twitch, youtube: !!b.plataformas.youtube };
    for (const [k, a, z] of [['maxLetras', 20, 400], ['espera', 0, 300], ['maxCola', 1, 30], ['volumen', 0, 1]])
      if (k in b && !isNaN(Number(b[k]))) n[k] = Math.max(a, Math.min(z, Number(b[k])));
    if (b.quien && typeof b.quien === 'object') { n.quien = { ...cfg.quien }; for (const p in QUIEN) if (QUIEN[p].includes(b.quien[p])) n.quien[p] = b.quien[p]; }
    if ('nivelFans' in b && !isNaN(Number(b.nivelFans))) n.nivelFans = Math.max(1, Math.min(50, Math.round(Number(b.nivelFans))));
    if (typeof b.prohibidas === 'string') n.prohibidas = b.prohibidas.slice(0, 2000);
    if (Array.isArray(b.voces)) {
      const vistos = new Set();
      n.voces = b.voces.slice(0, 40).map(v => ({
        alias: String(v.alias || '').toLowerCase().replace(/[^a-z0-9ñ_-]/g, '').slice(0, 16),
        nombre: String(v.nombre || v.alias || 'Voz').slice(0, 40),
        motor: MOTORES.includes(v.motor) ? v.motor : 'windows',
        voz: String(v.voz || '').slice(0, 120),
        efecto: EFECTOS.includes(v.efecto) ? v.efecto : 'ninguno',
        velocidad: Math.max(0.5, Math.min(2, Number(v.velocidad) || 1)),
      })).filter(v => v.alias && !vistos.has(v.alias) && vistos.add(v.alias));
    }
    if (typeof b.vozDefecto === 'string') n.vozDefecto = b.vozDefecto;
    if (typeof b.vozDonaciones === 'string') n.vozDonaciones = b.vozDonaciones;
    cfg = n; guardar();
    if (!cfg.activo) { cola = []; if (actual) saltar(); }
    avisar();
    res.json({ ok: true, config: publico() });
  });
  app.get('/api/lector/voces/:motor', async (req, res) => {
    try {
      if (req.params.motor === 'windows') return res.json(await vocesWindows());
      if (req.params.motor === 'edge') return res.json(await vocesEdge());
      res.json([]);
    } catch (e) { res.status(502).json({ error: e.message }); }
  });
  // probar una voz: genera el audio y lo devuelve al launcher (no sale en el directo)
  app.post('/api/lector/probar', async (req, res) => {
    const b = req.body || {};
    const voz = b.voz && typeof b.voz === 'object' ? { ...b.voz } : vozPorAlias(b.alias) || cfg.voces[0];
    if (!voz) return res.status(400).json({ error: 'No hay voces' });
    try {
      const f = await sintetizar(voz, limpiar(b.texto || '¡Hola chat! Así sueno en el directo.').slice(0, 300));
      setTimeout(() => fs.rm(f, { force: true }, () => {}), 5 * 60000);
      res.json({ ok: true, url: '/lector/audio/' + path.basename(f), efecto: voz.efecto, volumen: cfg.volumen });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  // mandar un mensaje de prueba al directo (como si lo escribiera alguien del chat)
  app.post('/api/lector/prueba-directo', (req, res) => {
    if (!disponible()) return res.status(400).json({ error: 'Instala el Lector de chat en Módulos' });
    const voz = vozPorAlias(req.body?.alias) || vozPorAlias(cfg.vozDefecto) || cfg.voces[0];
    const texto = limpiar(req.body?.texto || 'Esto es una prueba del lector de chat').slice(0, 300);
    encolar({ id: crypto.randomUUID(), user: 'Prueba', platform: 'kick', texto, habla: texto, voz, donacion: false });
    res.json({ ok: true });
  });
  app.post('/api/lector/saltar', (req, res) => { saltar(); res.json({ ok: true }); });
  app.post('/api/lector/silenciar', (req, res) => {
    silenciado = typeof req.body?.on === 'boolean' ? req.body.on : !silenciado;
    if (silenciado) { cola = []; saltar(); }
    avisar(); siguiente();
    res.json({ ok: true, silenciado });
  });
  app.post('/api/lector/vaciar', (req, res) => { cola = []; avisar(); res.json({ ok: true }); });


  return { evento: ev => encolar(aMensaje(ev)) };
};

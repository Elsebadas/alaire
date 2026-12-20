// Panel multistream: TikTok Live + Kick en una sola pantalla
// Uso: npm start  ->  abre http://localhost:3000
const path = require('path');
const fs = require('fs');
const http = require('http');
const express = require('express');
const WebSocket = require('ws');
const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');

const PORT = Number(process.env.PORT) || 3000;
// Datos del usuario (ajustes, meta, sonidos, módulos): en la app van en su carpeta de datos (DATA_DIR); si no, junto al servidor
const DATA_DIR = process.env.DATA_DIR || __dirname;
fs.mkdirSync(DATA_DIR, { recursive: true });
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
if (!fs.existsSync(CONFIG_FILE) && fs.existsSync(path.join(__dirname, 'config.ejemplo.json'))) fs.copyFileSync(path.join(__dirname, 'config.ejemplo.json'), CONFIG_FILE);

// ---------- estado compartido ----------
const state = {
  tiktok: { user: '', status: 'desconectado', viewers: null, likes: 0, diamonds: 0 },
  kick: { user: '', status: 'desconectado', viewers: null, kicks: 0, subs: 0 },
  twitch: { user: '', status: 'desconectado', viewers: null, bits: 0, subs: 0 },
  youtube: { user: '', status: 'desconectado', viewers: null, superchats: 0, miembros: 0 },
};
let config = { tiktok: '', kick: '', kickChatroomId: '', twitch: '', youtube: '', youtubeKey: '' };
try { config = { ...config, ...JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) }; } catch {}
const saveConfig = () => fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2));

// ---------- donaciones en puntos (para la meta y el ranking de los overlays) ----------
// 1 💎 de TikTok ≈ 1 Kick ≈ 1 céntimo para quien dona, así que valen 1 punto cada uno.
// Una sub vale `subValue` puntos (por defecto 500 ≈ lo que cuesta una sub).
config.goal = { title: 'Meta del directo', target: 5000, subValue: 500, ...(config.goal || {}) };
const subValue = () => Number(config.goal.subValue) || 500;
state.goal = { title: config.goal.title, target: Number(config.goal.target) || 5000, current: 0, tiktok: 0, kick: 0, twitch: 0, youtube: 0 };
// metas de subs y seguidores (overlay «Metas de subs y seguidores»): cuántos llevas, por plataforma
const cerosPlat = () => ({ tiktok: 0, kick: 0, twitch: 0, youtube: 0 });
// regalos: cuántos de cada regalo de TikTok (por su nombre en minúsculas), para la «Meta de un regalo»
state.metas = { subs: cerosPlat(), seguidores: cerosPlat(), regalos: {} };
// seguidores totales de cada cuenta (para la meta «desde el total») y cuántos nuevos llevábamos cuando se leyó:
// total ahora = cuenta + (nuevos desde entonces). Se vuelve a leer al conectar y, en Kick y Twitch, cada poco
state.cuenta = { tiktok: null, kick: null, twitch: null, youtube: null }; state.cuentaDesde = cerosPlat();
function fijarCuenta(p, n) {
  n = Number(n); if (!(n >= 0) || !(p in state.cuenta)) return;
  state.cuenta[p] = n; state.cuentaDesde[p] = state.metas.seguidores[p]; pushState();
}
function contarMeta(ev) {
  if (ev.test || !(ev.platform in state.metas.subs)) return false;
  if (ev.kind === 'gift' && ev.sub) state.metas.subs[ev.platform] += Number(ev.sub) || 1;
  else if (ev.kind === 'follow' && ev.type === 'follow') state.metas.seguidores[ev.platform] += 1;
  else if (ev.kind === 'gift' && ev.platform === 'tiktok' && ev.regalo) { const k = ev.regalo.toLowerCase(); state.metas.regalos[k] = (state.metas.regalos[k] || 0) + (Number(ev.cantidad) || 1); }
  else return false;
  return true;
}
state.top = []; state.last = null;
// también por plataforma, para los overlays que solo cuentan TikTok o solo Kick (?solo=tiktok|kick)
state.topBy = { tiktok: [], kick: [], twitch: [], youtube: [] }; state.lastBy = { tiktok: null, kick: null, twitch: null, youtube: null };
const donors = new Map();
function refreshTop() {
  const all = [...donors.values()].sort((a, b) => b.points - a.points);
  state.top = all.slice(0, 10);
  state.topBy = { tiktok: all.filter(d => d.platform === 'tiktok').slice(0, 10), kick: all.filter(d => d.platform === 'kick').slice(0, 10), twitch: all.filter(d => d.platform === 'twitch').slice(0, 10), youtube: all.filter(d => d.platform === 'youtube').slice(0, 10) };
}
// ---------- la meta y el top se guardan en disco (progreso.json) para que no se borren cada directo ----------
const PROGRESS_FILE = path.join(DATA_DIR, 'progreso.json');
const keepGoal = () => config.goal.keep !== false;
let progressTimer = null;
function saveProgress(now) {
  if (demoTimer) return; // lo simulado del modo prueba no se guarda
  clearTimeout(progressTimer);
  const write = () => {
    if (demoTimer) return;
    const data = keepGoal() ? { goal: { current: state.goal.current, tiktok: state.goal.tiktok, kick: state.goal.kick, twitch: state.goal.twitch, youtube: state.goal.youtube }, metas: state.metas, donors: [...donors.values()], last: state.last, lastBy: state.lastBy, savedAt: new Date().toISOString() } : {};
    try { fs.writeFileSync(PROGRESS_FILE, JSON.stringify(data, null, 2)); } catch (e) { console.error('No pude guardar progreso.json:', e.message); }
  };
  if (now) write(); else progressTimer = setTimeout(write, 1500);
}
function loadProgress() {
  resetDonations();
  if (!keepGoal()) return;
  let p; try { p = JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8').replace(/^﻿/, '')); } catch { return; }
  if (p.goal) Object.assign(state.goal, { current: +p.goal.current || 0, tiktok: +p.goal.tiktok || 0, kick: +p.goal.kick || 0, twitch: +p.goal.twitch || 0, youtube: +p.goal.youtube || 0 });
  for (const k of ['subs', 'seguidores']) for (const pl in state.metas[k]) state.metas[k][pl] = +p.metas?.[k]?.[pl] || 0;
  for (const [k, v] of Object.entries(p.metas?.regalos || {})) if (+v > 0) state.metas.regalos[k] = +v;
  for (const d of p.donors || []) if (d && d.user && d.platform) donors.set(d.platform + ':' + d.user, d);
  refreshTop();
  state.last = p.last || null;
  state.lastBy = { tiktok: null, kick: null, twitch: null, youtube: null, ...(p.lastBy || {}) };
}
function addDonation(ev) {
  state.goal.current += ev.value;
  state.goal[ev.platform] = (state.goal[ev.platform] || 0) + ev.value;
  const key = ev.platform + ':' + ev.user;
  const d = donors.get(key) || { user: ev.user, platform: ev.platform, points: 0 };
  if (ev.avatar) d.avatar = ev.avatar;
  d.points += ev.value; donors.set(key, d);
  refreshTop();
  state.last = { user: ev.user, platform: ev.platform, text: ev.text, amount: ev.amount || '', value: ev.value, avatar: ev.avatar || '' };
  if (ev.platform in state.lastBy) state.lastBy[ev.platform] = state.last;
  saveProgress();
}
// ---------- likes de TikTok por persona (para el «Top likes») ----------
state.topLikes = [];
const likers = new Map();
function addLikes(user, avatar, n) {
  const l = likers.get(user) || { user, platform: 'tiktok', likes: 0 };
  l.likes += n; if (avatar) l.avatar = avatar; likers.set(user, l);
  state.topLikes = [...likers.values()].sort((a, b) => b.likes - a.likes).slice(0, 10);
}
function resetLikes() { likers.clear(); state.topLikes = []; }

// ---------- fotos de perfil ----------
// TikTok las manda en cada evento; las de Kick se buscan en el perfil público del usuario y se guardan
const avatars = new Map();          // 'plataforma:usuario' -> url ('' = no tiene / no se pudo)
const kickPending = new Map();       // usuario -> promesa en curso
let kickAvatarPauseUntil = 0;
function kickAvatar(user) {
  const key = 'kick:' + user;
  if (avatars.has(key)) return Promise.resolve(avatars.get(key));
  if (kickPending.has(user)) return kickPending.get(user);
  if (Date.now() < kickAvatarPauseUntil) return Promise.resolve('');
  const slug = user.toLowerCase().replace(/_/g, '-');
  const p = fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`, { headers: KICK_HEADERS, signal: AbortSignal.timeout(6000) })
    .then(async r => {
      if (r.status === 429 || r.status === 403) { kickAvatarPauseUntil = Date.now() + 5 * 60e3; return ''; } // Kick nos frena: esperamos
      const url = r.ok ? ((await r.json()).user?.profile_pic || '') : '';
      avatars.set(key, url);
      if (url) { // ponemos la foto a quien ya estaba en el ranking
        const d = donors.get(key); if (d && !d.avatar) { d.avatar = url; refreshTop(); pushState(); }
      }
      return url;
    })
    .catch(() => '')
    .finally(() => kickPending.delete(user));
  kickPending.set(user, p);
  return p;
}
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(''), ms))]);

function resetDonations() { donors.clear(); refreshTop(); state.last = null; state.lastBy = { tiktok: null, kick: null, twitch: null, youtube: null }; state.metas = { subs: cerosPlat(), seguidores: cerosPlat(), regalos: {} }; state.goal.current = 0; state.goal.tiktok = 0; state.goal.kick = 0; state.goal.twitch = 0; state.goal.youtube = 0; }

// ---------- servidor web + websocket hacia el panel ----------
const app = express();
app.use(express.json());

// ---------- PIN para entrar desde otro aparato (móvil, otro PC) ----------
// Este PC entra siempre sin PIN. Desde otro aparato de tu WiFi se pide una vez y se recuerda en ese aparato.
// Los overlays (OBS en otro PC, TikTok LIVE Studio…) siguen funcionando sin PIN: solo leen, no pueden cambiar nada.
const crypto = require('crypto');
if (!/^\d{4}$/.test(config.pin || '')) { config.pin = String(crypto.randomInt(0, 10000)).padStart(4, '0'); config.pinToken = ''; }
if (!config.pinToken) { config.pinToken = crypto.randomBytes(24).toString('hex'); saveConfig(); }
const esEstePC = req => {
  const ip = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (process.env.SL_PIN_PRUEBA) return false; // pruebas: entrar por la IP de la WiFi como si fuera otro aparato
  return Object.values(require('os').networkInterfaces()).flat().some(a => a && a.address === ip);
};
const cookiePin = req => (String(req.headers.cookie || '').match(/(?:^|;\s*)sl_pin=([a-f0-9]+)/) || [])[1];
const conPin = req => esEstePC(req) || cookiePin(req) === config.pinToken;
// lo que los overlays necesitan leer desde otro PC
const LIBRE = /^\/(overlay\/|fuentes-propias\/|sonidos\/|recompensas\/(img|regalos-img)\/|lib\/|lector\/audio\/|pin\.html$|favicon)/;
const LIBRE_API = /^\/api\/(cola|dinamicas|resumen|pantalla|recompensas\/menu|alertas)(\/|$)/;
const fallos = new Map(); // ip → { n, hasta }: tras 5 PIN mal, 1 minuto de espera
app.post('/api/pin', (req, res) => {
  const ip = req.socket.remoteAddress, f = fallos.get(ip) || { n: 0, hasta: 0 };
  if (f.hasta > Date.now()) return res.status(429).json({ error: `Demasiados intentos. Espera ${Math.ceil((f.hasta - Date.now()) / 1000)} s` });
  if (String(req.body?.pin || '') !== config.pin) {
    f.n++; if (f.n >= 5) { f.n = 0; f.hasta = Date.now() + 60e3; } fallos.set(ip, f);
    return res.status(403).json({ error: 'PIN incorrecto' });
  }
  fallos.delete(ip);
  res.set('Set-Cookie', `sl_pin=${config.pinToken}; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax`).json({ ok: true });
});
app.use((req, res, next) => {
  if (conPin(req)) return next();
  if ((req.method === 'GET' || req.method === 'HEAD') && (LIBRE.test(req.path) || LIBRE_API.test(req.path))) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ error: 'Falta el PIN', pin: true });
  res.redirect('/pin.html?volver=' + encodeURIComponent(req.originalUrl));
});
// ver y cambiar el PIN: solo desde este PC. Al cambiarlo, los aparatos que ya entraron tienen que ponerlo otra vez.
app.get('/api/pin', (req, res) => esEstePC(req) ? res.json({ pin: config.pin }) : res.status(403).json({ error: 'Solo desde el PC' }));
app.post('/api/pin/nuevo', (req, res) => {
  if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
  config.pin = String(crypto.randomInt(0, 10000)).padStart(4, '0'); config.pinToken = crypto.randomBytes(24).toString('hex'); saveConfig();
  res.json({ pin: config.pin });
});
app.use('/sonidos', express.static(path.join(DATA_DIR, 'sonidos'))); // sonidos subidos y de packs
app.use('/overlay/mod', express.static(path.join(DATA_DIR, 'modulos'))); // módulos instalados (temas, overlays)
app.use(express.static(path.join(__dirname, 'public')));
const MODULOS = require('./modulos')(app, { DATA_DIR, SOUND_DIR: path.join(DATA_DIR, 'sonidos'), ROOT: __dirname, broadcast: (...a) => broadcast(...a) });
app.use('/lib', express.static(path.join(__dirname, 'node_modules', 'hls.js', 'dist'))); // reproductor de vídeo HLS
app.use('/lib/mpegts', express.static(path.join(__dirname, 'node_modules', 'mpegts.js', 'dist'))); // reproductor FLV (TikTok sin HLS)
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });
// lector de chat (TTS): se activa al instalar «Lector de chat» en Módulos
const LECTOR = require('./lector')({ app, wss, broadcast: (...a) => broadcast(...a), DATA_DIR, esPremium: MODULOS.esPremium, instalado: MODULOS.instalado });
const RECOMPENSAS = require('./recompensas')({ app, express, broadcast: (...a) => broadcast(...a), DATA_DIR, pushEvent: (...a) => pushEvent(...a) });

function broadcast(msg) {
  const s = JSON.stringify(msg);
  wss.clients.forEach(c => c.readyState === WebSocket.OPEN && c.send(s));
}
// los datos del directo se mandan como mucho 4 veces por segundo: en un directo con muchos likes llegaban decenas por segundo
// a cada pantalla (OBS, Multichat, móvil). El primer cambio sale al momento; los que llegan justo después van juntos
let estadoT = null, estadoUlt = 0;
const pushState = () => {
  if (estadoT) return;
  estadoT = setTimeout(() => { estadoT = null; estadoUlt = Date.now(); broadcast({ type: 'state', state }); }, Math.max(0, 250 - (Date.now() - estadoUlt)));
};
// guardamos lo último (chat y regalos) para que un panel recién abierto, p. ej. el móvil, no empiece vacío
const history = [], giftHistory = [];
const pushEvent = ev => {
  if (ev.user && ['tiktok', 'kick', 'twitch', 'youtube'].includes(ev.platform) && !ev.test && !ev.bot) {
    const key = ev.platform + ':' + ev.user;
    if (ev.avatar) avatars.set(key, ev.avatar);
    else if (avatars.get(key)) ev.avatar = avatars.get(key);
    else if (ev.platform === 'kick' && !avatars.has(key) && !/\(prueba\)$/.test(ev.user)) {
      const p = kickAvatar(ev.user);
      // regalos de Kick: esperamos un momento la foto para que salga en la alerta
      if (ev.kind === 'gift') return void withTimeout(p, 1500).then(url => pushEventNow({ ...ev, avatar: url || '' }));
    }
  }
  pushEventNow(ev);
};
const pushEventNow = ev => {
  const event = { time: Date.now(), ...ev };
  try { CHATBOT.filtrar(event); } catch (e) { console.log('[chatbot]', e.message); }
  if (event.eco) return; // lo que el bot escribió en el chat de Kick/Twitch y vuelve: ya salió como mensaje del bot
  const h = event.kind === 'gift' ? giftHistory : history;
  if (!event.test) { h.push(event); if (h.length > 150) h.shift(); }
  if (event.kind === 'gift' && event.value > 0 && !event.test) { addDonation(event); pushState(); }
  if (contarMeta(event)) { saveProgress(); pushState(); }
  if (event.bot) return broadcast({ type: 'event', event }); // lo que dice el bot: solo se enseña
  if (!event.regla) try { RECOMPENSAS.aplicar(event); } catch (e) { console.log('[recompensas]', e.message); }
  // la recompensa tiene efecto pero no hay overlay de Efectos abierto: la alerta pone la tarjeta y el sonido, y se avisa (una vez cada 5 min)
  if (event.regla && event.regla.efecto !== 'ninguno' && !efectosAbiertos) {
    event.regla.sinEfectos = true;
    if (Date.now() - avisoEfectos > 300000) { avisoEfectos = Date.now(); setTimeout(() => log(event.platform || 'app', `⚠ Llegó «${event.regla.nombre || event.regla.efecto}» con efecto y no tienes el overlay de Efectos puesto en OBS o TikTok LIVE Studio: sale dentro del de Alertas. Para verlo en toda la pantalla, pon el de Efectos (o usa «Todo en uno»). El enlace está en Recompensas.`), 0); }
  }
  broadcast({ type: 'event', event });
  if (!event.filtrado) try { LECTOR.evento(event); } catch (e) { console.log('[lector]', e.message); }
  if (!event.test) try { CHATBOT.evento(event); } catch (e) { console.log('[chatbot]', e.message); }
  if (!event.test) try { DINAMICAS.evento(event); } catch (e) { console.log('[dinamicas]', e.message); }
  if (!event.test) try { DIRECTO.evento(event); } catch (e) { console.log('[directo]', e.message); }
  if (!event.test) try { PEDIDOS.evento(event); } catch (e) { console.log('[pedidos]', e.message); }
};
const log = (platform, text) => { console.log(`[${platform}] ${text}`); pushEvent({ platform, kind: 'system', text }); };
// Twitch: chat como invitado (no hace falta cuenta), bits, subs, raids y canjes
let TWITCH_EV = null; // seguidores y canjes de Twitch por la vía oficial (más abajo)
const TWITCH = require('./twitch')({ state, pushState, pushEvent, log, subValue, fijarCuenta, canjesOficiales: () => !!TWITCH_EV?.canjes() });
// YouTube: con la API oficial y la clave de API del usuario (no se manda a los overlays ni al móvil)
// encuestas y sorteos: el chat de todas las plataformas vota o se apunta
const DINAMICAS = require('./dinamicas')({ app, broadcast: (...a) => broadcast(...a), log: (...a) => log(...a) });
// pantallas de pausa, cola de partidas con viewers, resumen del directo y botonera del móvil
const OBS = require('./obs')({ app, config, saveConfig, broadcast: (...a) => broadcast(...a), log: (...a) => log(...a), PORT });
const DIRECTO = require('./directo')({ app, state, config, saveConfig, broadcast: (...a) => broadcast(...a), log: (...a) => log(...a), DATA_DIR, PORT });
const YOUTUBE = require('./youtube')({ state, pushState, pushEvent, log, subValue, DATA_DIR, fijarCuenta });
// tus letras (fuentes) subidas desde la app
require('./fuentes')({ app, DATA_DIR });
// diseño de las alertas (página 🔔 Alertas)
const ALERTAS = require('./alertas')({ app, broadcast: (...a) => broadcast(...a), DATA_DIR, config });
// dos versiones: «mio» (la del dueño: música con ytm-rs) y «clientes» (música con Spotify, cada uno con su app de Spotify).
// La elige el instalador (package.json → edicion) o, al probar, SL_EDICION. Sin nada: la de clientes.
const EDICION = process.env.SL_EDICION || require('./package.json').edicion || 'clientes';
const SPOTIFY = EDICION === 'mio' ? null : require('./spotify')({ app, DATA_DIR, PORT,
  alCambiar: () => { try { PEDIDOS.avisar(); } catch {} }, alSonar: m => { deSpotify = m; elegirMusica(); } });
// «ahora suena» leído del propio PC: sirve con Spotify GRATIS (sin conectar nada). Si Spotify está conectado por su API, manda ese.
let deSpotify = null;
const SISTEMA = EDICION === 'mio' ? null : require('./musica-sistema')({ alSonar: () => elegirMusica(), log: t => console.log(t) });
function elegirMusica() { ponerMusica(deSpotify?.title ? deSpotify : SISTEMA?.ahora() || null); }
SISTEMA?.ponerModo(config.musicaSistema || 'spotify');
app.get('/api/musica/sistema', (req, res) => res.json(SISTEMA ? SISTEMA.estado() : { modo: 'no', soportado: false }));
app.post('/api/musica/sistema', (req, res) => {
  if (!SISTEMA) return res.status(400).json({ error: 'No disponible en esta versión' });
  config.musicaSistema = SISTEMA.ponerModo(req.body?.modo); saveConfig(); res.json({ ok: true, ...SISTEMA.estado() });
});
// la portada de lo que suena (la da Windows): la pide el overlay de música
app.get('/overlay/portada-sistema', (req, res) => {
  const b = SISTEMA?.portada(); if (!b) return res.status(404).end();
  res.type(b[0] === 0x89 ? 'image/png' : 'image/jpeg').set('Cache-Control', 'no-store').send(b);
});
// pedidos de música (!play) del chat de todas las plataformas → cola del reproductor, sin programas aparte
const PEDIDOS = require('./pedidos')({ app, broadcast: (...a) => broadcast(...a), DATA_DIR, reproductor: SPOTIFY });
// paquetes para clientes (escenas a medida que se mandan en un .zip): solo en la versión del dueño
const PAQUETES = EDICION === 'mio' ? require('./paquetes')({ app, DATA_DIR, MODULOS, DIRECTO, esEstePC }) : null;
// Estudio (solo tu versión): editar los temas de catalogo-fuente/ sin tocar código y exportarlos para clientes
if (EDICION === 'mio') require('./estudio')({ app, ROOT: __dirname, DATA_DIR, MODULOS, PAQUETES, broadcast: (...a) => broadcast(...a) });
app.get('/api/edicion', (req, res) => res.json({ edicion: EDICION }));
// actualizaciones: «Hay una versión nueva» → Actualizar (versión de clientes, desde GitHub Releases)
require('./patrocinios')({ app, state, DATA_DIR, esEstePC });
// bot de chat: comandos, mensajes automáticos y filtro de spam (contesta en los overlays y el Multichat)
const CHATBOT = require('./chatbot')({ app, DATA_DIR, PORT, config, state, pushEvent: (...a) => pushEvent(...a), esEstePC,
  twitchClientIdApp: () => (String(leerProyecto().twitchClientId || '').match(/^[a-z0-9]{20,40}$/i) || [''])[0],
  // la app de Kick de AlAire: su Client ID (público) y el servidor que guarda el secreto (servidor-kick/worker.js)
  kickAppAlaire: () => { const p = leerProyecto(), id = String(p.kickClientId || '').trim(), sv = urlOk(p.kickServidor).replace(/\/+$/, ''); return /^[\w.-]{8,200}$/.test(id) && sv ? { clientId: id, servidor: sv } : null; } });
// Twitch: quién te sigue y todos los canjes de puntos (el chat no lo dice). El streamer pulsa «Conectar» una vez en Inicio
TWITCH_EV = require('./twitch-eventos')({ app, DATA_DIR, canalTwitch: () => config.twitch, pushEvent: (...a) => pushEvent(...a), log: (...a) => log(...a), esEstePC,
  clientIdApp: () => (String(leerProyecto().twitchClientId || '').match(/^[a-z0-9]{20,40}$/i) || [''])[0] });
require('./actualizar')({ app, DATA_DIR, EDICION, broadcast: (...a) => broadcast(...a), esEstePC });
// ---------- «Apoya el proyecto»: el enlace de donaciones (Ko-fi, PayPal…) ----------
// Lo pone el creador de la app en su versión MÍO (Ajustes); se guarda en proyecto.json y viaja dentro del instalador.
const PROYECTO = path.join(__dirname, 'proyecto.json');
const leerProyecto = () => { try { return JSON.parse(fs.readFileSync(PROYECTO, 'utf8')); } catch { return {}; } };
const urlOk = u => { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
const discordUser = u => String(u || '').replace(/[<>"'&]/g, '').trim().slice(0, 40);
// redes de AlAire (salen en Ajustes → Acerca de cuando pongas alguna): usuario, o enlace https para el servidor de Discord
const REDES_APP = ['tiktok', 'instagram', 'youtube', 'x', 'kick', 'discord'];
const limpiarRedes = r => Object.fromEntries(REDES_APP.map(k => {
  const v = String((r || {})[k] || '').trim();
  return [k, k === 'discord' ? urlOk(v) : (v.replace(/^@/, '').match(/^[\w.-]{1,40}$/) || [''])[0]];
}).filter(([, v]) => v));
app.get('/api/proyecto', (req, res) => { const p = leerProyecto(); res.json({ donar: urlOk(p.donar), discord: urlOk(p.discord), discordUser: discordUser(p.discordUser), redes: limpiarRedes(p.redes), twitchClientId: String(p.twitchClientId || ''), kickClientId: String(p.kickClientId || ''), kickServidor: String(p.kickServidor || ''), puedeCambiar: EDICION === 'mio' }); });
app.post('/api/proyecto', (req, res) => {
  if (EDICION !== 'mio' || !esEstePC(req)) return res.status(403).json({ error: 'Solo en tu versión, desde este PC' });
  // solo cambia lo que mandes: «donar» (donaciones) y/o «discord» + «discordUser» (overlays a medida)
  const b = req.body || {}, n = {};
  for (const k of ['donar', 'discord']) if (k in b) {
    const u = String(b[k] || '').trim(); n[k] = urlOk(u);
    if (u && !n[k]) return res.status(400).json({ error: 'Pega un enlace que empiece por https://' });
  }
  if ('discordUser' in b) n.discordUser = discordUser(b.discordUser);
  if ('kickClientId' in b) {
    n.kickClientId = String(b.kickClientId || '').trim();
    if (n.kickClientId && !/^[\w.-]{8,200}$/.test(n.kickClientId)) return res.status(400).json({ error: 'Ese no parece un Client ID de Kick' });
  }
  if ('kickServidor' in b) {
    const u = String(b.kickServidor || '').trim(); n.kickServidor = urlOk(u).replace(/\/+$/, '');
    if (u && !n.kickServidor) return res.status(400).json({ error: 'La dirección del servidor empieza por https://' });
  }
  if ('twitchClientId' in b) {
    n.twitchClientId = String(b.twitchClientId || '').trim();
    if (n.twitchClientId && !/^[a-z0-9]{20,40}$/i.test(n.twitchClientId)) return res.status(400).json({ error: 'El Client ID de Twitch son unas 30 letras y números' });
  }
  if (b.redes && typeof b.redes === 'object') n.redes = limpiarRedes(b.redes);
  const p = { ...leerProyecto(), ...n };
  fs.writeFileSync(PROYECTO, JSON.stringify(p, null, 2));
  res.json({ ok: true, donar: urlOk(p.donar), discord: urlOk(p.discord), discordUser: discordUser(p.discordUser), redes: limpiarRedes(p.redes) });
});
// usar un paquete instalado (tema + alertas + pantallas de una vez) y volver a lo de antes
require('./paquete-aplicar')({ app, config, saveConfig, broadcast: (...a) => broadcast(...a), ALERTAS, DIRECTO, DATA_DIR });
const VERSION = String(Date.now());
const OCULTA = '••••••••';
const configPublica = () => ({ ...config, youtubeKey: config.youtubeKey ? OCULTA : '', pin: undefined, pinToken: undefined, obs: config.obs && { ...config.obs, clave: undefined } }); // la clave de YouTube y el PIN nunca salen del PC

// overlays de Efectos abiertos en OBS o Live Studio: sin ninguno, el susto (o el efecto) de una recompensa no se vería ni sonaría
let efectosAbiertos = 0, avisoEfectos = 0;
wss.on('connection', (ws, req) => {
  if (/[?&]ov=efectos\b/.test(req.url || '')) { efectosAbiertos++; ws.on('close', () => efectosAbiertos--); }
  ws.send(JSON.stringify({
    // version: cambia cada vez que se abre la app; los overlays que la ven distinta se recargan solos (así OBS siempre tiene lo último)
    type: 'init', version: VERSION, state, config: configPublica(), musica,
    history: [...history, ...giftHistory].sort((a, b) => a.time - b.time),
  }));
  // la onda de la música (cuánto suena cada nota): solo la manda el «oído» invisible de la app, desde este mismo PC
  if (['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) ws.on('message', raw => {
    if (raw.length > 1500 || !musica?.playing) return;
    let d; try { d = JSON.parse(raw); } catch { return; }
    if (d.type === 'espectro' && Array.isArray(d.b)) broadcast({ type: 'espectro', b: d.b.slice(0, 64).map(n => Math.max(0, Math.min(99, n | 0))) });
  });
});

app.post('/api/connect', (req, res) => {
  const b = { ...req.body };
  if (b.youtubeKey === OCULTA || b.youtubeKey === undefined) delete b.youtubeKey; // la clave guardada no se reenvía
  config = { ...config, ...b };
  saveConfig();
  connectTikTok(config.tiktok);
  connectKick(config.kick, config.kickChatroomId);
  TWITCH.conectar(config.twitch);
  YOUTUBE.conectar(config.youtube, config.youtubeKey);
  res.json({ ok: true });
});
// ---------- proxy de vídeo de Kick ----------
// Reenvía listas .m3u8 y segmentos del CDN de vídeo de Kick (solo ese CDN: no es un proxy abierto).
const { Readable } = require('stream');
const PROXY_HOSTS = /(^|\.)live-video\.net$/;
const proxied = (u, base) => `/proxy/hls?u=${encodeURIComponent(new URL(u, base).href)}`;
app.get('/proxy/hls', async (req, res) => {
  let target;
  try { target = new URL(String(req.query.u)); } catch { return res.status(400).end(); }
  if (target.protocol !== 'https:' || !PROXY_HOSTS.test(target.hostname)) return res.status(403).end();
  try {
    const r = await fetch(target, { headers: { 'User-Agent': KICK_HEADERS['User-Agent'], Origin: 'https://kick.com', Referer: 'https://kick.com/' } });
    res.status(r.status);
    const type = r.headers.get('content-type') || '';
    if (/mpegurl/i.test(type) || target.pathname.endsWith('.m3u8')) {
      const text = await r.text();
      res.type('application/vnd.apple.mpegurl').set('Cache-Control', 'no-cache');
      return res.send(text.split('\n').map(line => {
        if (!line.trim()) return line;
        if (line.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, u) => `URI="${proxied(u, target)}"`);
        return proxied(line.trim(), target);
      }).join('\n'));
    }
    if (type) res.type(type);
    if (r.body) Readable.fromWeb(r.body).on('error', () => res.end()).pipe(res); else res.end();
  } catch { if (!res.headersSent) res.status(502).end(); }
});

// ---------- acceso desde el móvil (misma red WiFi) ----------
const os = require('os');
const QRCode = require('qrcode');
function lanUrl() {
  const ips = [];
  for (const [name, list] of Object.entries(os.networkInterfaces()))
    for (const a of list || [])
      if (a.family === 'IPv4' && !a.internal && !/vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback/i.test(name)) ips.push({ name, ip: a.address });
  // preferimos la WiFi / Ethernet de casa (192.168.x.x)
  ips.sort((a, b) => (b.ip.startsWith('192.168.') - a.ip.startsWith('192.168.')) || (/wi-?fi|wlan/i.test(b.name) - /wi-?fi|wlan/i.test(a.name)));
  return ips.length ? `http://${ips[0].ip}:${PORT}` : null;
}
app.get('/api/mobile', async (req, res) => {
  // ?ruta=/botonera.html: el QR lleva directo a esa página
  const ruta = /^\/[\w.-]*$/.test(String(req.query.ruta || '')) ? req.query.ruta : '';
  const url = lanUrl() && lanUrl() + ruta;
  res.json({ url, qr: url ? await QRCode.toString(url, { type: 'svg', margin: 1, color: { dark: '#000', light: '#fff' } }) : null });
});

// ---------- modo prueba: donaciones simuladas para ver cómo se ve el panel ----------
let demoTimer = null;
loadProgress(); // la meta sigue donde la dejaste
const pick = a => a[Math.floor(Math.random() * a.length)];
const demoUsers = ['PruebaLuna', 'PruebaMax', 'PruebaSofi', 'PruebaLeo', 'PruebaVale', 'PruebaNico'];
function demoTick() {
  const r = Math.random(), user = pick(demoUsers) + ' (prueba)';
  addLikes(pick(demoUsers) + ' (prueba)', '', 5 + Math.floor(Math.random() * 40));
  if (r < 0.4) {
    const [name, d] = pick([['Rose', 1], ['TikTok', 1], ['Finger Heart', 5], ['Doughnut', 30], ['Cap', 99], ['TikTok Universe', 34999]]); // en inglés, como llegan de TikTok
    const n = name === 'TikTok Universe' ? 1 : 1 + Math.floor(Math.random() * 5);
    state.tiktok.diamonds += d * n;
    pushEvent({ platform: 'tiktok', kind: 'gift', user, regalo: name, cantidad: n, text: `envió ${n}× ${name}`, amount: `${d * n} 💎`, value: d * n });
  } else if (r < 0.7) {
    const [name, k] = pick([['Hell Yeah', 1], ['Hype', 10], ['Rage Quit', 50], ['Full Send', 100]]);
    state.kick.kicks += k;
    pushEvent({ platform: 'kick', kind: 'gift', user, regalo: name, text: `envió ${name}${Math.random() < 0.5 ? ': “¡saludos desde el chat de prueba!”' : ''}`, amount: `${k} KICKS`, value: k });
  } else if (r < 0.78) {
    const b = pick([100, 500, 1000]); state.twitch.bits += b;
    pushEvent({ platform: 'twitch', kind: 'gift', user, regalo: 'Bits', text: `envió ${b} bits`, amount: `${b} BITS`, value: b });
  } else if (r < 0.82) {
    const [a, c] = pick([['2,00 US$', 200], ['5,00 US$', 500], ['20,00 US$', 2000]]); state.youtube.superchats += c;
    pushEvent({ platform: 'youtube', kind: 'gift', user, regalo: 'Super Chat', text: 'envió un Super Chat: “¡saludos!”', amount: a, value: c });
  } else if (r < 0.88) {
    state.kick.subs += 1;
    pushEvent({ platform: 'kick', kind: 'gift', user, sub: 1, text: `se suscribió (${1 + Math.floor(Math.random() * 12)} meses)`, value: subValue() });
  } else {
    const n = pick([1, 5, 10]); state.kick.subs += n;
    pushEvent({ platform: 'kick', kind: 'gift', user, sub: n, regaladas: true, text: `regaló ${n} sub${n > 1 ? 's' : ''}`, value: n * subValue() });
  }
  pushState();
}
app.post('/api/demo', (req, res) => {
  clearInterval(demoTimer); demoTimer = null;
  if (req.body?.on) { clearTimeout(progressTimer); demoTimer = setInterval(demoTick, 6000); demoTick(); log('tiktok', 'Modo prueba activado: donaciones simuladas cada 6 s.'); }
  else { // al apagarlo quitamos lo simulado de los totales
    Object.assign(state.tiktok, { diamonds: 0 }); Object.assign(state.kick, { kicks: 0, subs: 0 }); Object.assign(state.twitch, { bits: 0, subs: 0 }); Object.assign(state.youtube, { superchats: 0, miembros: 0 });
    giftHistory.length = 0; loadProgress(); resetLikes(); pushState();
    log('tiktok', keepGoal() ? 'Modo prueba desactivado: la meta vuelve a lo que llevabas de verdad.' : 'Modo prueba desactivado y totales a cero.');
  }
  state.demo = !!demoTimer; pushState();
  res.json({ ok: true, demo: state.demo });
});

app.post('/api/reset', (req, res) => {
  Object.assign(state.tiktok, { likes: 0, diamonds: 0 });
  Object.assign(state.kick, { kicks: 0, subs: 0 });
  Object.assign(state.twitch, { bits: 0, subs: 0 });
  Object.assign(state.youtube, { superchats: 0, miembros: 0 });
  resetDonations(); resetLikes(); saveProgress(true);
  pushState(); res.json({ ok: true });
});
// el top de donadores o de likes: verlo entero, quitar a una persona (p. ej. de un directo de prueba) o vaciarlo. La meta no se toca
app.get('/api/top', (req, res) => res.json({ donadores: [...donors.values()].sort((a, b) => b.points - a.points).slice(0, 30), likes: [...likers.values()].sort((a, b) => b.likes - a.likes).slice(0, 30) }));
app.post('/api/top/borrar', (req, res) => {
  if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde este PC' });
  const { cual, user, platform } = req.body || {};
  if (cual === 'likes') {
    if (user) likers.delete(String(user)); else likers.clear();
    state.topLikes = [...likers.values()].sort((a, b) => b.likes - a.likes).slice(0, 10);
  } else if (cual === 'donadores') {
    if (user) donors.delete(platform + ':' + user); else donors.clear();
    refreshTop();
    const fuera = l => l && (!user || (l.user === user && l.platform === platform)); // «Última donación» de quien se quita, también fuera
    if (fuera(state.last)) state.last = null;
    for (const p in state.lastBy) if (fuera(state.lastBy[p])) state.lastBy[p] = null;
    saveProgress(true);
  } else return res.status(400).json({ error: 'cual: donadores o likes' });
  pushState(); res.json({ ok: true });
});
// poner a mano a alguien en el top de donadores con sus puntos (o cambiar los que tiene). La meta no se toca
app.post('/api/top/poner', (req, res) => {
  if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde este PC' });
  const user = String(req.body?.user || '').trim().replace(/^@/, '').slice(0, 60), points = Math.round(Number(req.body?.points));
  const platform = ['tiktok', 'kick', 'twitch', 'youtube'].includes(req.body?.platform) ? req.body.platform : 'tiktok';
  if (!user || !Number.isFinite(points) || points < 0) return res.status(400).json({ error: 'Pon un nombre y los puntos' });
  const key = platform + ':' + user;
  if (points === 0) donors.delete(key); else donors.set(key, { ...donors.get(key), user, platform, points });
  refreshTop(); saveProgress(true); pushState(); res.json({ ok: true });
});
// reiniciar solo la meta y el top de donadores (p. ej. al empezar una meta nueva)
app.post('/api/goal/reset', (req, res) => {
  resetDonations(); saveProgress(true); pushState(); res.json({ ok: true });
});

// ---------- música: «ahora suena» para el overlay de música (ytm-rs o Spotify) ----------
// Se lee del bot de pedidos (sabe quién pidió cada canción); si el bot no está abierto,
// directo del control remoto de ytm-rs. Si no hay ninguno, el overlay se queda escondido.
let musica = null;
const FUENTES_MUSICA = ['ws://127.0.0.1:26541/ws', 'ws://127.0.0.1:26540'];
function conectarMusica(i = 0) {
  const ws = new WebSocket(FUENTES_MUSICA[i]);
  let abierto = false, sondeo = null;
  ws.on('open', () => {
    abierto = true;
    // leyendo ytm-rs directo: cada 15 s mira si ya abrió el bot, que además sabe quién pidió cada canción
    if (i !== 0) sondeo = setInterval(() => {
      const p = new WebSocket(FUENTES_MUSICA[0]);
      p.on('open', () => { p.close(); clearInterval(sondeo); ws.close(); });
      p.on('error', () => {});
    }, 15000);
  });
  ws.on('message', raw => {
    let a; try { a = JSON.parse(raw); } catch { return; }
    ponerMusica({ title: a.title, artist: a.artist, cover: a.cover_url, playing: a.playing, position: a.position, duration: a.duration, by: a.by, byPlatform: a.by_platform });
  });
  ws.on('error', () => {});
  ws.on('close', () => {
    clearInterval(sondeo);
    if (abierto) { musica = null; broadcast({ type: 'musica', musica }); }
    // perdida la conexión, vuelve a probar primero el bot
    setTimeout(() => conectarMusica(abierto ? 0 : (i + 1) % FUENTES_MUSICA.length), 3000);
  });
}
function ponerMusica(a) {
  musica = a && a.title ? {
    title: a.title || '', artist: a.artist || '', cover: a.cover || '', playing: !!a.playing,
    position: a.position || 0, duration: a.duration || 0, by: a.by || null, byPlatform: a.byPlatform || null,
  } : null;
  // quién la pidió, si fue por los pedidos de AlAire
  if (musica && !musica.by) { const q = PEDIDOS.quien(musica.title); if (q) Object.assign(musica, { by: q.by, byPlatform: q.platform }); }
  if (musica) musica.pedir = PEDIDOS.sePuedePedir(); // «Pide la tuya: !play» solo si de verdad se puede pedir
  broadcast({ type: 'musica', musica });
  // la ventana que escucha el audio del PC (onda de la música) solo se abre cuando hay música: ahorra ~90 MB
  if (musica?.playing) { try { process.parentPort?.postMessage({ tipo: 'oido', on: true }); } catch {} }
}
if (EDICION === 'mio') conectarMusica(); // la de clientes la recibe de Spotify (spotify.js)

// ---------- overlays ----------
app.post('/api/goal', (req, res) => {
  const { title, target, subValue: sv } = req.body || {};
  const keep = req.body?.keep === undefined ? keepGoal() : !!req.body.keep;
  config.goal = { title: String(title || 'Meta del directo').slice(0, 60), target: Math.max(1, Number(target) || 5000), subValue: Math.max(1, Number(sv) || 500), keep };
  saveConfig(); saveProgress(true);
  Object.assign(state.goal, { title: config.goal.title, target: config.goal.target });
  pushState(); res.json({ ok: true, goal: config.goal });
});
// overlay «todo en uno»: la página de Overlays guarda sus ajustes y qué se muestra; el overlay se actualiza en vivo
app.get('/api/escena', (req, res) => res.json({ ui: config.overlayUI || null, escena: config.escena || null }));
// la lista de overlays de «Todo en uno» (la manda la página Overlays, o una escena guardada al ponerla desde el Deck)
const limpiarEscena = list => (Array.isArray(list) ? list : []).slice(0, 40).map(o => ({ // hasta 40: los de serie + cámara + tus imágenes
  id: String(o.id || '').slice(0, 20), on: o.on !== false, src: String(o.src || '').slice(0, 2000),
  x: Number(o.x) || 0, y: Number(o.y) || 0, w: Number(o.w) || 100, h: Number(o.h) || 100,
  filtro: ['solo', 'plataforma'].includes(o.filtro) ? o.filtro : '', // el enlace de cada plataforma cambia este parámetro
})).filter(o => o.src.startsWith('/overlay/'));
// poner una de tus escenas (Overlays → Tus escenas) sin tener abierta la página: desde el Deck. También cambia la escena de OBS si la elegiste
app.post('/api/escenas/poner', async (req, res) => {
  const ui = config.overlayUI || {}, e = (ui.escenas || []).find(x => x.id === req.body?.id);
  if (!e) return res.status(404).json({ error: 'Esa escena ya no existe' });
  if (e.listas) config.escena = { ...(config.escena || {}), h: limpiarEscena(e.listas.h), v: limpiarEscena(e.listas.v) };
  for (const k of ['show', 'pos', 'tams', 'orden']) if (e[k]) ui[k] = e[k];
  // la cámara de la escena también pasa a ser la de ahora (así el panel la recuerda al abrirse)
  if (e.cam && typeof e.cam === 'object') {
    ui.controls = { ...(ui.controls || {}) };
    for (const [k, v] of Object.entries(e.cam)) {
      if (!/^[a-z0-9]{1,20}$/i.test(k)) continue;
      if (typeof v === 'string') ui.controls['camara:' + k] = v.slice(0, 200);
      else if (typeof v === 'number' || typeof v === 'boolean') ui.controls['camara:' + k] = v;
    }
  }
  ui.escAct = e.id; config.overlayUI = ui; saveConfig();
  broadcast({ type: 'escena', escena: config.escena, trans: ui.trans ?? 'suave' });
  broadcast({ type: 'escena-puesta', id: e.id }); // la página Overlays, si está abierta, se pone igual
  let obs = '';
  if (e.obs || e.obsV) try { await OBS.ponerEscena(e.obs, e.obsV); } catch (err) { obs = err.message; }
  res.json(obs ? { ok: true, aviso: 'Overlays cambiados, pero OBS: ' + obs } : { ok: true });
});
app.post('/api/escena', (req, res) => {
  const { ui, escena } = req.body || {}, trans = ['suave', 'fundido', 'zoom', 'deslizar', 'rebote', 'giro', 'desenfoque', 'cortina'].includes(req.body?.trans) ? req.body.trans : '';
  const clean = limpiarEscena;
  // tamaño del lienzo de cada formato (1920 x 1080 y 1080 x 1920 de serie; se cambia en Overlays)
  const med = (m, W, H) => ({ W: Math.max(320, Math.min(7680, Math.round(Number(m?.W) || W))), H: Math.max(320, Math.min(7680, Math.round(Number(m?.H) || H))) });
  if (escena) config.escena = { h: clean(escena.h), v: clean(escena.v), lienzo: { h: med(escena.lienzo?.h, 1920, 1080), v: med(escena.lienzo?.v, 1080, 1920) } };
  if (ui && typeof ui === 'object') config.overlayUI = ui;
  saveConfig();
  if (escena) broadcast({ type: 'escena', escena: config.escena, trans }); // trans: al cambiar de escena (Para jugar, Para hablar…), con animación
  res.json({ ok: true });
});

// sonidos propios: se suben desde la página de Overlays y se guardan en public/sonidos
const SOUND_DIR = path.join(DATA_DIR, 'sonidos'); fs.mkdirSync(SOUND_DIR, { recursive: true });
const SOUND_EXT = /\.(mp3|ogg|wav|m4a|aac|webm|opus)$/i;
fs.mkdirSync(SOUND_DIR, { recursive: true });
const cleanSoundName = n => {
  const base = path.basename(String(n || '')).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').slice(0, 80);
  return SOUND_EXT.test(base) && !base.startsWith('.') ? base : '';
};
app.get('/api/sonidos', (req, res) => {
  const files = fs.readdirSync(SOUND_DIR).filter(f => SOUND_EXT.test(f)).sort((a, b) => a.localeCompare(b));
  res.json({ files });
});
app.post('/api/sonidos', express.raw({ type: () => true, limit: '15mb' }), (req, res) => {
  let name = cleanSoundName(req.query.nombre);
  if (!name) return res.status(400).json({ ok: false, error: 'Tiene que ser mp3, ogg, wav, m4a o webm' });
  if (!req.body?.length) return res.status(400).json({ ok: false, error: 'Archivo vacío' });
  name = require('./nombre-libre')(SOUND_DIR, name, req.body); // dos sonidos distintos con el mismo nombre ya no se pisan
  fs.writeFileSync(path.join(SOUND_DIR, name), req.body);
  res.json({ ok: true, name });
});
app.delete('/api/sonidos/:nombre', (req, res) => {
  const name = cleanSoundName(req.params.nombre), file = path.join(SOUND_DIR, name);
  if (name && fs.existsSync(file)) fs.unlinkSync(file);
  res.json({ ok: true });
});

// alerta de prueba: sale en los overlays pero no cuenta para la meta ni el ranking
// «Probar la animación» de meta cumplida: la lanzan Meta y Metas (en OBS y en la vista previa)
app.post('/api/fiesta', (req, res) => { broadcast({ type: 'fiesta' }); res.json({ ok: true }); });
app.post('/api/test-alert', (req, res) => {
  const tests = [
    { platform: 'tiktok', regalo: 'Universo', cantidad: 1, text: 'envió 1× Universo', amount: '34999 💎', value: 34999 },
    { platform: 'tiktok', regalo: 'Rosa', cantidad: 5, text: 'envió 5× Rosa', amount: '5 💎', value: 5 },
    { platform: 'kick', regalo: 'Full Send', text: 'envió Full Send: “¡vamos con todo!”', amount: '100 KICKS', value: 100 },
    { platform: 'kick', sub: 5, regaladas: true, text: 'regaló 5 subs', value: 2500 },
    { platform: 'kick', sub: 1, text: 'se suscribió (3 meses)', value: 500 },
    { platform: 'twitch', regalo: 'Bits', text: 'envió 500 bits: “¡GG!”', amount: '500 BITS', value: 500 },
    { platform: 'twitch', kind: 'follow', type: 'host', viewers: 25, text: 'te hace raid con 25 espectadores' },
    { platform: 'youtube', regalo: 'Super Chat', text: 'envió un Super Chat: “¡saludos!”', amount: '5,00 US$', value: 500 },
    { platform: 'youtube', sub: 1, text: 'se hizo miembro', value: 500 },
    { platform: 'twitch', sub: 1, text: 'se suscribió (6 meses)', value: 500 },
    { platform: 'tiktok', sub: 1, text: 'se hizo superfan', value: 500 },
    { platform: 'tiktok', kind: 'follow', type: 'follow', text: 'te empezó a seguir' },
    { platform: 'kick', kind: 'follow', type: 'host', viewers: 42, text: 'te hostea con 42 espectadores' },
    { platform: 'kick', kind: 'follow', type: 'reward', reward: 'Elige el siguiente juego', note: 'Minecraft', text: 'canjeó «Elige el siguiente juego»: Minecraft' },
  ];
  // ?tipo: probar un aviso concreto (follow, gift, sub, subs, host, canje)
  const grande = ALERTAS.diseno().grande;
  const DE_TIPO = { follow: t => t.type === 'follow', gift: t => !t.kind && !t.sub && t.value < grande, big: t => !t.kind && !t.sub && t.value >= grande, sub: t => t.sub && !t.regaladas, subs: t => t.regaladas, host: t => t.type === 'host', canje: t => t.type === 'reward', reward: t => t.type === 'reward' };
  // ?plataforma: solo pruebas de esa plataforma (si tiene de ese tipo)
  const PL = ['tiktok', 'kick', 'twitch', 'youtube'].includes(req.body?.plataforma) ? req.body.plataforma : '';
  const dePl = PL ? tests.filter(t => t.platform === PL) : tests;
  let filtrada = DE_TIPO[req.body?.tipo] ? dePl.filter(DE_TIPO[req.body.tipo]) : dePl;
  if (!filtrada.length && PL && DE_TIPO[req.body?.tipo]) filtrada = tests.filter(DE_TIPO[req.body.tipo]).map(t => ({ ...t, platform: PL }));
  const lista = filtrada.length ? filtrada : dePl.length ? dePl : tests;
  const t = req.body?.kind != null ? tests[req.body.kind % tests.length] : pick(lista);
  pushEvent({ kind: 'gift', ...t, user: 'Prueba', test: true, soloPl: !!PL || undefined });
  res.json({ ok: true });
});

// ================= CALIDAD DEL DIRECTO =================
const QUALITY_NAMES = { origin: 'Fuente', uhd: '1080p', hd: 'HD', sd: 'SD', ld: 'Baja', md: 'Media' };
// TikTok: las calidades vienen en stream_url.live_core_sdk_data (resolución y bitrate de cada una)
function tiktokStreamInfo(roomInfo) {
  const su = roomInfo?.data?.stream_url;
  if (!su) return null;
  const qualities = [];
  try {
    const sd = JSON.parse(su.live_core_sdk_data?.pull_data?.stream_data || '{}').data || {};
    for (const [key, v] of Object.entries(sd)) {
      if (key === 'ao') continue; // 'ao' = solo audio
      const p = JSON.parse(v.main?.sdk_params || '{}');
      qualities.push({ name: QUALITY_NAMES[key] || key, resolution: p.resolution || '?', kbps: Math.round((p.vbitrate || 0) / 1000), fps: p.fps || null, codec: p.VCodec || '', hls: v.main?.hls || '', flv: v.main?.flv || '' });
    }
  } catch {}
  qualities.sort((a, b) => b.kbps - a.kbps);
  // Algunos directos (sobre todo desde el móvil) no tienen HLS, solo FLV: guardamos los dos
  return {
    hls: qualities.find(q => q.hls)?.hls || su.hls_pull_url || '',
    flv: qualities.find(q => q.flv)?.flv || Object.values(su.flv_pull_url || {})[0] || '',
    qualities,
  };
}
// Kick: la lista maestra HLS dice resolución, fps y bitrate de cada calidad; la más alta es la que envías
async function kickStreamInfo(info) {
  const url = info.playback_url;
  const qualities = [];
  if (url) try {
    const m3u = await (await fetch(url, { headers: KICK_HEADERS })).text();
    for (const line of m3u.split('\n')) {
      if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
      const attr = k => (line.match(new RegExp(`${k}=("?)([^",]+)\\1`)) || [])[2];
      const fps = attr('FRAME-RATE') ? Math.round(Number(attr('FRAME-RATE'))) : null;
      qualities.push({ resolution: attr('RESOLUTION') || '?', fps, kbps: Math.round(Number(attr('BANDWIDTH') || 0) / 1000), codec: (attr('CODECS') || '').split('.')[0] });
    }
  } catch {}
  qualities.sort((a, b) => b.kbps - a.kbps);
  qualities.forEach((q, i) => q.name = i === 0 ? 'Fuente' : `${q.resolution.split('x')[1]}p${q.fps || ''}`);
  return {
    liveId: info.livestream?.id,
    // el vídeo de Kick solo se deja cargar desde kick.com, así que lo pasamos por este PC (/proxy/hls)
    hls: url ? `/proxy/hls?u=${encodeURIComponent(url)}` : '',
    embed: `https://player.kick.com/${encodeURIComponent(info.slug || state.kick.user)}?muted=true&autoplay=true`,
    qualities,
  };
}

// ================= TIKTOK =================
let tt = null, ttRetry = null;
function connectTikTok(user) {
  clearTimeout(ttRetry);
  if (tt) { try { tt.disconnect(); } catch {} tt.removeAllListeners?.(); tt = null; }
  user = (user || '').replace(/^@/, '').trim();
  Object.assign(state.tiktok, { user, viewers: null, stream: null, status: user ? 'conectando…' : 'desconectado' });
  pushState();
  if (!user) return;

  const conn = new TikTokLiveConnection(user, { processInitialData: false, enableExtendedGiftInfo: false });
  tt = conn;
  const retry = (secs) => { if (tt === conn) ttRetry = setTimeout(() => connectTikTok(user), secs * 1000); };

  conn.connect()
    .then(s => {
      state.tiktok.status = 'en vivo';
      state.tiktok.stream = tiktokStreamInfo(conn.roomInfo);
      fijarCuenta('tiktok', conn.roomInfo?.data?.owner?.follow_info?.follower_count);
      pushState(); log('tiktok', `Conectado al live de @${user} (sala ${s.roomId})`);
      // lista de regalos de TikTok (nombre, monedas y dibujo) para la página de Recompensas
      conn.fetchAvailableGifts().then(g => RECOMPENSAS.guardarCatalogo(g)).catch(() => {});
    })
    .catch(err => {
      const msg = String(err?.message || err);
      const offline = /offline|not live|isn't live|isn't online|UserOffline/i.test(msg + (err?.name || ''));
      state.tiktok.status = offline ? 'no está en vivo' : 'error';
      pushState();
      log('tiktok', offline ? `@${user} no está en vivo. Reintento en 60 s.` : `Error: ${msg}. Reintento en 60 s.`);
      retry(60);
    });

  // la librería entrega los mensajes en formato protobuf (v3); aceptamos también nombres antiguos
  const who = d => d.user?.nickname || d.user?.uniqueId || d.user?.username || '?';
  const num = v => (v == null || v === '' ? NaN : Number(v));
  const av = d => d.user?.avatarThumb?.urlList?.[0] || d.user?.profilePicture?.urlList?.[0] || d.user?.profilePictureUrl || '';

  // emojis con imagen que van dentro del mensaje (posición + url)
  // quién es la persona respecto a este canal (lo usa el Lector de chat para «A quién leo»)
  const duenoId = () => String(conn.roomInfo?.data?.owner?.id_str || conn.roomInfo?.data?.owner_user_id_str || conn.roomInfo?.data?.owner_user_id || '');
  function nivelFans(d) {
    const fc = d.user?.fansClub; if (!fc) return 0;
    const clubes = [fc.data, ...Object.values(fc.preferData || {})].filter(c => c && Number(c.level) > 0);
    const dueno = duenoId();
    // TikTok manda el club que la persona lleva puesto, que puede ser el de otro streamer: solo vale el de este canal
    const mio = clubes.find(c => dueno && String(c.anchorId || '') === dueno) || clubes.find(c => !c.anchorId || c.anchorId === '0');
    return mio ? Number(mio.level) || 0 : 0;
  }
  const rolTikTok = d => {
    const i = d.userIdentity || {};
    return { seguidor: !!(i.isFollowerOfAnchor || i.isMutualFollowingWithAnchor), amigo: !!i.isMutualFollowingWithAnchor, sub: !!i.isSubscriberOfAnchor,
      regalo: !!i.isGiftGiverOfAnchor, fans: nivelFans(d) };
  };
  const imgUrl = e => e?.image?.urlList?.[0] || e?.image?.url_list?.[0] || e?.emoteImageUrl || '';
  conn.on(WebcastEvent.CHAT, d => pushEvent({
    platform: 'tiktok', kind: 'chat', user: who(d), avatar: av(d), text: d.content ?? d.comment ?? '',
    // moderador o el propio streamer (lo usan los bots, p. ej. !skip del bot de música)
    mod: !!(d.userIdentity?.isModeratorOfAnchor || d.user?.userAttr?.isAdmin || d.isModerator || String(d.user?.uniqueId || '').toLowerCase() === String(user).replace(/^@/, '').toLowerCase()),
    emotes: (d.emotes || []).map(x => ({ index: x.index, url: imgUrl(x.emote) })).filter(x => x.url),
    rol: rolTikTok(d),
  }));
  // stickers de suscriptor: llegan como un evento aparte, sin texto
  conn.on(WebcastEvent.EMOTE, d => {
    const list = (d.emoteList || []).map(imgUrl).filter(Boolean);
    if (list.length) pushEvent({ platform: 'tiktok', kind: 'chat', user: who(d), avatar: av(d), text: '', emotes: list.map(url => ({ index: 0, url })) });
  });

  // regalos en racha (p. ej. 20 rosas seguidas): llegan uno a uno y TikTok avisa al final (repeatEnd). Si ese aviso no llega
  // (pasa a veces), la racha se perdía entera: sin alerta, sin recompensa y sin contar. Ahora, a los 6 s sin novedades, se da por terminada
  const rachas = new Map();
  conn.on(WebcastEvent.GIFT, d => {
    const g = d.gift || d.giftDetails || {};
    const type = g.type ?? g.giftType;
    if (type === 1) {
      const k = [d.user?.id || who(d), g.id || d.giftId || g.name || g.giftName, d.groupId || ''].join(':'), n = d.repeatCount || 1;
      const r = rachas.get(k) || { dado: 0 }; clearTimeout(r.t); rachas.set(k, r);
      if (n < (r.ultimo || 0)) r.dado = 0; // la cuenta volvió a empezar: es una racha nueva del mismo regalo
      r.ultimo = n;
      const cerrar = () => { if (n > r.dado) darRegalo(d, g, n - r.dado); r.dado = Math.max(r.dado, n); };
      if (d.repeatEnd) { cerrar(); rachas.delete(k); }
      else r.t = setTimeout(() => { cerrar(); r.t = setTimeout(() => rachas.get(k) === r && rachas.delete(k), 60000); }, 6000);
      return;
    }
    darRegalo(d, g, d.repeatCount || 1);
  });
  function darRegalo(d, g, count) {
    const diamonds = (g.diamondCount || 0) * count;
    state.tiktok.diamonds += diamonds;
    pushState();
    pushEvent({
      platform: 'tiktok', kind: 'gift', user: who(d),
      regalo: g.name || g.giftName || '', cantidad: count,
      text: `envió ${count}× ${g.name || g.giftName || 'regalo'}`,
      amount: diamonds ? `${diamonds} 💎` : '', value: diamonds,
      image: g.image?.urlList?.[0] || g.icon?.urlList?.[0] || g.giftPictureUrl || '', // dibujo del regalo
      avatar: av(d), // foto de quien dona
    });
  }

  conn.on(WebcastEvent.ROOM_USER, d => {
    const v = num(d.total ?? d.viewerCount);
    if (!isNaN(v)) { state.tiktok.viewers = v; pushState(); }
  });
  conn.on(WebcastEvent.LIKE, d => {
    const total = num(d.total ?? d.totalLikeCount);
    const n = num(d.count ?? d.likeCount) || 0;
    if (!isNaN(total) && total > 0) state.tiktok.likes = total; else state.tiktok.likes += n;
    if (n > 0 && d.user) addLikes(who(d), av(d), n);
    pushState();
  });
  conn.on(WebcastEvent.FOLLOW, d => pushEvent({ platform: 'tiktok', kind: 'follow', type: 'follow', user: who(d), avatar: av(d), text: 'te empezó a seguir' }));
  // superfans (la suscripción de TikTok). Esta versión de la librería ya no tiene «subscribe» (escuchaba algo que no existe):
  // llegan como superFanJoin (aviso en el chat) y/o subNotify. Un solo aviso por persona aunque lleguen los dos
  const yaFan = new Map();
  const superfan = (u, meses) => {
    const user = u && who({ user: u }); if (!user || user === '?') return;
    if (Date.now() - (yaFan.get(user) || 0) < 120000) return; yaFan.set(user, Date.now());
    pushEvent({ platform: 'tiktok', kind: 'gift', user, avatar: av({ user: u }), sub: 1, text: meses > 1 ? `se hizo superfan (${meses} meses)` : 'se hizo superfan', value: subValue() });
  };
  const userDeAviso = d => [...(d.content?.pieces || []), ...(d.commonBarrageContent?.pieces || [])].map(p => p.userValue?.user).find(Boolean) || d.user;
  conn.on(WebcastEvent.SUPER_FAN_JOIN, d => superfan(userDeAviso(d), 0));
  conn.on(WebcastEvent.SUB_NOTIFY, d => superfan(d.user, Number(d.subMonth) || 0));
  conn.on(WebcastEvent.STREAM_END, () => { state.tiktok.status = 'live terminado'; state.tiktok.viewers = null; state.tiktok.stream = null; pushState(); log('tiktok', 'El live terminó.'); retry(60); });
  conn.on(ControlEvent.DISCONNECTED, () => {
    if (tt !== conn) return;
    if (state.tiktok.status === 'en vivo') { state.tiktok.status = 'reconectando…'; pushState(); log('tiktok', 'Desconectado. Reintento en 10 s.'); retry(10); }
  });
  conn.on(ControlEvent.ERROR, e => console.error('[tiktok] error', e?.message || e));
}

// ================= KICK =================
// Chat en tiempo real vía el Pusher público que usa kick.com.
// Kick cambia la clave de vez en cuando: la pedimos a su API y, si falla, usamos la última conocida.
const KICK_PUSHER_FALLBACK = { app_key: '34bf7a0ff419a2a775b9', cluster: 'us2' };
async function kickPusherUrl(channelId) {
  let cred = KICK_PUSHER_FALLBACK;
  try {
    const r = await fetch(`https://web.kick.com/api/v1/realtime/${channelId ? `channels/${channelId}/chat/` : ''}connection`, {
      method: 'POST', headers: { ...KICK_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ client: { id: crypto.randomUUID(), type: 'web' }, capabilities: { accepted_providers: [{ provider: 'pusher' }] } }),
    });
    const c = (await r.json())?.data?.connections?.find(x => x.provider === 'pusher')?.credentials;
    if (c?.app_key && c?.cluster) cred = c;
  } catch {}
  return `wss://ws-${cred.cluster}.pusher.com/app/${cred.app_key}?protocol=7&client=js&version=8.4.0&flash=false`;
}
const KICK_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'application/json',
};
let kws = null, kickPoll = null, kickRetry = null, kickGen = 0;

async function kickChannelInfo(slug) {
  const r = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`, { headers: KICK_HEADERS });
  if (!r.ok) throw new Error(`kick.com respondió ${r.status}`);
  return r.json();
}

async function connectKick(slug, manualChatroomId) {
  const gen = ++kickGen;
  clearInterval(kickPoll); clearTimeout(kickRetry);
  if (kws) { try { kws.close(); } catch {} kws = null; }
  slug = (slug || '').trim().toLowerCase();
  Object.assign(state.kick, { user: slug, viewers: null, stream: null, status: slug ? 'conectando…' : 'desconectado' });
  pushState();
  if (!slug) return;

  // los ID de Kick no cambian: se guardan la primera vez que la API responde, por si luego kick.com la bloquea (403)
  const guardado = (config.kickIds || {})[slug] || {};
  let chatroomId = String(manualChatroomId || '').trim() || guardado.chat || null, channelId = guardado.canal || null, apiOk = false;
  try {
    const info = await kickChannelInfo(slug);
    chatroomId = info.chatroom?.id || chatroomId;
    channelId = info.id || channelId;
    apiOk = true;
    applyKickLive(info);
    if (info.chatroom?.id && (guardado.chat !== info.chatroom.id || guardado.canal !== info.id)) {
      config.kickIds = { ...(config.kickIds || {}), [slug]: { chat: info.chatroom.id, canal: info.id } }; saveConfig();
    }
  } catch (e) {
    log('kick', chatroomId
      ? `kick.com no deja leer los datos del canal (${e.message}). El chat funciona igual con el ID guardado; solo faltan los espectadores.`
      : `kick.com no deja leer los datos del canal (${e.message}). Pon el «ID del chat de Kick» en Inicio (abajo, en Conectar canales) y vuelve a conectar.`);
  }
  if (gen !== kickGen) return;
  if (!chatroomId) { state.kick.status = 'falta el ID del chat'; pushState(); return; }

  // espectadores: la API no los empuja, así que los pedimos cada 30 s
  if (apiOk) kickPoll = setInterval(async () => {
    try { applyKickLive(await kickChannelInfo(slug)); } catch {}
  }, 30000);
  // kick.com bloqueado (403): si hay una cuenta de Kick conectada en el bot, se pregunta a la API oficial si estás en directo.
  // Esa API no da el vídeo, así que se ve con el reproductor oficial de Kick (sin medidor de audio ni calidades)
  const oficial = async () => {
    const c = await CHATBOT.kickCanal(slug); if (!c || gen !== kickGen) return false;
    const vivo = !!c.stream?.is_live;
    state.kick.status = vivo ? 'en vivo' : 'no está en vivo';
    state.kick.viewers = vivo ? c.stream.viewer_count ?? null : null;
    state.kick.stream = vivo ? state.kick.stream || { liveId: 'oficial', hls: '', embed: `https://player.kick.com/${encodeURIComponent(slug)}?muted=true&autoplay=true`, qualities: [] } : null;
    pushState(); return true;
  };
  if (!apiOk && await oficial()) kickPoll = setInterval(oficial, 30000);

  const pusherUrl = await kickPusherUrl(channelId || chatroomId);
  if (gen !== kickGen) return;
  const ws = new WebSocket(pusherUrl);
  kws = ws;
  ws.on('open', () => {
    // Mismos canales que usa kick.com:
    //  chatrooms.X.v2 → chat y subs · chatroom_X → subs regaladas · chatrooms.X → hosts · channel_Y → Kicks
    const subs = [`chatrooms.${chatroomId}.v2`, `chatroom_${chatroomId}`, `chatrooms.${chatroomId}`];
    subs.push(`channel.${channelId || chatroomId}`, `channel_${channelId || chatroomId}`);
    subs.forEach(channel => ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { auth: '', channel } })));
    log('kick', `Conectado al chat de ${slug} (chatroom ${chatroomId})`);
    if (state.kick.status === 'conectando…') { state.kick.status = apiOk ? state.kick.status : 'chat conectado'; pushState(); }
  });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.event === 'pusher:ping') return ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
    if (m.event === 'pusher:error') return console.error('[kick] pusher error', JSON.stringify(m.data));
    let d = m.data; if (typeof d === 'string') { try { d = JSON.parse(d); } catch {} }
    handleKickEvent(m.event || '', d || {});
  });
  ws.on('close', () => {
    if (kws !== ws) return;
    log('kick', 'Chat desconectado. Reintento en 10 s.');
    kickRetry = setTimeout(() => connectKick(slug, chatroomId), 10000);
  });
  ws.on('error', e => console.error('[kick] ws error', e.message));
}

function applyKickLive(info) {
  fijarCuenta('kick', info.followers_count ?? info.followersCount);
  const live = info.livestream;
  state.kick.status = live?.is_live ? 'en vivo' : 'no está en vivo';
  state.kick.viewers = live?.is_live ? (live.viewer_count ?? live.viewers ?? null) : null;
  if (!live?.is_live) state.kick.stream = null;
  // mismo directo que antes: no tocamos nada (si cambiara la URL, el reproductor se reiniciaría cada 30 s)
  else if (state.kick.stream?.liveId !== live.id) kickStreamInfo(info).then(s => { state.kick.stream = s; pushState(); });
  pushState();
}

const seenGiftBatches = new Set();
function handleKickEvent(name, d) {
  const ev = name.split('\\').pop();
  switch (ev) {
    case 'ChatMessageEvent':
      if (d.type === 'celebration') // mensaje de resub ("lleva X meses")
        pushEvent({ platform: 'kick', kind: 'gift', user: d.sender?.username || '?', sub: 1, text: `renovó su sub (${d.metadata?.celebration?.total_months || '?'} meses)` });
      return pushEvent({ platform: 'kick', kind: 'chat', user: d.sender?.username || '?', color: d.sender?.identity?.color, text: d.content,
        mod: (d.sender?.identity?.badges || []).some(b => ['broadcaster', 'moderator'].includes(b.type)),
        rol: { sub: (d.sender?.identity?.badges || []).some(b => ['subscriber', 'founder', 'sub_gifter'].includes(b.type)),
          vip: (d.sender?.identity?.badges || []).some(b => ['vip', 'og'].includes(b.type)) } });
    case 'SubscriptionEvent':
      state.kick.subs += 1; pushState();
      return pushEvent({ platform: 'kick', kind: 'gift', user: d.username || '?', sub: 1, text: `se suscribió${d.months ? ` (${d.months} meses)` : ''}`, value: subValue() });
    case 'GiftedSubscriptionsEvent': {
      // los regalos grandes llegan en varios trozos con el mismo correlation_id: contamos una sola vez
      const corr = d.chunk_details?.correlation_id;
      if (corr) { if (seenGiftBatches.has(corr)) return; seenGiftBatches.add(corr); }
      const n = d.gifted_total || d.gifted_usernames?.length || 1;
      state.kick.subs += n; pushState();
      return pushEvent({ platform: 'kick', kind: 'gift', user: d.gifter_username || '?', sub: n, regaladas: true, text: `regaló ${n} sub${n > 1 ? 's' : ''}`, value: n * subValue() });
    }
    case 'KicksGifted': {
      const amt = d.gift?.amount || 0;
      state.kick.kicks += amt; pushState();
      return pushEvent({ platform: 'kick', kind: 'gift', user: d.sender?.username || '?', regalo: d.gift?.name || '', text: `envió ${d.gift?.name || 'Kicks'}${d.message ? `: “${d.message}”` : ''}`, amount: amt ? `${amt} KICKS` : '', value: amt });
    }
    case 'StreamHostedEvent':
    case 'StreamHostEvent':
      return pushEvent({ platform: 'kick', kind: 'follow', type: 'host', viewers: d.number_viewers || 0, user: d.host_username || d.user?.username || '?', text: `te hostea con ${d.number_viewers || 0} espectadores` });
    case 'StreamerIsLive': state.kick.status = 'en vivo'; pushState(); return log('kick', '¡Empezó el directo!');
    case 'StopStreamBroadcast': state.kick.status = 'live terminado'; state.kick.viewers = null; pushState(); return log('kick', 'El directo terminó.');
    case 'FollowersUpdated': // alguien sigue (o deja de seguir) el canal
      if (d.followed === false || !d.username) return; // Kick no siempre manda el nombre
      return pushEvent({ platform: 'kick', kind: 'follow', type: 'follow', user: d.username, text: 'te empezó a seguir' });
    case 'RewardRedeemedEvent': // canje de puntos del canal
      return pushEvent({ platform: 'kick', kind: 'follow', type: 'reward', reward: d.reward_title || 'recompensa', note: d.user_input || '', user: d.username || '?', text: `canjeó «${d.reward_title || 'recompensa'}»${d.user_input ? `: ${d.user_input}` : ''}` });
    default:
      // eventos internos de Kick que no hace falta mostrar (las subs ya llegan por SubscriptionEvent)
      if (ev.startsWith('pusher') || /^(UserBanned|UserUnbanned|MessageDeleted|PinnedMessage\w+|ChannelSubscription|NewSubscriberUpdated|NewActivityFeed|ChatMessageSent|KicksLeaderboardUpdated|GiftsLeaderboardUpdated|KicksGiftedDeleted|ChatroomUpdated|ChatroomClear|LivestreamUpdated|Poll\w+)Event$|^(KicksLeaderboardUpdated|GiftsLeaderboardUpdated|KicksGiftedDeleted)$/.test(ev)) return;
      // cualquier otro evento nuevo queda en la consola, para poder añadirlo si Kick cambia algo
      console.log('[kick] evento no reconocido', ev, JSON.stringify(d).slice(0, 300));
  }
}

// ---------- arranque ----------
// Con --open se abre el panel en una ventana propia (modo app de Edge/Chrome), como un programa más.
function openWindow() {
  if (!process.argv.includes('--open')) return;
  const { spawn } = require('child_process');
  const url = `http://localhost:${PORT}`;
  // modo ligero: un perfil propio sin extensiones ni sincronización (gasta la mitad de RAM que con tu perfil normal)
  const perfil = path.join(__dirname, 'perfil-ventana');
  const args = [`--app=${url}`, '--window-size=1100,750', '--window-position=60,40', `--user-data-dir=${perfil}`,
    '--disable-extensions', '--no-first-run', '--no-default-browser-check', '--disable-sync',
    '--disable-background-networking', '--disable-component-update', '--disable-features=Translate,MediaRouter,OptimizationHints'];
  const tryRun = (exe, next) => {
    const p = spawn(exe, args, { detached: true, stdio: 'ignore', shell: false });
    p.on('error', next); p.unref();
  };
  const pf = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', pf64 = process.env.ProgramFiles || 'C:\\Program Files';
  const candidates = [
    `${pf}\\Microsoft\\Edge\\Application\\msedge.exe`, `${pf64}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${pf64}\\Google\\Chrome\\Application\\chrome.exe`, `${pf}\\Google\\Chrome\\Application\\chrome.exe`,
  ].filter(f => fs.existsSync(f));
  const run = i => i < candidates.length ? tryRun(candidates[i], () => run(i + 1))
    : spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
  run(0);
}

wss.on('error', () => {}); // el error de puerto ocupado ya lo gestiona server
server.on('error', e => {
  if (e.code === 'EADDRINUSE') { // ya estaba abierto: solo mostramos la ventana
    console.log('El panel ya estaba en marcha; abro la ventana.');
    openWindow(); setTimeout(() => process.exit(0), 1500);
  } else throw e;
});
server.listen(PORT, () => {
  console.log(`\n  Panel multistream listo:  http://localhost:${PORT}`);
  const lan = lanUrl();
  if (lan) console.log(`  En el móvil (misma WiFi):  ${lan}`);
  console.log('  (Deja esta ventana abierta mientras estés en directo; ciérrala para apagar el panel.)\n');
  openWindow();
  if (config.tiktok) connectTikTok(config.tiktok);
  if (config.kick) connectKick(config.kick, config.kickChatroomId);
  if (config.twitch) TWITCH.conectar(config.twitch);
  if (config.youtube) YOUTUBE.conectar(config.youtube, config.youtubeKey);
});

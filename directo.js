// ---------- Herramientas del directo ----------
// · Pantallas: «Empezando pronto», «Vuelvo enseguida» y «Fin del directo», a pantalla completa en el overlay «Todo en uno».
// · Cola de partidas con viewers: el chat se apunta con !unirme y tú vas sacando grupos.
// · Resumen del directo: picos de espectadores, mensajes, seguidores, subs y quién más donó (se guarda en resumen.json).
// · Botonera: efectos y sonidos que se lanzan desde el móvil o la app.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const PLATS = ['tiktok', 'kick', 'twitch', 'youtube'];

module.exports = function directo({ app, state, config, saveConfig, broadcast, log, DATA_DIR, PORT }) {
  const ahora = () => Date.now();
  const clave = e => e.platform + ':' + String(e.user || '').toLowerCase();
  const porPlat = v => Object.fromEntries(PLATS.map(p => [p, v]));

  // ======================= PANTALLAS =======================
  const TEXTOS = {
    empezando: { titulo: 'Empezamos en un momento', sub: 'Ve poniéndote cómodo y saluda en el chat 👋', minutos: 5 },
    pausa: { titulo: 'Vuelvo enseguida', sub: 'No te vayas, ¡ahora seguimos!', minutos: 5 },
    fin: { titulo: '¡Gracias por ver el directo!', sub: 'Nos vemos en el próximo 💜', minutos: 0 },
  };
  config.pantallas = Object.fromEntries(Object.entries(TEXTOS).map(([k, v]) => [k, { ...v, ...((config.pantallas || {})[k] || {}) }]));
  let pantalla = null;
  const pubPantalla = () => pantalla && { ...pantalla };
  // cómo se ven las pantallas (Overlays → Pantallas de tu directo → Personalizar): fondo, letra, colores y qué sale
  const ESTILO_PANT = { fondo: 'animado', color: '#0b0c11', archivo: '', oscuro: 0.35, desenfoque: 0, colores: 'tema', c1: '#7c5cff', c2: '#ff4d8d', fuente: '', fuentet: '', chat: true, meta: true, redes: true, reloj: true };
  const hexOk = v => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : null;
  function limpiarEstiloPant(b) {
    const e = { ...ESTILO_PANT, ...(config.pantallaEstilo || {}) };
    if (['animado', 'color', 'imagen'].includes(b.fondo)) e.fondo = b.fondo;
    if (['tema', 'propios'].includes(b.colores)) e.colores = b.colores;
    for (const k of ['color', 'c1', 'c2']) if (k in b && hexOk(b[k])) e[k] = b[k];
    if ('archivo' in b) e.archivo = /^[^/\\<>"]{1,120}$/.test(String(b.archivo || '')) ? String(b.archivo) : '';
    for (const k of ['fuente', 'fuentet']) if (k in b) e[k] = /^(p:)?[\w.\- ]{0,80}$/.test(String(b[k] || '')) ? String(b[k] || '') : '';
    if ('oscuro' in b) e.oscuro = Math.max(0, Math.min(0.85, Number(b.oscuro) || 0));
    if ('desenfoque' in b) e.desenfoque = Math.max(0, Math.min(20, Number(b.desenfoque) || 0));
    for (const k of ['chat', 'meta', 'redes', 'reloj']) if (k in b) e[k] = !!b[k];
    return e;
  }
  const estiloPant = () => ({ ...ESTILO_PANT, ...(config.pantallaEstilo || {}) });
  app.post('/api/pantalla/estilo', (req, res) => {
    config.pantallaEstilo = limpiarEstiloPant(req.body || {}); saveConfig();
    broadcast({ type: 'pantallaEstilo', estilo: config.pantallaEstilo });
    res.json({ ok: true, estilo: config.pantallaEstilo });
  });
  // tus redes (Overlays → Redes sociales), en el orden de esa lista: las pantallas de los paquetes las enseñan solas
  const REDES_K = ['tiktok', 'kick', 'instagram', 'youtube', 'x', 'discord', 'twitch', 'facebook'];
  const redesDe = () => { const c = config.overlayUI?.controls || {}; return REDES_K.map(k => [k, String(c['redes:' + k] || '').trim().slice(0, 60)]).filter(([, v]) => v); };
  app.get('/api/pantalla', (req, res) => res.json({ redes: redesDe(), pantalla: pubPantalla(), textos: config.pantallas, escena: config.pantallaEscena || '', escenaEn: config.pantallaEscenaEn || 'hv', estilo: estiloPant() }));
  // diseño de las pantallas: '' = el normal (con tu tema) · o una escena instalada (un paquete hecho para ti)
  // en: 'hv' = en horizontal y en vertical · 'h' = solo horizontal (Kick / OBS) · 'v' = solo vertical (TikTok): en el otro sale el diseño normal
  function ponerEscena(id, en) {
    config.pantallaEscena = /^[a-z0-9][a-z0-9-]{1,40}$/.test(String(id || '')) ? String(id) : '';
    config.pantallaEscenaEn = ['h', 'v'].includes(en) ? en : 'hv';
    saveConfig(); broadcast({ type: 'pantallaEscena', escena: config.pantallaEscena, en: config.pantallaEscenaEn });
    return config.pantallaEscena;
  }
  app.post('/api/pantalla/escena', (req, res) => res.json({ ok: true, escena: ponerEscena(req.body?.id, req.body?.en), en: config.pantallaEscenaEn }));
  app.post('/api/pantalla', (req, res) => {
    const b = req.body || {}, modo = b.modo;
    if (!TEXTOS[modo]) return res.status(400).json({ error: 'Pantalla desconocida' });
    const t = config.pantallas[modo];
    // lo que se escribe en la app se queda guardado para la próxima vez
    if (typeof b.titulo === 'string') t.titulo = b.titulo.trim().slice(0, 80) || TEXTOS[modo].titulo;
    if (typeof b.sub === 'string') t.sub = b.sub.trim().slice(0, 140);
    if (b.minutos !== undefined) t.minutos = Math.max(0, Math.min(180, Number(b.minutos) || 0));
    saveConfig();
    pantalla = { id: crypto.randomUUID().slice(0, 8), modo, titulo: t.titulo, sub: t.sub, fin: t.minutos ? ahora() + t.minutos * 60000 : null, desde: ahora() };
    broadcast({ type: 'pantalla', pantalla: pubPantalla() });
    res.json({ ok: true, pantalla: pubPantalla() });
  });
  // sumar o quitar minutos a la cuenta atrás sin cambiar de pantalla
  app.post('/api/pantalla/tiempo', (req, res) => {
    if (!pantalla) return res.status(400).json({ error: 'No hay ninguna pantalla puesta' });
    const m = Number(req.body?.minutos) || 0;
    pantalla.fin = Math.max(ahora(), (pantalla.fin || ahora()) + m * 60000);
    broadcast({ type: 'pantalla', pantalla: pubPantalla() }); res.json({ ok: true, pantalla: pubPantalla() });
  });
  app.post('/api/pantalla/quitar', (req, res) => { pantalla = null; broadcast({ type: 'pantalla', pantalla: null }); res.json({ ok: true }); });

  // ======================= COLA DE PARTIDAS =======================
  config.cola = { comando: '!unirme', grupo: 3, unaVez: false, ...(config.cola || {}) };
  const cola = { abierta: false, lista: [], jugando: [], jugaron: [] };
  const pubCola = () => ({ abierta: cola.abierta, comando: config.cola.comando, grupo: config.cola.grupo, unaVez: config.cola.unaVez,
    lista: cola.lista, jugando: cola.jugando, total: cola.lista.length, jugaron: cola.jugaron.length });
  let tCola = null;
  const avisarCola = () => { if (tCola) return; tCola = setTimeout(() => { tCola = null; broadcast({ type: 'cola', cola: pubCola() }); }, 250); };
  function colaChat(e) {
    const t = String(e.text || '').trim().toLowerCase(), k = clave(e);
    if (cola.abierta && (t === config.cola.comando || t.startsWith(config.cola.comando + ' '))) {
      if (cola.lista.some(x => x.k === k) || cola.jugando.some(x => x.k === k)) return;
      if (config.cola.unaVez && cola.jugaron.includes(k)) return;
      cola.lista.push({ k, user: e.user, platform: e.platform, avatar: e.avatar || '', desde: ahora() });
      avisarCola();
    } else if (t === '!salir') {
      const n = cola.lista.length; cola.lista = cola.lista.filter(x => x.k !== k);
      if (cola.lista.length !== n) avisarCola();
    }
  }
  app.get('/api/cola', (req, res) => res.json(pubCola()));
  app.post('/api/cola/ajustes', (req, res) => {
    const b = req.body || {};
    if (typeof b.comando === 'string') { const c = b.comando.trim().toLowerCase().split(/\s+/)[0].slice(0, 20); if (c) config.cola.comando = c.startsWith('!') ? c : '!' + c; }
    if (b.grupo !== undefined) config.cola.grupo = Math.max(1, Math.min(10, Number(b.grupo) || 1));
    if (b.unaVez !== undefined) config.cola.unaVez = !!b.unaVez;
    saveConfig(); avisarCola(); res.json({ ok: true, cola: pubCola() });
  });
  app.post('/api/cola/abrir', (req, res) => {
    cola.abierta = req.body?.abierta !== false;
    if (cola.abierta) log('system', `Cola de partidas abierta: escribe ${config.cola.comando} para jugar conmigo (y !salir para salirte)`);
    avisarCola(); res.json({ ok: true, cola: pubCola() });
  });
  // los que estaban jugando dejan su sitio a los siguientes del grupo
  app.post('/api/cola/siguiente', (req, res) => {
    const n = Math.max(1, Math.min(10, Number(req.body?.n) || config.cola.grupo));
    cola.jugaron.push(...cola.jugando.map(x => x.k));
    cola.jugando = cola.lista.splice(0, n);
    if (cola.jugando.length) log('system', `🎮 Ahora juegan: ${cola.jugando.map(x => x.user).join(', ')}`);
    avisarCola(); res.json({ ok: true, cola: pubCola() });
  });
  app.post('/api/cola/quitar', (req, res) => {
    const k = req.body?.k;
    cola.lista = cola.lista.filter(x => x.k !== k); cola.jugando = cola.jugando.filter(x => x.k !== k);
    avisarCola(); res.json({ ok: true, cola: pubCola() });
  });
  // subir a alguien al principio (por ejemplo, a un sub)
  app.post('/api/cola/primero', (req, res) => {
    const i = cola.lista.findIndex(x => x.k === req.body?.k);
    if (i > 0) cola.lista.unshift(...cola.lista.splice(i, 1));
    avisarCola(); res.json({ ok: true, cola: pubCola() });
  });
  app.post('/api/cola/vaciar', (req, res) => {
    cola.lista = []; cola.jugando = []; if (req.body?.todo) cola.jugaron = [];
    avisarCola(); res.json({ ok: true, cola: pubCola() });
  });

  // «Probar con chat de mentira»: gente inventada se apunta poco a poco
  app.post('/api/cola/simular', (req, res) => {
    if (!cola.abierta) return res.status(400).json({ error: 'Primero abre la cola' });
    ['valen.gg', 'NicoPlays', 'xSofii', 'lu_ma', 'Leo_Fps', 'camii', 'ElTioRata', 'mafe_23', 'Juanito', 'PacoGamer'].forEach((u, i) =>
      setTimeout(() => colaChat({ user: u + ' (prueba)', platform: PLATS[i % 4], text: config.cola.comando }), 200 + i * 300));
    res.json({ ok: true });
  });

  // ======================= RESUMEN DEL DIRECTO =======================
  const RES_FILE = path.join(DATA_DIR, 'resumen.json'), HIST_FILE = path.join(DATA_DIR, 'resumen-historial.json');
  const nuevo = () => ({ id: crypto.randomUUID().slice(0, 8), inicio: ahora(), ultimo: ahora(), picos: porPlat(0), picoTotal: 0,
    mensajes: porPlat(0), seguidores: porPlat(0), subs: porPlat(0), regalos: porPlat(0), puntos: porPlat(0), raids: [],
    donadores: {}, habladores: {} });
  let res_ = null;
  try { res_ = JSON.parse(fs.readFileSync(RES_FILE, 'utf8')); } catch {}
  function archivar() {
    if (!res_ || !(res_.picoTotal || Object.values(res_.mensajes).some(Boolean))) return; // vacío: no se guarda
    let h = []; try { h = JSON.parse(fs.readFileSync(HIST_FILE, 'utf8')); } catch {}
    h.unshift(pubResumen()); try { fs.writeFileSync(HIST_FILE, JSON.stringify(h.slice(0, 30), null, 1)); } catch {}
  }
  const top = (obj, campo, n) => Object.values(obj).sort((a, b) => b[campo] - a[campo]).slice(0, n);
  // si el último directo terminó hace más de 4 horas, al abrir la app empieza uno nuevo
  if (!res_ || ahora() - (res_.ultimo || 0) > 4 * 3600e3) { archivar(); res_ = nuevo(); }
  let tGuardar = null;
  const guardar = () => { clearTimeout(tGuardar); tGuardar = setTimeout(() => { try { fs.writeFileSync(RES_FILE, JSON.stringify(res_)); } catch {} }, 3000); };
  function pubResumen() {
    const r = res_, suma = o => Object.values(o).reduce((a, b) => a + b, 0);
    return { id: r.id, inicio: r.inicio, ultimo: r.ultimo, duracion: r.ultimo - r.inicio, picos: r.picos, picoTotal: r.picoTotal,
      mensajes: r.mensajes, totalMensajes: suma(r.mensajes), seguidores: r.seguidores, totalSeguidores: suma(r.seguidores),
      subs: r.subs, totalSubs: suma(r.subs), regalos: r.regalos, totalRegalos: suma(r.regalos), puntos: r.puntos, totalPuntos: suma(r.puntos),
      raids: r.raids.slice(-10), gente: Object.keys(r.habladores).length,
      topDonadores: top(r.donadores, 'puntos', 5), topChat: top(r.habladores, 'n', 5) };
  }
  // espectadores: se mira cada 15 s cuántos hay y se guarda el máximo
  setInterval(() => {
    let total = 0, cambia = false;
    for (const p of PLATS) {
      const v = Number(state[p]?.viewers) || 0; total += v;
      if (v > res_.picos[p]) { res_.picos[p] = v; cambia = true; }
    }
    if (total > res_.picoTotal) { res_.picoTotal = total; cambia = true; }
    if (total > 0) { res_.ultimo = ahora(); cambia = true; }
    if (cambia) guardar();
  }, 15000);
  function resumenEvento(e) {
    if (!PLATS.includes(e.platform) || / [(]prueba[)]$/.test(e.user || '')) return; // lo simulado no cuenta
    const p = e.platform;
    if (e.kind === 'chat' && e.user) {
      res_.mensajes[p]++;
      const k = clave(e), h = res_.habladores[k] ||= { user: e.user, platform: p, avatar: '', n: 0 };
      h.n++; if (e.avatar) h.avatar = e.avatar;
    } else if (e.kind === 'follow' && e.type === 'host') res_.raids.push({ user: e.user, platform: p, viewers: Number(e.viewers) || 0, time: ahora() });
    else if (e.kind === 'follow') res_.seguidores[p]++;
    else if (e.kind === 'gift') {
      if (e.sub) res_.subs[p] += Number(e.sub) || 1; else res_.regalos[p] += Number(e.cantidad) || 1;
      const v = Number(e.value) || 0;
      if (v > 0 && e.user) {
        res_.puntos[p] += v;
        const k = clave(e), d = res_.donadores[k] ||= { user: e.user, platform: p, avatar: '', puntos: 0 };
        d.puntos += v; if (e.avatar) d.avatar = e.avatar;
      }
    } else return;
    res_.ultimo = ahora(); guardar();
  }
  app.get('/api/resumen', (req, res) => res.json(pubResumen()));
  app.get('/api/resumen/historial', (req, res) => { try { res.json(JSON.parse(fs.readFileSync(HIST_FILE, 'utf8'))); } catch { res.json([]); } });
  app.post('/api/resumen/nuevo', (req, res) => { archivar(); res_ = nuevo(); guardar(); res.json({ ok: true, resumen: pubResumen() }); });

  // ======================= BOTONERA =======================
  // Cada botón es tuyo: nombre, emoji, color y una o varias acciones a la vez
  // (efecto + sonido + imagen + texto en grande + pantalla + cola + encuesta/sorteo + lector). Se guarda en botonera.json.
  const LISTA_EF = require('./public/overlay/efectos-lista.js'), EFECTOS = LISTA_EF.ids;
  const OPC = {
    pantalla: ['empezando', 'pausa', 'fin', 'quitar', '+1', '+5'],
    cola: ['alternar', 'abrir', 'cerrar', 'siguiente', 'vaciar'],
    encuesta: ['cerrar', 'quitar'],
    sorteo: ['cerrar', 'sortear', 'quitar'],
    lector: ['saltar', 'silenciar'],
  };
  const B = (grupo, emoji, nombre, extra) => ({ grupo, emoji, nombre, ...extra });
  const DE_SERIE = [
    B('Pantallas', '⏳', 'Empezando pronto', { pantalla: 'empezando' }), B('Pantallas', '☕', 'Vuelvo enseguida', { pantalla: 'pausa' }),
    B('Pantallas', '👋', 'Fin del directo', { pantalla: 'fin' }), B('Pantallas', '✕', 'Quitar pantalla', { pantalla: 'quitar', color: '#f87171' }),
    B('Pantallas', '＋', '1 minuto', { pantalla: '+1' }), B('Pantallas', '＋', '5 minutos', { pantalla: '+5' }),
    B('Efectos', '🎊', 'Confeti', { efecto: 'confeti', sonido: 'fanfarria' }), B('Efectos', '❄️', 'Nieve', { efecto: 'nieve', sonido: 'cascabeles' }),
    B('Efectos', '💖', 'Corazones', { efecto: 'corazones', sonido: 'corazon' }), B('Efectos', '⭐', 'Estrellas', { efecto: 'estrellas', sonido: 'estrella' }),
    B('Efectos', '😱', 'Susto', { efecto: 'susto', sonido: 'susto' }), B('Efectos', '📳', 'Temblor', { efecto: 'temblor' }),
    B('Sonidos', '🎺', 'Fanfarria', { sonido: 'fanfarria' }), B('Sonidos', '🪙', 'Moneda', { sonido: 'moneda' }), B('Sonidos', '👾', 'Arcade', { sonido: 'arcade' }),
    B('Sonidos', '👻', 'Fantasma', { sonido: 'fantasma' }), B('Sonidos', '💓', 'Latido', { sonido: 'latido' }), B('Sonidos', '🔔', 'Cascabeles', { sonido: 'cascabeles' }),
    B('Partidas con viewers', '🎮', 'Abrir / cerrar cola', { cola: 'alternar' }), B('Partidas con viewers', '▶', 'Siguientes', { cola: 'siguiente', color: '#f5c451' }),
    B('Encuesta y sorteo', '⏹', 'Cerrar encuesta', { encuesta: 'cerrar' }), B('Encuesta y sorteo', '✕', 'Quitar encuesta', { encuesta: 'quitar' }),
    B('Encuesta y sorteo', '🎲', 'Sortear', { sorteo: 'sortear', color: '#f5c451' }), B('Encuesta y sorteo', '✕', 'Quitar sorteo', { sorteo: 'quitar' }),
    B('Lector de chat', '⏭', 'Saltar mensaje', { lector: 'saltar' }), B('Lector de chat', '🔇', 'Silenciar / activar', { lector: 'silenciar' }),
  ];
  const cajaOK = c => { const o = {}; for (const f of ['h', 'v']) { const x = c?.[f]; if (!x) continue; const n = k => Math.max(0, Math.min(100, Math.round((Number(x[k]) || 0) * 10) / 10));
    const w = Math.max(4, n('w')), h = Math.max(4, n('h')); o[f] = { x: Math.min(n('x'), 100 - w), y: Math.min(n('y'), 100 - h), w, h };
    if (x.fit === 'cover') Object.assign(o[f], { fit: 'cover', px: Math.round(n('px')), py: Math.round(n('py')) }); } return Object.keys(o).length ? o : null; };
  const limpiar = b => {
    const t = (v, n) => String(v ?? '').trim().slice(0, n);
    const o = { id: typeof b.id === 'string' && /^[\w-]{4,20}$/.test(b.id) ? b.id : crypto.randomUUID().slice(0, 8), emoji: t(b.emoji, 8) || '⭐', nombre: t(b.nombre, 30) || 'Botón',
      grupo: t(b.grupo, 30) || 'Mis botones', color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : '', oculto: !!b.oculto,
      efecto: EFECTOS.includes(b.efecto) ? b.efecto : '', sonido: t(b.sonido, 90), volumen: Math.max(0, Math.min(1, Number(b.volumen ?? .7))),
      imagen: /^[\w.\-]{1,90}$/.test(b.imagen || '') ? b.imagen : '', texto: t(b.texto, 120), segundos: Math.max(1, Math.min(30, Number(b.segundos) || 6)),
      tamano: Math.max(10, Math.min(100, Math.round(Number(b.tamano) || 50))), tamanoV: Math.max(10, Math.min(100, Math.round(Number(b.tamanoV) || 60))),
      caja: cajaOK(b.caja), fx: LISTA_EF.limpiarFx(b.fx),
      posicion: ['centro','arriba','abajo','izquierda','derecha','arriba-izq','arriba-der','abajo-izq','abajo-der'].includes(b.posicion) ? b.posicion : 'centro' };
    for (const [k, v] of Object.entries(OPC)) o[k] = v.includes(b[k]) ? b[k] : '';
    o.escena = /^[\w-]{3,20}$/.test(b.escena || '') ? b.escena : ''; // una de tus escenas de Overlays (y su escena de OBS)
    return o;
  };
  const BOT_FILE = path.join(DATA_DIR, 'botonera.json');
  let botones; try { botones = JSON.parse(fs.readFileSync(BOT_FILE, 'utf8')).map(limpiar); } catch { botones = DE_SERIE.map(limpiar); }
  const guardarBotones = () => { try { fs.writeFileSync(BOT_FILE, JSON.stringify(botones, null, 1)); } catch {} broadcast({ type: 'botonera', botones }); };
  app.get('/api/botonera', (req, res) => res.json({ botones, efectos: EFECTOS }));
  app.post('/api/botonera', (req, res) => {
    if (!Array.isArray(req.body?.botones)) return res.status(400).json({ error: 'Faltan los botones' });
    botones = req.body.botones.slice(0, 80).map(limpiar); guardarBotones(); res.json({ ok: true, botones });
  });
  app.post('/api/botonera/restaurar', (req, res) => { botones = DE_SERIE.map(limpiar); guardarBotones(); res.json({ ok: true, botones }); });

  // las acciones de pantalla, cola, encuesta… usan las mismas rutas que los botones de la app
  const yo = (u, body) => fetch(`http://127.0.0.1:${PORT}${u}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json()).catch(e => ({ error: e.message }));
  async function pulsar(b) {
    const hechos = [];
    // lo que se ve y se oye en el directo (overlay de efectos)
    if (b.efecto || b.sonido || b.imagen || b.texto) {
      broadcast({ type: 'boton', efecto: b.efecto || 'ninguno', sonido: b.sonido, volumen: b.volumen, texto: b.texto, segundos: b.segundos, tamano: b.tamano, tamanoV: b.tamanoV, posicion: b.posicion, caja: b.caja, fx: b.fx,
        imagen: b.imagen ? '/recompensas/img/' + encodeURIComponent(b.imagen) : '' });
      hechos.push('efecto');
    }
    if (b.escena) hechos.push(await yo('/api/escenas/poner', { id: b.escena }));
    if (b.pantalla === 'quitar') hechos.push(await yo('/api/pantalla/quitar'));
    else if (b.pantalla === '+1' || b.pantalla === '+5') hechos.push(await yo('/api/pantalla/tiempo', { minutos: Number(b.pantalla.slice(1)) }));
    else if (b.pantalla) hechos.push(await yo('/api/pantalla', { modo: b.pantalla }));
    if (b.cola === 'alternar') hechos.push(await yo('/api/cola/abrir', { abierta: !cola.abierta }));
    else if (b.cola === 'abrir' || b.cola === 'cerrar') hechos.push(await yo('/api/cola/abrir', { abierta: b.cola === 'abrir' }));
    else if (b.cola) hechos.push(await yo('/api/cola/' + b.cola));
    if (b.encuesta) hechos.push(await yo('/api/encuesta/' + b.encuesta));
    if (b.sorteo) hechos.push(await yo('/api/sorteo/' + b.sorteo));
    if (b.lector) hechos.push(await yo('/api/lector/' + b.lector));
    const error = hechos.find(h => h && h.error)?.error;
    return error ? { error } : hechos.length ? { ok: true } : { error: 'Este botón no hace nada todavía: edítalo en la app' };
  }
  // por id (botonera) o el botón entero (▶ Probar en el editor, aunque no esté guardado)
  app.post('/api/botonera/pulsar', async (req, res) => {
    const b = req.body?.boton ? limpiar(req.body.boton) : botones.find(x => x.id === req.body?.id);
    if (!b) return res.status(404).json({ error: 'Ese botón ya no existe' });
    res.json(await pulsar(b));
  });
  // compatibilidad: efecto o sonido suelto
  app.post('/api/boton', async (req, res) => {
    const b = limpiar({ efecto: req.body?.efecto, sonido: req.body?.sonido, volumen: req.body?.volumen });
    if (!b.efecto && !b.sonido) return res.status(400).json({ error: 'Nada que lanzar' });
    res.json(await pulsar(b));
  });

  return {
    evento(e) { if (e.kind === 'chat') colaChat(e); resumenEvento(e); },
    estado: () => ({ pantalla: pubPantalla(), cola: pubCola() }),
    ponerEscena,
  };
};

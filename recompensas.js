// ---------- Recompensas: un sonido, una imagen y un efecto propios para cada regalo, sub o canje ----------
// Ejemplos: «Dona de TikTok → sonido de risa» · «100 Kicks o más → fanfarria + confeti» · «Canje “Susto” → susto a pantalla completa».
// Especiales de temporada (Halloween, Navidad…): las reglas de la temporada encendida van primero.
// Al llegar un evento se busca su regla y se pega al evento (event.regla); los overlays «alertas» y «efectos» la usan.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TIPOS = ['regalo', 'kicks', 'bits', 'superchat', 'sub', 'subsregaladas', 'canje', 'follow', 'host'];
const LISTA_EF = require('./public/overlay/efectos-lista.js');
const EFECTOS = ['ninguno', ...LISTA_EF.ids];
const TEMPORADAS = { halloween: '🎃 Halloween', navidad: '🎄 Navidad', sanvalentin: '💘 San Valentín', aniversario: '🎂 Aniversario', especial: '⭐ Especial' };
const IMG_EXT = /\.(png|jpe?g|gif|webp)$/i;
const nombreLibre = require('./nombre-libre');
const MEDIA_EXT = /\.(png|jpe?g|gif|webp|webm|mp4)$/i; // también vídeos, para los overlays de imagen (WebM puede ir sin fondo)
// TikTok no da su lista de regalos gratis: estos son los más comunes (nombre en inglés, que es como llegan, y en español).
// El dibujo real y el precio exacto se guardan solos la primera vez que alguien te manda cada regalo.
const TT_BASE = [
  ['Rose', 'Rosa', 1, '🌹'], ['TikTok', 'TikTok', 1, '🎵'], ['GG', 'GG', 1, '🎮'], ['Ice Cream Cone', 'Helado', 1, '🍦'], ['Heart Me', 'Quiéreme', 1, '💗'],
  ['Finger Heart', 'Corazón con los dedos', 5, '🫰'], ['Doughnut', 'Dona', 30, '🍩'], ['Hand Heart', 'Corazón con las manos', 100, '🫶'],
  ['Corgi', 'Corgi', 299, '🐶'], ['Money Gun', 'Pistola de dinero', 500, '💸'], ['Galaxy', 'Galaxia', 1000, '🌌'], ['Lion', 'León', 29999, '🦁'], ['TikTok Universe', 'Universo', 44999, '🪐'],
].map(([nombre, es, monedas, emoji]) => ({ nombre, es, monedas, emoji }));

module.exports = function recompensas({ app, express, broadcast, DATA_DIR, pushEvent }) {
  const FILE = path.join(DATA_DIR, 'recompensas.json');
  const IMG = path.join(DATA_DIR, 'recompensas'); fs.mkdirSync(IMG, { recursive: true });
  const REGALOS_TT = path.join(DATA_DIR, 'regalos-tiktok.json');

  let cfg = { especial: '', reglas: [], vistos: [] };
  try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/^﻿/, '')) }; } catch {}
  const guardar = () => fs.writeFileSync(FILE, JSON.stringify(cfg, null, 2));

  const norm = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const num = v => Math.max(0, Number(v) || 0);

  // qué es un evento, en términos de reglas
  function clasificar(e) {
    if (e.kind === 'gift') {
      if (e.sub && e.regaladas) return { tipo: 'subsregaladas', n: e.sub };
      if (e.sub || /suscri|renov/i.test(e.text || '')) return { tipo: 'sub', n: 1 };
      if (e.platform === 'twitch') return { tipo: 'bits', n: e.value || 0 };
      if (e.platform === 'youtube') return { tipo: 'superchat', n: Math.round((e.value || 0) / 100) }; // en dólares
      if (e.platform === 'kick') return { tipo: 'kicks', nombre: e.regalo || '', n: e.value || 0 };
      return { tipo: 'regalo', nombre: e.regalo || '', n: e.value || 0, unidad: e.cantidad ? Math.round((e.value || 0) / e.cantidad) : 0 };
    }
    if (e.kind === 'follow' && e.type === 'reward') return { tipo: 'canje', nombre: e.reward || '' };
    if (e.kind === 'follow' && e.type === 'host') return { tipo: 'host', n: e.viewers || 0 };
    if (e.kind === 'follow' && e.type === 'follow') return { tipo: 'follow' };
    return null;
  }
  function encaja(r, c, e) {
    if (!r.on || r.tipo !== c.tipo) return false;
    if (r.temporada && r.temporada !== cfg.especial) return false;
    if (r.plataforma && r.plataforma !== 'ambas' && r.plataforma !== e.platform) return false;
    if (r.nombre && (c.tipo === 'regalo' || c.tipo === 'kicks' || c.tipo === 'canje')) {
      const b = norm(c.nombre); // vale el nombre en inglés o en español (TikTok los manda según el idioma)
      if (!b || ![r.nombre, ...(r.alias || [])].map(norm).filter(Boolean).some(a => b === a || b.includes(a))) return false;
    }
    if (r.min && (c.n || 0) < r.min) return false;
    return true;
  }
  // la más concreta gana: primero la de la temporada, luego la que pide un nombre, luego la de mínimo más alto
  const peso = r => (r.temporada ? 1e9 : 0) + (r.nombre ? 1e8 : 0) + Math.min(r.min || 0, 9e7);
  function buscar(e) {
    const c = clasificar(e); if (!c) return null;
    return cfg.reglas.filter(r => encaja(r, c, e)).sort((a, b) => peso(b) - peso(a))[0] || null;
  }

  // lo que va pegado al evento (solo lo que necesitan los overlays)
  const cajaOK = c => { const o = {}; for (const f of ['h', 'v']) { const x = c?.[f]; if (!x) continue; const n = k => Math.max(0, Math.min(100, Math.round((Number(x[k]) || 0) * 10) / 10));
    const w = Math.max(4, n('w')), h = Math.max(4, n('h')); o[f] = { x: Math.min(n('x'), 100 - w), y: Math.min(n('y'), 100 - h), w, h };
    if (x.fit === 'cover') Object.assign(o[f], { fit: 'cover', px: Math.round(n('px')), py: Math.round(n('py')) }); } return Object.keys(o).length ? o : null; };
  const paraOverlay = r => ({ id: r.id, nombre: r.nombre || '', sonido: r.sonido || '', volumen: r.volumen ?? 0.7, imagen: r.imagen ? '/recompensas/img/' + encodeURIComponent(r.imagen) : '',
    efecto: r.efecto || 'ninguno', texto: r.texto || '', tarjeta: r.tarjeta !== false, segundos: r.segundos || 0,
    tamano: r.tamano || 50, tamanoV: r.tamanoV || 60, posicion: r.posicion || 'centro', caja: r.caja || null, fx: r.fx || null });

  // nombres que han llegado (para elegirlos con un clic en el panel)
  function apuntar(e, c) {
    if (e.test || !c || !c.nombre || !['regalo', 'kicks', 'canje'].includes(c.tipo)) return;
    const k = c.tipo + ':' + norm(c.nombre);
    cfg.vistos = [{ k, tipo: c.tipo, nombre: c.nombre, valor: c.unidad || (c.tipo === 'kicks' ? c.n : 0), imagen: e.image || '' }, ...cfg.vistos.filter(v => v.k !== k)].slice(0, 120);
    clearTimeout(apuntar.t); apuntar.t = setTimeout(guardar, 2000);
  }

  function aplicar(e) {
    const c = clasificar(e); apuntar(e, c);
    const r = buscar(e);
    if (r) e.regla = paraOverlay(r);
  }

  // ---------- rutas ----------
  const limpiarRegla = (r, i) => ({
    id: /^[\w-]{4,40}$/.test(r.id || '') ? r.id : crypto.randomUUID().slice(0, 8),
    on: r.on !== false,
    tipo: TIPOS.includes(r.tipo) ? r.tipo : 'regalo',
    plataforma: ['tiktok', 'kick', 'twitch', 'youtube', 'ambas'].includes(r.plataforma) ? r.plataforma : 'ambas',
    nombre: String(r.nombre || '').slice(0, 60),
    alias: (Array.isArray(r.alias) ? r.alias : []).slice(0, 4).map(a => String(a).slice(0, 60)).filter(Boolean),
    etiqueta: String(r.etiqueta || '').slice(0, 40), // lo que ve tu chat en el «Menú de regalos»
    enMenu: r.enMenu !== false,
    min: num(r.min),
    temporada: TEMPORADAS[r.temporada] ? r.temporada : '',
    sonido: /^(f:[\w.\- ]{1,90}|[a-z]{1,20}|0)?$/.test(r.sonido || '') ? (r.sonido || '') : '',
    volumen: Math.max(0, Math.min(1, Number(r.volumen ?? 0.7))),
    imagen: r.imagen && IMG_EXT.test(r.imagen) && path.basename(r.imagen) === r.imagen ? r.imagen : '',
    efecto: EFECTOS.includes(r.efecto) ? r.efecto : 'ninguno',
    texto: String(r.texto || '').slice(0, 120),
    tarjeta: r.tarjeta !== false,
    segundos: Math.max(0, Math.min(30, Number(r.segundos) || 0)),
    tamano: Math.max(10, Math.min(100, Math.round(Number(r.tamano) || 50))), tamanoV: Math.max(10, Math.min(100, Math.round(Number(r.tamanoV) || 60))),
    caja: cajaOK(r.caja), fx: LISTA_EF.limpiarFx(r.fx),
    posicion: ['centro','arriba','abajo','izquierda','derecha','arriba-izq','arriba-der','abajo-izq','abajo-der'].includes(r.posicion) ? r.posicion : 'centro',
  });

  app.use('/recompensas/img', express.static(IMG, { maxAge: '1h' }));
  app.get('/api/recompensas', (req, res) => {
    let catalogo = []; try { catalogo = JSON.parse(fs.readFileSync(REGALOS_TT, 'utf8')); } catch {}
    const imagenes = fs.readdirSync(IMG).filter(f => IMG_EXT.test(f));
    res.json({ ...cfg, imagenes, catalogo, tipos: TIPOS, efectos: EFECTOS, temporadas: TEMPORADAS });
  });
  app.post('/api/recompensas', (req, res) => {
    const b = req.body || {};
    if ('especial' in b) cfg.especial = TEMPORADAS[b.especial] ? b.especial : '';
    if (Array.isArray(b.reglas)) cfg.reglas = b.reglas.slice(0, 100).map(limpiarRegla);
    guardar();
    broadcast({ type: 'recompensas', especial: cfg.especial });
    res.json({ ok: true, especial: cfg.especial, reglas: cfg.reglas });
  });
  app.post('/api/recompensas/imagen', express.raw({ type: () => true, limit: '120mb' }), (req, res) => {
    const base = path.basename(String(req.query.nombre || '')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\-]+/g, '-').slice(-80);
    if (!MEDIA_EXT.test(base) || base.startsWith('.')) return res.status(400).json({ error: 'Tiene que ser png, jpg, gif, webp, webm o mp4' });
    if (IMG_EXT.test(base) && req.body?.length > 20 * 1024 * 1024) return res.status(400).json({ error: 'Imagen muy grande: máximo 20 MB' });
    if (!req.body?.length) return res.status(400).json({ error: 'Archivo vacío' });
    const nombre = nombreLibre(IMG, base, req.body); // dos «giphy.gif» distintos ya no se pisan
    fs.writeFileSync(path.join(IMG, nombre), req.body);
    res.json({ ok: true, nombre });
  });
  app.delete('/api/recompensas/imagen/:f', (req, res) => {
    const f = path.basename(req.params.f);
    if (MEDIA_EXT.test(f)) fs.rmSync(path.join(IMG, f), { force: true });
    if (cfg.reglas.some(r => r.imagen === f)) { cfg.reglas.forEach(r => { if (r.imagen === f) r.imagen = ''; }); guardar(); } // sus reglas se quedan sin imagen, no con una rota
    res.json({ ok: true });
  });
  // tus imágenes, GIF y vídeos (para 🎨 Overlays → Tus imágenes)
  app.get('/api/medios', (req, res) => res.json({ archivos: fs.readdirSync(IMG).filter(f => MEDIA_EXT.test(f)).map(f => ({ nombre: f, video: /\.(webm|mp4)$/i.test(f) })) }));
  // probar una regla: un evento de prueba que encaja con ella (no cuenta para la meta)
  app.post('/api/recompensas/probar', (req, res) => {
    const r = limpiarRegla(req.body || {});
    const plat = r.plataforma === 'ambas' ? (r.tipo === 'regalo' ? 'tiktok' : r.tipo === 'bits' ? 'twitch' : r.tipo === 'superchat' ? 'youtube' : 'kick') : r.plataforma;
    const n = Math.max(r.min, 1);
    const ev = {
      regalo: { platform: 'tiktok', kind: 'gift', regalo: r.nombre || 'Rosa', cantidad: 1, value: n, text: `envió 1× ${r.nombre || 'Rosa'}`, amount: `${n} 💎` },
      kicks: { platform: 'kick', kind: 'gift', regalo: r.nombre || 'Kicks', value: n, text: `envió ${r.nombre || 'Kicks'}`, amount: `${n} KICKS` },
      bits: { platform: 'twitch', kind: 'gift', regalo: 'Bits', value: n, text: `envió ${n} bits`, amount: `${n} BITS` },
      superchat: { platform: 'youtube', kind: 'gift', regalo: 'Super Chat', value: n * 100, text: 'envió un Super Chat', amount: `${n},00 US$` },
      sub: { platform: plat, kind: 'gift', sub: 1, text: 'se suscribió', value: 1 },
      subsregaladas: { platform: plat, kind: 'gift', sub: n, regaladas: true, text: `regaló ${n} sub${n > 1 ? 's' : ''}`, value: n },
      canje: { platform: plat, kind: 'follow', type: 'reward', reward: r.nombre || 'Recompensa', note: '', text: `canjeó «${r.nombre || 'Recompensa'}»` },
      follow: { platform: plat, kind: 'follow', type: 'follow', text: 'te empezó a seguir' },
      host: { platform: plat, kind: 'follow', type: 'host', viewers: n, text: plat === 'twitch' ? `te hace raid con ${n} espectadores` : `te hostea con ${n} espectadores` },
    }[r.tipo];
    // se prueba esta regla tal como está en pantalla, aunque aún no esté guardada o sea de otra temporada
    pushEvent({ ...ev, user: 'Prueba', test: true, regla: paraOverlay(r) });
    res.json({ ok: true });
  });

  // ---------- catálogo de regalos (para elegirlos con un clic) ----------
  // Kick: su lista oficial (web.kick.com) con dibujos en files.kick.com; se guarda un día
  const REGALOS_KICK = path.join(DATA_DIR, 'regalos-kick.json');
  async function regalosKick() {
    try { const c = JSON.parse(fs.readFileSync(REGALOS_KICK, 'utf8')); if (Date.now() - c.t < 864e5 && c.lista.length) return c.lista; } catch {}
    try {
      const r = await fetch('https://web.kick.com/api/v1/kicks/gifts', { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
      const lista = ((await r.json()).data || []).map(g => ({ nombre: g.name, monedas: g.amount, imagen: `https://files.kick.com/kicks/gifts/${String(g.gift_id).replace(/_/g, '-')}.webp` }));
      if (lista.length) { fs.writeFileSync(REGALOS_KICK, JSON.stringify({ t: Date.now(), lista })); return lista; }
    } catch {}
    try { return JSON.parse(fs.readFileSync(REGALOS_KICK, 'utf8')).lista; } catch { return []; }
  }
  // TikTok: la lista de siempre + lo que ya te han mandado (con su dibujo real) + la de la sala si TikTok la dio
  function regalosTikTok() {
    const mapa = new Map(TT_BASE.map(g => [norm(g.nombre), { ...g, imagen: '' }]));
    const porEs = new Map(TT_BASE.map(g => [norm(g.es), norm(g.nombre)]));
    const meter = (nombre, monedas, imagen) => {
      if (!nombre) return;
      const k = porEs.get(norm(nombre)) || norm(nombre), v = mapa.get(k) || { nombre, es: '', monedas: 0, emoji: '🎁', imagen: '' };
      mapa.set(k, { ...v, monedas: monedas || v.monedas, imagen: imagen || v.imagen });
    };
    try { JSON.parse(fs.readFileSync(REGALOS_TT, 'utf8')).forEach(g => meter(g.nombre, g.monedas, g.imagen)); } catch {}
    (cfg.vistos || []).filter(v => v.tipo === 'regalo').forEach(v => meter(v.nombre, v.valor, v.imagen));
    // dibujos guardados en tu PC (de tik.tools) y los regalos que buscaste: van por encima (no caducan como los enlaces de TikTok)
    // (solo los de la lista, los que buscaste o usas: los que salen de sugerencia al escribir no llenan la cinta)
    const usados = new Set((cfg.reglas || []).filter(r => r.tipo === 'regalo' && r.nombre).map(r => norm(r.nombre)));
    // (un regalo que se llama como el nombre en español de otro, p. ej. «Rosa» de 10 monedas, no pisa a la Rose de 1)
    for (const g of Object.values(dibujos)) if (g.imagen && !porEs.has(norm(g.nombre)) && (g.buscado || mapa.has(norm(g.nombre)) || usados.has(norm(g.nombre)))) meter(g.nombre, g.monedas, g.imagen);
    return [...mapa.values()].sort((a, b) => a.monedas - b.monedas);
  }

  // ---------- dibujos de los regalos de TikTok ----------
  // tik.tools tiene una página por regalo con su precio y su dibujo (PNG de descarga libre).
  // Se baja una vez y se guarda en DATA_DIR/regalos-img: así funciona sin internet y no depende de su web en directo.
  const DIB_DIR = path.join(DATA_DIR, 'regalos-img'); fs.mkdirSync(DIB_DIR, { recursive: true });
  const DIB_FILE = path.join(DATA_DIR, 'regalos-tiktok-dibujos.json');
  let dibujos = {}; try { dibujos = JSON.parse(fs.readFileSync(DIB_FILE, 'utf8')); } catch {}
  app.use('/recompensas/regalos-img', express.static(DIB_DIR, { maxAge: '7d' }));
  const slug = n => norm(n).replace(/&#39;|'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const enCurso = new Map();
  function dibujoDe(nombre) {
    const s = slug(nombre); if (!s) return Promise.resolve(null);
    const d = dibujos[s];
    // fallos: se reintenta al día siguiente (los de antes de v2 no cuentan: tik.tools cambió su título)
    if (d && (d.imagen ? Date.now() - d.t < 30 * 864e5 : d.v === 3 && Date.now() - d.t < 864e5)) return Promise.resolve(d.imagen ? d : null);
    if (enCurso.has(s)) return enCurso.get(s);
    // si no se pudo: el dibujo que ya tenías se queda (antes se borraba y salía el emoji) y se vuelve a probar mañana
    const fallo = () => {
      if (d?.imagen && fs.existsSync(path.join(DIB_DIR, s + '.png'))) { d.t = Date.now() - 29 * 864e5; return d; }
      dibujos[s] = { t: Date.now(), v: 3 }; return null;
    };
    const p = (async () => {
      try {
        const r = await fetch('https://tik.tools/gifts/' + s, { headers: { 'User-Agent': 'Mozilla/5.0 AlAire' }, signal: AbortSignal.timeout(10000) });
        const h = r.ok ? await r.text() : '';
        // tik.tools cambia su título cada cierto tiempo: «TikTok Rose Gift: 1 Coin», «How Much Is Rose on TikTok? Price: 1 Coin»,
        // «Rose TikTok Gift Price: 1 Coin (~$0.01)»… se saca el nombre y las monedas de cualquiera de ellos
        const tit = (h.match(/<title>([^<]+)/) || [])[1] || '', mon = tit.match(/([\d,]+) Coins?\b/);
        const nom = (tit.match(/^How Much Is (.+?) on TikTok/) || tit.match(/^TikTok (.+?) Gift/) || tit.match(/^(.+?) TikTok Gift/) || [])[1];
        const img = h.match(/https:\/\/cdn\.tik\.tools\/gifts\/[a-f0-9]+\.png/);
        if (!nom || !mon || !img) return fallo();
        const png = await fetch(img[0], { signal: AbortSignal.timeout(15000) });
        if (!png.ok) throw new Error('sin dibujo');
        fs.writeFileSync(path.join(DIB_DIR, s + '.png'), Buffer.from(await png.arrayBuffer()));
        dibujos[s] = { nombre: nom.replace(/&#39;/g, "'").replace(/&amp;/g, '&'), monedas: Number(mon[1].replace(/,/g, '')), imagen: `/recompensas/regalos-img/${s}.png`, t: Date.now() };
        return dibujos[s];
      } catch { return fallo(); } // sin internet
      finally { enCurso.delete(s); clearTimeout(dibujoDe.t); dibujoDe.t = setTimeout(() => fs.writeFileSync(DIB_FILE, JSON.stringify(dibujos)), 500); }
    })();
    enCurso.set(s, p); return p;
  }
  // la primera vez espera un poco a los dibujos de la lista (máximo 8 s); los que falten llegan la próxima vez
  const conTiempo = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
  app.get('/api/recompensas/regalos', async (req, res) => {
    listaNombres(); // para las sugerencias al buscar: se va bajando mientras miras
    await conTiempo(Promise.allSettled(TT_BASE.map(g => dibujoDe(g.nombre))), 8000);
    res.json({ tiktok: regalosTikTok(), kick: await regalosKick() });
  });
  // buscar cualquier regalo de TikTok por su nombre (en inglés, como sale en TikTok)
  app.get('/api/recompensas/regalos/buscar', async (req, res) => {
    const n = String(req.query.n || '').trim().slice(0, 60);
    if (!n) return res.status(400).json({ error: 'Escribe el nombre del regalo' });
    const g = await dibujoDe(n);
    if (g) { g.buscado = true; fs.writeFileSync(DIB_FILE, JSON.stringify(dibujos)); }
    if (!g) return res.status(404).json({ error: `No encontré «${n}». Prueba con su nombre en inglés, como sale en TikTok (por ejemplo: Perfume).` });
    res.json({ ok: true, regalo: { nombre: g.nombre, es: '', monedas: g.monedas, imagen: g.imagen, emoji: '🎁' } });
  });

  // sugerencias mientras escribes: primero los que ya conoce la app (en inglés o en español) y luego
  // los nombres de la lista de tik.tools (su mapa del sitio, unos 70.000; se baja una vez por semana)
  const NOMBRES_FILE = path.join(DATA_DIR, 'regalos-tiktok-nombres.json');
  let nombres = null, nombresP = null;
  function listaNombres() {
    if (nombres) return Promise.resolve(nombres);
    let viejo = [];
    try { const c = JSON.parse(fs.readFileSync(NOMBRES_FILE, 'utf8')); viejo = c.lista || []; if (Date.now() - c.t < 7 * 864e5 && viejo.length) return Promise.resolve(nombres = viejo); } catch {}
    return nombresP ||= (async () => {
      const lista = [];
      for (let i = 0; i < 40; i++) { // gifts-0.xml, gifts-1.xml… hasta que no haya más
        const r = await fetch(`https://tik.tools/__sitemap__/gifts-${i}.xml`, { headers: { 'User-Agent': 'Mozilla/5.0 AlAire' }, signal: AbortSignal.timeout(15000) }).catch(() => null);
        const m = r?.ok ? (await r.text()).match(/tik\.tools\/gifts\/[a-z0-9-]+(?=<)/g) || [] : [];
        if (!m.length) break;
        m.forEach(u => lista.push(u.slice(16)));
      }
      if (lista.length) fs.writeFileSync(NOMBRES_FILE, JSON.stringify({ t: Date.now(), lista }));
      nombresP = null; return nombres = lista.length ? lista : viejo; // sin internet: la de la última vez
    })();
  }
  app.get('/api/recompensas/regalos/sugerir', async (req, res) => {
    const q = norm(String(req.query.q || '').slice(0, 40)), s = slug(q);
    if (s.length < 2) return res.json({ lista: [] });
    const conocidos = regalosTikTok().filter(g => norm(g.nombre).includes(q) || norm(g.es).includes(q)).slice(0, 8);
    const ya = new Set(conocidos.map(g => slug(g.nombre)));
    // los más cortos primero: «hea» → Heart, Hearts… antes que los regalos con nombre de creador
    const otros = ((await conTiempo(listaNombres(), 8000)) || []).filter(x => x.startsWith(s) && !ya.has(x)).sort((a, b) => a.length - b.length).slice(0, 12);
    const datos = (await conTiempo(Promise.all(otros.map(dibujoDe)), 6000)) || []; // lo que tarde más sale en la próxima búsqueda
    // shortcut: fuera los de 1 moneda que no conocemos (casi todos son regalos de un creador, tipo «Dona Elza»); con «Buscar» y el nombre exacto sí salen
    res.json({ lista: [...conocidos, ...datos.filter(g => g && g.monedas > 1).slice(0, Math.max(0, 8 - conocidos.length)).map(g => ({ nombre: g.nombre, es: '', monedas: g.monedas, imagen: g.imagen, emoji: '🎁' }))] });
  });

  // lo que ve tu chat: cada regalo (o canje) con su dibujo y debajo lo que hace. Primero los de la temporada.
  const EF_TXT = Object.fromEntries(Object.entries(LISTA_EF.lista).map(([k, v]) => [k, v.n.replace(/ \(.*\)$/, '')]));
  // Bits de Twitch: los dibujos oficiales de los cheers (1, 100, 1000, 5000, 10000)
  const dibujoBits = n => `https://d3aqoihi2n8ty8.cloudfront.net/actions/cheer/dark/static/${[10000, 5000, 1000, 100].find(t => n >= t) || 1}/4.png`;
  app.get('/api/recompensas/menu', async (req, res) => {
    // los regalos de TikTok que usas: si aún no tenemos su dibujo, lo buscamos (máximo 5 s)
    const usados = cfg.reglas.filter(r => r.on && r.tipo === 'regalo' && r.nombre);
    const enIngles = n => TT_BASE.find(g => norm(g.es) === norm(n))?.nombre || n; // «Rosa» → Rose (como la conoce tik.tools)
    await conTiempo(Promise.allSettled(usados.map(r => dibujoDe(enIngles(r.nombre)))), 5000);
    const tt = regalosTikTok(), kk = await regalosKick();
    const buscarRegalo = (lista, r) => lista.find(g => [r.nombre, ...(r.alias || [])].some(n => n && (norm(g.nombre) === norm(n) || norm(g.es) === norm(n))));
    const items = cfg.reglas.filter(r => r.on && r.enMenu !== false && (!r.temporada || r.temporada === cfg.especial) && ['regalo', 'kicks', 'bits', 'superchat', 'canje', 'sub', 'subsregaladas'].includes(r.tipo))
      .sort((a, b) => (b.temporada ? 1 : 0) - (a.temporada ? 1 : 0) || peso(a) - peso(b))
      .map(r => {
        const g = r.tipo === 'regalo' ? buscarRegalo(tt, r) : r.tipo === 'kicks' ? buscarRegalo(kk, r) : null;
        const accion = r.etiqueta || EF_TXT[r.efecto] || (r.texto ? r.texto.replace(/\{user\}/g, '').trim() : '') || '🔊 Sonido especial';
        const plat = r.tipo === 'regalo' ? 'tiktok' : r.tipo === 'kicks' ? 'kick' : r.tipo === 'bits' ? 'twitch' : r.tipo === 'superchat' ? 'youtube' : r.tipo === 'canje' && r.plataforma === 'ambas' ? 'kick' : r.plataforma;
        const titulo = r.tipo === 'superchat' ? `Super Chat ${r.min ? `de ${r.min}+ US$` : ''}`.trim() : r.tipo === 'bits' ? `${(r.min || 1).toLocaleString('es')}+ bits` : r.tipo === 'canje' ? r.nombre || 'Canje' : r.tipo === 'sub' ? 'Suscripción' : r.tipo === 'subsregaladas' ? `${r.min || 1}+ subs regaladas`
          : g ? (r.tipo === 'regalo' && g.es ? g.es : g.nombre) : r.min ? `${r.min}+ ${r.tipo === 'kicks' ? 'Kicks' : 'monedas'}` : 'Cualquier regalo';
        const precio = r.tipo === 'canje' ? 'puntos del canal' : g ? `${g.monedas.toLocaleString('es')} ${r.tipo === 'kicks' ? (g.monedas === 1 ? 'Kick' : 'Kicks') : g.monedas === 1 ? 'moneda' : 'monedas'}` : '';
        return { id: r.id, plataforma: plat, titulo, precio, accion, imagen: g?.imagen || (r.imagen ? '/recompensas/img/' + encodeURIComponent(r.imagen) : '') || (r.tipo === 'bits' ? dibujoBits(r.min || 1) : ''),
          emoji: g?.emoji || ({ superchat: '💲', bits: '💎', canje: '🏆', sub: '⭐', subsregaladas: '🎉' })[r.tipo] || '🎁', temporada: r.temporada ? TEMPORADAS[r.temporada] : '' };
      });
    res.json({ especial: cfg.especial ? TEMPORADAS[cfg.especial] : '', items });
  });

  // TikTok: lista de regalos de la sala (nombre, monedas y dibujo) para elegirlos sin escribir
  function guardarCatalogo(lista) {
    const g = (Array.isArray(lista) ? lista : lista?.gifts || lista?.data?.gifts || []).map(x => ({
      nombre: x.name || x.giftName || '', monedas: x.diamond_count ?? x.diamondCount ?? 0,
      imagen: x.image?.url_list?.[0] || x.image?.urlList?.[0] || x.icon?.url_list?.[0] || '' })).filter(x => x.nombre);
    if (g.length) fs.writeFileSync(REGALOS_TT, JSON.stringify(g.sort((a, b) => a.monedas - b.monedas)));
    return g.length;
  }

  return { aplicar, guardarCatalogo, especial: () => cfg.especial };
};

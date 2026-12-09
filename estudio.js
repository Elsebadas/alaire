// ---------- Estudio (solo en la versión MÍO): editar los temas de catalogo-fuente/ sin tocar código ----------
// Cada tema guarda sus ajustes en modulo.json → «estudio» (colores, letra, forma, imágenes y textos) y con ellos se
// escribe un bloque al final de su tema.css (entre las marcas de ESTUDIO). Lo demás del tema.css (lo hecho a mano) no se toca.
// · Vista previa en vivo: /overlay/estudio-vista/<id>/tema.css sale del borrador (lo que estás cambiando, sin guardar).
// · Guardar: escribe modulo.json y tema.css, sube la versión y lo instala en esta app (para usarlo ya en tus overlays).
// · Para que salga en Módulos de todos: subir los cambios con GitHub Desktop (el catálogo se publica solo).
// · Exportar para un cliente: hace un paquete de la página Paquetes con este tema y lo deja en .zip listo para mandar.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const AdmZip = require('adm-zip');
const Fuentes = require('./public/overlay/fuentes-lista.js');

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
// temas que vienen dentro de la app (su CSS está en estilo.css): no se editan, se duplican
const FIJOS = ['digital', 'neon', 'pop', 'tactico', 'heroe', 'noir'];
const NOMBRES_BASE = { clasico: 'Clásico', digital: 'Digital', neon: 'Neón', pop: 'Pop', tactico: 'Táctico', heroe: 'Héroe', noir: 'Noir' };
// el color principal y el segundo de cada tema de serie (igual que en marca.js)
const VARS = { digital: ['--digital', '--digital-2'], neon: ['--n1', '--n2'], pop: ['--pop-1', '--pop-2'], tactico: ['--vr', '--vr'], heroe: ['--ow', '--ow-2'], noir: ['--oro', '--alma'] };
const RANURAS = ['logo', 'fondo', 'fondov', 'marco', 'icono'];
const IMG = /\.(png|jpe?g|gif|webp)$/i;
const TEXTOS = ['follow', 'sub', 'subs', 'gift', 'raid', 'canje'];
const CAM_ESTILOS = ['cristal', 'tema', 'minimo', 'doble', 'neon', 'esquinas', 'degradado', 'retro', 'imagen'];
const MARCA_INI = '/* ===== ESTUDIO: lo escribe AlAire al guardar (no lo cambies a mano: se reescribe) ===== */';
const MARCA_FIN = '/* ===== FIN ESTUDIO ===== */';

const hex = v => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : '';
const num = (v, a, z, d) => { const x = Number(v); return isFinite(x) ? Math.max(a, Math.min(z, x)) : d; };
const txt = (v, max) => String(v ?? '').replace(/[<>\\"\n\r]/g, '').slice(0, max).trim();
function limpiarEstudio(e) {
  e = e && typeof e === 'object' ? e : {};
  const t = e.textos && typeof e.textos === 'object' ? e.textos : {};
  const c = e.camara && typeof e.camara === 'object' ? e.camara : {};
  const tri = v => v === '1' || v === '0' ? v : ''; // '' = lo que traiga el tema
  return {
    base: NOMBRES_BASE[e.base] || e.base === 'propio' ? e.base : 'clasico',
    c1: hex(e.c1), c2: hex(e.c2), cfondo: hex(e.cfondo), ctexto: hex(e.ctexto),
    esquinas: e.esquinas === '' || e.esquinas == null ? null : num(e.esquinas, 0, 40, null),
    brillo: num(e.brillo, 0, 1, 0),
    fuente: Fuentes.buscar(e.fuente) && !String(e.fuente).startsWith('p:') ? String(e.fuente) : '',
    fuentet: Fuentes.buscar(e.fuentet) && !String(e.fuentet).startsWith('p:') ? String(e.fuentet) : '',
    textos: Object.fromEntries(TEXTOS.map(k => [k, txt(t[k], 40)])),
    camara: { estilo: CAM_ESTILOS.includes(c.estilo) ? c.estilo : '', c1: hex(c.c1), c2: hex(c.c2),
      g: c.g === '' || c.g == null ? null : num(c.g, 1, 20, null), r: c.r === 'tarjetas' ? 'tarjetas' : c.r === '' || c.r == null ? null : num(c.r, 0, 60, null),
      brillo: tri(c.brillo), animar: tri(c.animar), chip: c.chip === 'tarjeta' || c.chip === 'color' ? c.chip : '' },
  };
}
// ---- el CSS que sale de los ajustes ----
function generar(id, e, imgs) {
  const s = `html.d-${id}`, L = [], v = [];
  const [v1, v2] = VARS[e.base] || [];
  if (e.c1) { v.push(`--c1: ${e.c1}`); if (v1) v.push(`${v1}: ${e.c1}`); else v.push(`--accent: ${e.c1}`); }
  if (e.c2) { v.push(`--c2: ${e.c2}`); if (v2 && v2 !== v1) v.push(`${v2}: ${e.c2}`); }
  if (e.cfondo) v.push(`--bg: ${[1, 3, 5].map(i => parseInt(e.cfondo.slice(i, i + 2), 16)).join(' ')}`);
  if (e.ctexto) v.push(`--ink: ${e.ctexto}`, `--ink-2: color-mix(in srgb, ${e.ctexto} 68%, transparent)`, `--ink-3: color-mix(in srgb, ${e.ctexto} 45%, transparent)`);
  if (e.esquinas != null) v.push(`--radius: ${e.esquinas}px`);
  const f = e.fuente && Fuentes.buscar(e.fuente), ft = e.fuentet && Fuentes.buscar(e.fuentet);
  if (f) v.push(`--font: ${f.fam}`);
  if (ft || f) v.push(`--font-display: ${(ft || f).fam}`);
  for (const k of TEXTOS) if (e.textos[k]) v.push(`--t-${k}: "${e.textos[k]}"`);
  // la cámara (la lee camara.html con el estilo «Como mis overlays»)
  const cam = e.camara;
  if (cam.estilo || imgs.marco) v.push(`--cam-estilo: ${cam.estilo || 'imagen'}`);
  if (cam.c1) v.push(`--cam-c1: ${cam.c1}`); if (cam.c2) v.push(`--cam-c2: ${cam.c2}`);
  if (cam.g != null) v.push(`--cam-g: ${cam.g}`); if (cam.r != null) v.push(`--cam-r: ${cam.r}`);
  if (cam.brillo) v.push(`--cam-brillo: ${cam.brillo}`); if (cam.animar) v.push(`--cam-animar: ${cam.animar}`);
  if (cam.chip) v.push(`--cam-chip: ${cam.chip}`);
  if (v.length) L.push(`${s} { ${v.join('; ')}; }`);
  if (e.c1 && e.base === 'clasico') L.push(`${s} .label { color: ${e.c1}; }`);
  if (e.brillo > 0) {
    const c = e.c1 || '#ffffff', p = Math.round(e.brillo * 70);
    L.push(`${s}:not(.transparente) .surface { box-shadow: 0 0 0 1px color-mix(in srgb, ${c} ${Math.round(e.brillo * 60)}%, transparent), 0 0 ${Math.round(8 + e.brillo * 34)}px color-mix(in srgb, ${c} ${p}%, transparent); }`);
  }
  // imágenes: fondo de las pantallas (y uno propio en vertical), logo en las pantallas, marco de la cámara e icono de las alertas
  if (imgs.fondo) L.push(`${s} .fondo { background: url("${imgs.fondo}") center / cover no-repeat !important; } ${s} .fondo > i { display: none !important; }`);
  if (imgs.fondov) L.push(`@media (max-aspect-ratio: 1/1) { ${s} .fondo { background: url("${imgs.fondov}") center / cover no-repeat !important; } ${s} .fondo > i { display: none !important; } }`);
  if (imgs.logo) L.push(`${s} .fondo::after { content: ''; position: absolute; left: 50%; top: 5%; width: 18vmin; height: 18vmin; transform: translateX(-50%); background: url("${imgs.logo}") center / contain no-repeat; }`);
  if (imgs.marco) L.push(`${s} .marco::after { content: ''; position: absolute; inset: -9%; background: url("${imgs.marco}") center / 100% 100% no-repeat; pointer-events: none; z-index: 5; }`);
  if (imgs.icono) L.push(`${s} .pic:has(> .glyph) { background-image: url("${imgs.icono}") !important; background-position: center; background-size: 70%; background-repeat: no-repeat; } ${s} .pic > .glyph { opacity: 0; }`);
  return L.join('\n');
}
// ---- copiar las reglas de un tema de serie (html.d-noir …) para un tema nuevo (html.d-<id> …) ----
function reglasDe(css, base, id) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = new RegExp(`\\.d-${base}(?![\\w-])`, 'g'), tiene = sel => new RegExp(`\\.d-${base}(?![\\w-])`).test(sel.replace(/:not\([^)]*\)/g, ''));
  const partes = sel => { const out = []; let d = 0, a = 0; for (let i = 0; i < sel.length; i++) { const c = sel[i]; if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && !d) { out.push(sel.slice(a, i)); a = i + 1; } } out.push(sel.slice(a)); return out.map(x => x.trim()).filter(Boolean); };
  const out = [];
  let i = 0;
  while (i < css.length) {
    const ab = css.indexOf('{', i); if (ab < 0) break;
    const sel = css.slice(i, ab).trim();
    let d = 1, j = ab + 1; while (j < css.length && d) { if (css[j] === '{') d++; else if (css[j] === '}') d--; j++; }
    const cuerpo = css.slice(ab + 1, j - 1);
    if (/^@(media|supports)/i.test(sel)) { const dentro = reglasDe(cuerpo, base, id); if (dentro) out.push(`${sel} {\n${dentro}\n}`); }
    else if (!sel.startsWith('@') && tiene(sel)) out.push(`${partes(sel).filter(tiene).join(', ').replace(re, '.d-' + id)} {${cuerpo}}`);
    i = j;
  }
  return out.join('\n');
}

module.exports = function estudio({ app, ROOT, DATA_DIR, MODULOS, PAQUETES, broadcast }) {
  const SRC = process.env.SL_ESTUDIO_SRC || path.join(ROOT, 'catalogo-fuente'); // SL_ESTUDIO_SRC: solo para pruebas
  const disponible = () => fs.existsSync(SRC);
  // 🔒 privados: en la carpeta de datos de AlAire (AppData), fuera del proyecto → nunca salen en GitHub
  const PRIV = path.join(DATA_DIR, 'estudio-privado'); fs.mkdirSync(PRIV, { recursive: true });
  const esPrivado = id => ID.test(id || '') && fs.existsSync(path.join(PRIV, id, 'modulo.json'));
  const carpeta = id => path.join(esPrivado(id) ? PRIV : SRC, id);
  const existe = id => fs.existsSync(path.join(SRC, id)) || fs.existsSync(path.join(PRIV, id));
  const leerMod = id => { if (!ID.test(id || '')) return null; try { return JSON.parse(fs.readFileSync(path.join(carpeta(id), 'modulo.json'), 'utf8')); } catch { return null; } };
  const leerCss = id => { try { return fs.readFileSync(path.join(carpeta(id), 'tema.css'), 'utf8'); } catch { return ''; } };
  // lo hecho a mano (sin el bloque del Estudio)
  const aMano = css => { const a = css.indexOf(MARCA_INI), b = css.indexOf(MARCA_FIN); return (a < 0 ? css : css.slice(0, a) + (b < 0 ? '' : css.slice(b + MARCA_FIN.length))).trimEnd(); };
  const imagenes = id => { const r = {}; try { for (const f of fs.readdirSync(carpeta(id))) { const k = f.replace(/\.[^.]+$/, ''); if (RANURAS.includes(k) && IMG.test(f)) r[k] = f; } } catch {} return r; };
  const cssCompleto = (id, e) => { const gen = generar(id, e, imagenes(id)); const mano = aMano(leerCss(id)); return (mano ? mano + '\n\n' : '') + (gen ? `${MARCA_INI}\n${gen}\n${MARCA_FIN}\n` : ''); };
  const editable = m => m && m.tipo === 'tema' && !FIJOS.includes(m.id) && !m.integrado;
  const BORR = new Map(); // id → ajustes sin guardar (para la vista previa)
  const HIST = path.join(DATA_DIR, 'estudio-historial.json');
  const historial = () => { try { return JSON.parse(fs.readFileSync(HIST, 'utf8')); } catch { return {}; } };
  const apuntar = (id, texto) => { const h = historial(); h[id] = [{ t: Date.now(), texto }, ...(h[id] || [])].slice(0, 30); fs.writeFileSync(HIST, JSON.stringify(h)); };
  const subidas = new Set(); // temas a los que ya se les subió la versión en esta sesión
  const subir = v => { const [a, b, c] = String(v || '1.0.0').split('.').map(n => parseInt(n, 10) || 0); return `${a}.${b}.${c + 1}`; };
  const slug = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'tema';
  const no = (res, msg, c = 400) => res.status(c).json({ error: msg });
  const solo = (req, res, next) => disponible() ? next() : no(res, 'El Estudio necesita la carpeta catalogo-fuente (tu copia del proyecto)', 404);

  // ---- lista ----
  app.get('/api/estudio', (req, res) => {
    if (!disponible()) return res.json({ disponible: false, paquetes: [] });
    const ids = [...new Set([...fs.readdirSync(SRC), ...fs.readdirSync(PRIV)])].filter(id => ID.test(id));
    const paquetes = ids.map(leerMod).filter(m => m && m.tipo === 'tema')
      .map(m => ({ id: m.id, nombre: m.nombre, version: m.version, editable: editable(m), privado: esPrivado(m.id), fondo: m.fondo || '', descripcion: m.descripcion || '' }))
      .sort((a, b) => (b.editable - a.editable) || a.nombre.localeCompare(b.nombre));
    res.json({ disponible: true, paquetes, bases: NOMBRES_BASE, textos: TEXTOS });
  });
  // ---- abrir uno ----
  app.get('/api/estudio/:id', solo, (req, res) => {
    const m = leerMod(req.params.id); if (!m || m.tipo !== 'tema') return no(res, 'Ese tema no existe', 404);
    const e = limpiarEstudio(m.estudio || { base: FIJOS.includes(m.id) ? m.id : 'propio' });
    BORR.delete(m.id);
    res.json({ privado: esPrivado(m.id), modulo: { id: m.id, nombre: m.nombre, version: m.version, descripcion: m.descripcion || '', fondo: m.fondo || '' }, estudio: e, editable: editable(m),
      imagenes: imagenes(m.id), vista: fs.existsSync(path.join(carpeta(m.id), 'vista.png')), aMano: !!aMano(leerCss(m.id)), historial: historial()[m.id] || [] });
  });
  // ---- borrador para la vista previa en vivo ----
  app.post('/api/estudio/:id/borrador', solo, (req, res) => {
    if (!editable(leerMod(req.params.id))) return no(res, 'No se puede editar');
    BORR.set(req.params.id, limpiarEstudio(req.body?.estudio)); res.json({ ok: true });
  });
  app.get('/overlay/estudio-vista/:id/:f', (req, res) => {
    const id = req.params.id, f = path.basename(String(req.params.f || ''));
    const m = leerMod(id); if (!m) return res.status(404).end();
    res.set('Cache-Control', 'no-store');
    if (f === 'tema.css') return res.type('text/css').send(editable(m) ? cssCompleto(id, BORR.get(id) || limpiarEstudio(m.estudio)) : leerCss(id));
    if (!IMG.test(f)) return res.status(404).end();
    res.sendFile(path.join(carpeta(id), f), e => e && !res.headersSent && res.status(404).end());
  });
  // ---- guardar: modulo.json + tema.css, versión nueva e instalarlo aquí ----
  const QUE = { c1: 'color principal', c2: 'segundo color', cfondo: 'fondo', ctexto: 'texto', esquinas: 'esquinas', brillo: 'brillo', fuente: 'letra', fuentet: 'letra de títulos', textos: 'textos', camara: 'cámara' };
  function instalarAqui(id) {
    const zip = new AdmZip(); zip.addLocalFolder(carpeta(id), '', f => f !== 'vista.png');
    try { MODULOS.instalarZip(zip.toBuffer()); } catch (e) { console.log('[estudio] no se pudo instalar ' + id + ': ' + e.message); }
  }
  app.post('/api/estudio/:id/guardar', solo, (req, res) => {
    const id = req.params.id, m = leerMod(id);
    if (!editable(m)) return no(res, 'Ese tema viene con la app: duplícalo para cambiarlo');
    const e = limpiarEstudio(req.body?.estudio), d = req.body?.datos || {}, antes = limpiarEstudio(m.estudio);
    const cambios = Object.keys(QUE).filter(k => JSON.stringify(e[k]) !== JSON.stringify(antes[k])).map(k => QUE[k]);
    const nombre = txt(d.nombre, 40) || m.nombre, descripcion = txt(d.descripcion, 160) || m.descripcion || '';
    let version = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(String(d.version || '')) ? d.version : m.version;
    if (version === m.version && !subidas.has(id)) version = subir(m.version); // una vez por sesión: así Módulos ve que hay versión nueva
    subidas.add(id);
    const fondo = e.c1 ? `linear-gradient(135deg,${e.cfondo || '#111318'},${e.c1})` : m.fondo;
    const nuevo = { ...m, nombre, descripcion, version, fondo, estudio: e };
    fs.writeFileSync(path.join(carpeta(id), 'modulo.json'), JSON.stringify(nuevo, null, 1) + '\n');
    fs.writeFileSync(path.join(carpeta(id), 'tema.css'), cssCompleto(id, e));
    BORR.delete(id);
    apuntar(id, `v${version}` + (cambios.length ? ' · ' + cambios.join(', ') : ''));
    instalarAqui(id);
    broadcast({ type: 'modulos' });
    res.json({ ok: true, version, historial: historial()[id] || [] });
  });
  // ---- imágenes ----
  app.post('/api/estudio/:id/imagen/:ranura', solo, express.raw({ type: () => true, limit: '25mb' }), (req, res) => {
    const id = req.params.id, r = req.params.ranura, m = leerMod(id);
    if (!editable(m)) return no(res, 'No se puede editar');
    if (![...RANURAS, 'vista'].includes(r)) return no(res, 'Hueco no válido');
    const b = req.body; if (!Buffer.isBuffer(b) || !b.length) return no(res, 'Archivo vacío');
    const tipo = b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b.slice(0, 3).toString() === 'GIF' ? 'gif' : b.slice(8, 12).toString() === 'WEBP' ? 'webp' : '';
    if (!tipo) return no(res, 'Solo PNG, JPG, GIF o WEBP');
    if (r === 'vista' && tipo !== 'png') return no(res, 'La vista previa tiene que ser PNG');
    for (const f of fs.readdirSync(carpeta(id))) if (f.replace(/\.[^.]+$/, '') === r && IMG.test(f)) fs.rmSync(path.join(carpeta(id), f));
    fs.writeFileSync(path.join(carpeta(id), `${r}.${tipo}`), b);
    res.json({ ok: true, imagenes: imagenes(id) });
  });
  app.post('/api/estudio/:id/imagen/:ranura/quitar', solo, (req, res) => {
    const id = req.params.id, r = req.params.ranura;
    if (!editable(leerMod(id)) || !RANURAS.includes(r)) return no(res, 'No se puede');
    for (const f of fs.readdirSync(carpeta(id))) if (f.replace(/\.[^.]+$/, '') === r && IMG.test(f)) fs.rmSync(path.join(carpeta(id), f));
    res.json({ ok: true, imagenes: imagenes(id) });
  });
  app.get('/api/estudio/:id/vista.png', solo, (req, res) => res.set('Cache-Control', 'no-store').sendFile(path.join(carpeta(req.params.id), 'vista.png'), e => e && !res.headersSent && res.status(404).end()));
  // ---- nuevo / duplicar ----
  app.post('/api/estudio-nuevo', solo, (req, res) => {
    const nombre = txt(req.body?.nombre, 40); if (!nombre) return no(res, 'Ponle un nombre');
    const desde = req.body?.desde ? leerMod(req.body.desde) : null;
    let id = slug(nombre); while (existe(id)) id = id.slice(0, 34) + '-' + crypto.randomBytes(2).toString('hex');
    const dir = path.join(req.body?.privado ? PRIV : SRC, id); fs.mkdirSync(dir, { recursive: true });
    let e, mano = '';
    if (desde && editable(desde)) { // copia de uno tuyo: sus archivos y sus ajustes
      for (const f of fs.readdirSync(carpeta(desde.id))) if (f !== 'modulo.json' && f !== 'vista.png') fs.copyFileSync(path.join(carpeta(desde.id), f), path.join(dir, f));
      mano = aMano(leerCss(desde.id)).split('d-' + desde.id).join('d-' + id);
      e = limpiarEstudio(desde.estudio || { base: 'propio' });
    } else { // desde un tema de serie: se copian sus reglas y se cambia el nombre
      const base = desde && FIJOS.includes(desde.id) ? desde.id : NOMBRES_BASE[req.body?.base] ? req.body.base : 'clasico';
      if (base !== 'clasico') {
        const fuentes = [fs.readFileSync(path.join(ROOT, 'public/overlay/estilo.css'), 'utf8')];
        for (const f of fs.readdirSync(path.join(ROOT, 'public/overlay'))) if (f.endsWith('.html')) for (const x of fs.readFileSync(path.join(ROOT, 'public/overlay', f), 'utf8').matchAll(/<style>([\s\S]*?)<\/style>/g)) fuentes.push(x[1]);
        mano = `/* Tema ${nombre} · hecho en el Estudio a partir de «${NOMBRES_BASE[base]}» */\n` + fuentes.map(c => reglasDe(c, base, id)).filter(Boolean).join('\n');
      } else mano = `/* Tema ${nombre} · hecho en el Estudio */`;
      e = limpiarEstudio({ base });
    }
    fs.writeFileSync(path.join(dir, 'tema.css'), mano + '\n');
    const m = { id, nombre, tipo: 'tema', version: '1.0.0', autor: 'AlAire', premium: false, descripcion: txt(req.body?.descripcion, 160) || `Tema ${nombre}.`, fondo: 'linear-gradient(135deg,#1e1b4b,#7c3aed)', estudio: e };
    fs.writeFileSync(path.join(dir, 'modulo.json'), JSON.stringify(m, null, 1) + '\n');
    fs.writeFileSync(path.join(dir, 'tema.css'), cssCompleto(id, e));
    subidas.add(id);
    apuntar(id, desde ? `Creado a partir de «${desde.nombre}»` : 'Creado');
    instalarAqui(id); broadcast({ type: 'modulos' });
    res.json({ ok: true, id });
  });
  // ---- pasar un tema a privado (fuera del proyecto) o a público (catalogo-fuente → Módulos de todos al subirlo) ----
  app.post('/api/estudio/:id/privado', solo, (req, res) => {
    const id = req.params.id, m = leerMod(id);
    if (!editable(m)) return no(res, 'Ese tema no se puede mover');
    const quiere = !!req.body?.privado; if (quiere === esPrivado(id)) return res.json({ ok: true, privado: quiere });
    const de = carpeta(id), a = path.join(quiere ? PRIV : SRC, id);
    if (fs.existsSync(a)) return no(res, 'Ya hay una carpeta con ese nombre en el otro sitio');
    fs.cpSync(de, a, { recursive: true }); fs.rmSync(de, { recursive: true, force: true }); // mover (copia y quita la de antes)
    apuntar(id, quiere ? '🔒 Pasado a privado' : '🌐 Pasado a público (catálogo)');
    res.json({ ok: true, privado: quiere, historial: historial()[id] || [] });
  });
  // ---- exportar para un cliente: un paquete (página Paquetes) con este tema, ya en .zip ----
  app.post('/api/estudio/:id/exportar', solo, (req, res) => {
    const id = req.params.id, m = leerMod(id);
    if (!editable(m)) return no(res, 'Duplica el tema primero');
    if (!PAQUETES) return no(res, 'Paquetes no está disponible');
    const cliente = txt(req.body?.cliente, 60); if (!cliente) return no(res, 'Escribe el nombre del cliente');
    const e = BORR.get(id) || limpiarEstudio(m.estudio);
    const css = cssCompleto(id, e).split('d-' + id).join('TEMA');
    const imgs = Object.values(imagenes(id)).map(f => path.join(carpeta(id), f));
    try {
      const pid = PAQUETES.crearDesdeTema({ nombre: m.nombre, cliente, css, imagenes: imgs });
      const r = PAQUETES.exportar(pid);
      apuntar(id, `Exportado para ${cliente}`);
      res.json({ ...r, paquete: pid, historial: historial()[id] || [] });
    } catch (err) { no(res, err.message); }
  });
};

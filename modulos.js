// ---------- Módulos: temas, packs de sonido, overlays y complementos que se descargan aparte ----------
// Catálogo: el que va dentro de la app (catalogo/) + el de internet (la versión «catalogo» de tu repositorio de GitHub:
// catalogo.json, los .zip y las vistas). El de internet se mira al abrir y cada 6 horas: así subes temas, overlays o
// paquetes nuevos sin sacar otra versión de la app. Todo es gratis: la app vive de donaciones y de paquetes hechos a medida.
const fs = require('fs');
const path = require('path');
const express = require('express');
const AdmZip = require('adm-zip');
const ED = require('./public/overlay/escena-diseno.js');

const ID_OK = /^[a-z0-9][a-z0-9-]{1,40}$/;
const crypto = require('crypto');
const nums = v => String(v || '').split('.').map(n => parseInt(n, 10) || 0);
const masNueva = (a, b) => { const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

module.exports = function modulos(app, { DATA_DIR, SOUND_DIR, ROOT, broadcast }) {
  const MOD_DIR = path.join(DATA_DIR, 'modulos');
  const CAT_DIR = process.env.CATALOGO_DIR || path.join(ROOT, 'catalogo');
  fs.mkdirSync(MOD_DIR, { recursive: true }); fs.mkdirSync(SOUND_DIR, { recursive: true });
  // el tema Digital se llamaba «lcd»: si estaba instalado con ese nombre, pasa a «digital»
  try {
    const viejo = path.join(MOD_DIR, 'lcd'), nuevo = path.join(MOD_DIR, 'digital');
    if (fs.existsSync(viejo) && !fs.existsSync(nuevo)) {
      fs.renameSync(viejo, nuevo);
      const f = path.join(nuevo, 'modulo.json'), m = JSON.parse(fs.readFileSync(f, 'utf8'));
      m.id = 'digital'; fs.writeFileSync(f, JSON.stringify(m, null, 1));
    }
  } catch {}

  // todo desbloqueado para todos (ya no hay Premium); se deja para las partes que aún lo preguntan
  const esPremium = () => true;

  // ---- catálogo e instalados ----
  // ---- catálogo de internet: https://github.com/<repo>/releases/download/catalogo/<archivo> ----
  const REPO = process.env.SL_REPO || require('./package.json').actualizaciones?.github || '';
  const REMOTO = process.env.SL_CATALOGO_URL || (/^[\w.-]+\/[\w.-]+$/.test(REPO) ? `https://github.com/${REPO}/releases/download/catalogo/` : '');
  const CACHE = path.join(DATA_DIR, 'catalogo-internet'); fs.mkdirSync(CACHE, { recursive: true });
  const leerJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')).modulos || []; } catch { return []; } };
  async function refrescarRemoto() {
    if (!REMOTO) return;
    try {
      const r = await fetch(REMOTO + 'catalogo.json', { headers: { 'User-Agent': 'AlAire' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return;
      const txt = await r.text(), d = JSON.parse(txt);
      if (!Array.isArray(d.modulos)) return;
      const antes = fs.existsSync(path.join(CACHE, 'catalogo.json')) ? fs.readFileSync(path.join(CACHE, 'catalogo.json'), 'utf8') : '';
      if (antes !== txt) { fs.writeFileSync(path.join(CACHE, 'catalogo.json'), txt); broadcast({ type: 'modulos' }); }
    } catch {} // sin internet: se usa lo último que se bajó
  }
  if (REMOTO) { setTimeout(refrescarRemoto, 5000); setInterval(refrescarRemoto, 6 * 3600e3); }
  // el de dentro de la app + el de internet (si los dos traen el mismo, gana el de versión más nueva)
  const leerCatalogo = () => {
    const mapa = new Map(leerJson(path.join(CAT_DIR, 'catalogo.json')).map(m => [m.id, m]));
    for (const m of leerJson(path.join(CACHE, 'catalogo.json'))) {
      if (!ID_OK.test(m.id || '')) continue;
      const ya = mapa.get(m.id);
      if (!ya || !masNueva(ya.version, m.version)) mapa.set(m.id, { ...m, _internet: true });
    }
    return [...mapa.values()];
  };
  // el archivo (zip o vista) de un módulo del catálogo: el de la app, o el de internet (se baja una vez y se guarda)
  async function archivo(m, tipo) {
    const nombre = path.basename(tipo === 'vista' ? m.vista : m.paquete);
    if (!m._internet) return path.join(CAT_DIR, tipo === 'vista' ? 'vistas' : 'paquetes', nombre);
    const f = path.join(CACHE, nombre);
    const valido = () => { try { const b = fs.readFileSync(f); return tipo === 'vista' || ((!m.tamano || b.length === m.tamano) && (!m.sha256 || crypto.createHash('sha256').update(b).digest('hex') === m.sha256)); } catch { return false; } };
    if (valido()) return f;
    const r = await fetch(REMOTO + encodeURIComponent(nombre), { headers: { 'User-Agent': 'AlAire' }, signal: AbortSignal.timeout(10 * 60e3) });
    if (!r.ok) throw new Error('No se pudo descargar (' + r.status + '). ¿Hay internet?');
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > 300 * 1024 * 1024) throw new Error('Archivo demasiado grande');
    fs.writeFileSync(f, b);
    if (!valido()) { fs.rmSync(f, { force: true }); throw new Error('El archivo llegó incompleto; vuelve a intentarlo'); }
    return f;
  };
  const manifiesto = id => { try { return JSON.parse(fs.readFileSync(path.join(MOD_DIR, id, 'modulo.json'), 'utf8')); } catch { return null; } };
  const instalados = () => fs.readdirSync(MOD_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory() && ID_OK.test(d.name)).map(d => manifiesto(d.name)).filter(Boolean);

  // ---- instalar desde un .zip (catálogo o importado) ----
  function instalarZip(buffer, idEsperado) {
    const zip = new AdmZip(buffer);
    const entrada = zip.getEntry('modulo.json');
    if (!entrada) throw new Error('El archivo no es un módulo (falta modulo.json)');
    const m = JSON.parse(entrada.getData().toString('utf8'));
    if (!ID_OK.test(m.id || '')) throw new Error('Identificador de módulo no válido');
    if (idEsperado && m.id !== idEsperado) throw new Error('El paquete no coincide con el catálogo');
    if (!['tema', 'sonidos', 'overlay', 'complemento', 'escena', 'paquete'].includes(m.tipo)) throw new Error('Tipo de módulo desconocido');
    // escenas (paquetes para clientes): solo imágenes, vídeos y letras; el diseño se limpia antes de guardarlo
    // paquetes (todo el estilo: tema, alertas y pantallas): además su tema.css y los archivos de las alertas
    const ESCENA_OK = /^(fuentes\/[\w.\- ]{1,80}\.(ttf|otf|woff2?|css)|[\w.\- ]{1,80}\.(png|jpe?g|gif|webp|webm|mp4)|tema\.css|alertas\/[\w.\- ]{1,80}\.(png|jpe?g|gif|webp|webm|mp4)|sonidos\/[\w.\- ]{1,80}\.(mp3|ogg|wav|m4a))$/i;
    const esPaquete = m.tipo === 'escena' || m.tipo === 'paquete';
    if (esPaquete) {
      m.escena = ED.limpiar(m.escena);
      m.nombre = String(m.nombre || m.escena.nombre).replace(/[<>]/g, '').slice(0, 60);
      m.version = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(String(m.version || '')) ? m.version : '1.0.0';
    }
    // los complementos llevan código: solo los del catálogo oficial (firmados más adelante), nunca importados a mano
    if (m.tipo === 'complemento' && !idEsperado) throw new Error('Los complementos solo se instalan desde la tienda');
    const destino = path.join(MOD_DIR, m.id);
    quitar(m.id);
    fs.mkdirSync(destino, { recursive: true });
    for (const e of zip.getEntries()) {
      if (e.isDirectory) continue;
      if (esPaquete && e.entryName !== 'modulo.json' && !ESCENA_OK.test(e.entryName)) continue;
      if (esPaquete && e.entryName === 'tema.css') { fs.mkdirSync(destino, { recursive: true }); fs.writeFileSync(path.join(destino, 'tema.css'), ED.limpiarCss(e.getData().toString('utf8'))); continue; }
      const ruta = path.resolve(destino, e.entryName);
      if (!ruta.startsWith(destino + path.sep)) throw new Error('Ruta no permitida dentro del módulo'); // evita escribir fuera
      // en temas, sonidos y overlays de terceros no dejamos código del lado del servidor
      fs.mkdirSync(path.dirname(ruta), { recursive: true });
      fs.writeFileSync(ruta, e.getData());
    }
    if (esPaquete) fs.writeFileSync(path.join(destino, 'modulo.json'), JSON.stringify(m, null, 1));
    // packs de sonido: sus archivos aparecen en «Tus sonidos» como «pack--nombre.mp3»
    if (m.tipo === 'sonidos') {
      const dir = path.join(destino, 'sonidos');
      if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (/\.(mp3|ogg|wav|m4a)$/i.test(f)) fs.copyFileSync(path.join(dir, f), path.join(SOUND_DIR, `${m.id}--${f}`));
    }
    broadcast({ type: 'modulos' });
    return m;
  }
  function quitar(id) {
    if (!ID_OK.test(id)) return;
    fs.rmSync(path.join(MOD_DIR, id), { recursive: true, force: true });
    for (const f of fs.readdirSync(SOUND_DIR)) if (f.startsWith(id + '--')) fs.rmSync(path.join(SOUND_DIR, f), { force: true });
  }

  // ---- API ----
  app.get('/api/modulos', (req, res) => {
    const inst = new Map(instalados().map(m => [m.id, m]));
    const cat = leerCatalogo().map(m => ({ ...m, premium: false, instalado: inst.get(m.id)?.version || null,
      actualizar: !!(inst.get(m.id) && inst.get(m.id).version !== m.version) }));
    // también los importados a mano que no están en el catálogo
    for (const m of inst.values()) if (!cat.find(c => c.id === m.id)) cat.push({ ...m, instalado: m.version, importado: true });
    res.json({ modulos: cat });
  });
  app.get('/api/modulos/instalados', (req, res) => res.json(instalados()));
  app.get('/api/modulos/vista/:id', async (req, res) => { // imagen de vista previa del catálogo
    const m = leerCatalogo().find(x => x.id === req.params.id);
    if (!m || !m.vista) return res.status(404).end();
    try { res.sendFile(await archivo(m, 'vista')); } catch { res.status(404).end(); }
  });
  app.post('/api/modulos/:id/instalar', async (req, res) => {
    const m = leerCatalogo().find(x => x.id === req.params.id);
    if (!m) return res.status(404).json({ error: 'No está en el catálogo' });
    if (m.tipo === 'complemento' && m.proximamente) return res.status(400).json({ error: 'Todavía no está disponible' });
    try {
      const zip = fs.readFileSync(await archivo(m, 'paquete'));
      res.json({ ok: true, modulo: instalarZip(zip, m.id) });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  // ---- vista previa SIN instalar: se lee directamente del .zip del catálogo ----
  // (con licencia o sin ella: ver antes de comprar). Más adelante el portero dará un zip «de muestra».
  const zips = new Map();
  const zipDe = async id => {
    const m = leerCatalogo().find(x => x.id === id);
    if (!m || !m.paquete) return null;
    let f; try { f = await archivo(m, 'paquete'); } catch { return null; }
    const st = fs.statSync(f, { throwIfNoEntry: false }); if (!st) return null;
    const c = zips.get(id);
    if (c && c.t === st.mtimeMs) return c.zip;
    const zip = new AdmZip(f); zips.set(id, { zip, t: st.mtimeMs }); return zip;
  };
  const SEGURO = /\.(html|css|js|json|mp3|ogg|wav|m4a|png|jpe?g|gif|webp|svg|woff2?)$/i;
  // /overlay/muestra/<id>/overlay.html → así sus rutas «../../estilo.css» funcionan igual que instalado
  app.use('/overlay/muestra', async (req, res, next) => {
    const [, id, ...resto] = decodeURIComponent(req.path).split('/');
    const nombre = resto.join('/');
    if (!ID_OK.test(id || '') || !SEGURO.test(nombre) || nombre.includes('..')) return next();
    const e = (await zipDe(id))?.getEntry(nombre);
    if (!e) return res.status(404).end();
    res.type(path.extname(nombre)).set('Cache-Control', 'no-store').send(e.getData());
  });
  // qué trae el paquete: su manifiesto completo y la lista de archivos
  app.get('/api/modulos/:id/contenido', async (req, res) => {
    const zip = await zipDe(req.params.id);
    if (!zip) return res.status(404).json({ error: 'Sin paquete' });
    let modulo = null; try { modulo = JSON.parse(zip.getEntry('modulo.json').getData().toString('utf8')); } catch {}
    const archivos = zip.getEntries().filter(e => !e.isDirectory).map(e => ({ nombre: e.entryName, tamano: e.header.size }));
    res.json({ modulo, archivos });
  });
  app.post('/api/modulos/:id/quitar', (req, res) => { quitar(req.params.id); broadcast({ type: 'modulos' }); res.json({ ok: true }); });
  // importar un .zip comprado suelto (overlay personalizado, tema…)
  app.post('/api/modulos/importar', express.raw({ type: '*/*', limit: '300mb' }), (req, res) => {
    try { res.json({ ok: true, modulo: instalarZip(req.body) }); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  // para otras partes de la app (p. ej. el lector de chat)
  return { esPremium, instalarZip, instalados, instalado: id => ID_OK.test(id) && fs.existsSync(path.join(MOD_DIR, id, 'modulo.json')) };
};

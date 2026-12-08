// ---------- Paquetes para clientes (solo en la versión MÍO) ----------
// Cada paquete es un proyecto en datos/paquetes/<id>/ (proyecto.json + archivos/ con los fondos, GIF y vídeos).
// «Exportar» hace un .zip (módulo de tipo «escena») en Documentos\AlAire - Paquetes para clientes, listo para mandar.
// El cliente lo instala en Módulos → Importar .zip y lo elige en Directo → Pantallas.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const express = require('express');
const AdmZip = require('adm-zip');
const { spawn } = require('child_process');
const ED = require('./public/overlay/escena-diseno.js');

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;

module.exports = function paquetes({ app, DATA_DIR, MODULOS, DIRECTO, esEstePC }) {
  const DIR = path.join(DATA_DIR, 'paquetes'); fs.mkdirSync(DIR, { recursive: true });
  const FUENTES = path.join(DATA_DIR, 'fuentes');
  const carpeta = id => path.join(DIR, id);
  const archivos = id => path.join(DIR, id, 'archivos');
  const leer = id => { if (!ID.test(id || '')) return null; try { return JSON.parse(fs.readFileSync(path.join(carpeta(id), 'proyecto.json'), 'utf8')); } catch { return null; } };
  const guardar = (id, p) => { fs.mkdirSync(archivos(id), { recursive: true }); fs.writeFileSync(path.join(carpeta(id), 'proyecto.json'), JSON.stringify(p, null, 1)); };
  const slug = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'paquete';
  const nombreArchivo = t => String(t || '').replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Paquete';
  const lista = () => fs.readdirSync(DIR, { withFileTypes: true }).filter(d => d.isDirectory() && ID.test(d.name)).map(d => {
    const p = leer(d.name); if (!p) return null;
    let t = 0; try { t = fs.statSync(path.join(carpeta(d.name), 'proyecto.json')).mtimeMs; } catch {}
    const h = p.formatos?.h || {};
    return { id: d.name, nombre: p.nombre, cliente: p.cliente, version: p.version, cambiado: t, fondo: ED.fondoDe(ED.limpiar(p).formatos.h, 'empezando'), piezas: (h.piezas || []).length };
  }).filter(Boolean).sort((a, b) => b.cambiado - a.cambiado);
  // dónde se guardan los .zip para mandar
  const SALIDA = () => {
    if (process.env.SL_PAQUETES_SALIDA) return process.env.SL_PAQUETES_SALIDA; // solo para pruebas
    const docs = ['Documents', 'Documentos'].map(d => path.join(os.homedir(), d)).find(d => fs.existsSync(d)) || os.homedir();
    const antes = path.join(docs, 'Stream Launcher - Paquetes para clientes'); // nombre antiguo de la app: si ya existe, se sigue usando
    return fs.existsSync(antes) ? antes : path.join(docs, 'AlAire - Paquetes para clientes');
  };
  const proyecto = (req, res) => { const p = leer(req.params.id); if (!p) res.status(404).json({ error: 'Ese paquete no existe' }); return p; };

  app.get('/api/paquetes', (req, res) => res.json({ paquetes: lista(), carpeta: SALIDA() }));
  // nuevo (o copia de otro: para reutilizar un diseño con otro cliente)
  app.post('/api/paquetes', (req, res) => {
    const desde = req.body?.desde ? leer(req.body.desde) : null;
    const nombre = String(req.body?.nombre || (desde ? desde.nombre + ' (copia)' : 'Paquete nuevo')).slice(0, 60);
    const id = slug(nombre) + '-' + crypto.randomBytes(2).toString('hex');
    const p = ED.limpiar({ ...(desde || ED.porDefecto()), nombre, version: '1.0.0', cliente: desde ? '' : req.body?.cliente });
    guardar(id, p);
    if (desde) fs.cpSync(archivos(req.body.desde), archivos(id), { recursive: true });
    res.json({ ok: true, id, proyecto: p });
  });
  app.get('/api/paquetes/:id', (req, res) => {
    const p = proyecto(req, res); if (!p) return;
    const lis = fs.existsSync(archivos(req.params.id)) ? fs.readdirSync(archivos(req.params.id)).filter(f => ED.ARCHIVO.test(f)) : [];
    res.json({ proyecto: ED.limpiar(p), archivos: lis });
  });
  app.post('/api/paquetes/:id', (req, res) => {
    const p = proyecto(req, res); if (!p) return;
    const n = ED.limpiar({ ...req.body?.proyecto, version: p.version });
    guardar(req.params.id, p.exportado ? { ...n, exportado: p.exportado } : n); res.json({ ok: true, proyecto: n }); // sin perder si ya se exportó (para subir la versión)
  });
  app.delete('/api/paquetes/:id', (req, res) => {
    if (!leer(req.params.id)) return res.status(404).json({ error: 'Ese paquete no existe' });
    fs.rmSync(carpeta(req.params.id), { recursive: true, force: true }); res.json({ ok: true });
  });

  // ---- fondos, GIF y vídeos del paquete ----
  const MAGIA = b => {
    const h = b.subarray(0, 12), t = h.toString('latin1');
    if (h[0] === 0x89 && t.slice(1, 4) === 'PNG') return 'png';
    if (h[0] === 0xff && h[1] === 0xd8) return 'jpg';
    if (t.startsWith('GIF8')) return 'gif';
    if (t.startsWith('RIFF') && t.slice(8, 12) === 'WEBP') return 'webp';
    if (h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3) return 'webm';
    if (t.slice(4, 8) === 'ftyp') return 'mp4';
    return '';
  };
  app.post('/api/paquetes/:id/archivo', express.raw({ type: () => true, limit: '200mb' }), (req, res) => {
    const p = proyecto(req, res); if (!p) return;
    if (!req.body?.length) return res.status(400).json({ error: 'Archivo vacío' });
    const tipo = MAGIA(req.body);
    if (!tipo) return res.status(400).json({ error: 'Tiene que ser una imagen (PNG, JPG, GIF, WebP) o un vídeo (WebM, MP4)' });
    let base = String(req.query.nombre || 'archivo').replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^\w.\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'archivo';
    const ext = tipo === 'jpg' ? 'jpg' : tipo;
    let f = `${base}.${ext}`, i = 2;
    while (fs.existsSync(path.join(archivos(req.params.id), f))) f = `${base}-${i++}.${ext}`;
    fs.mkdirSync(archivos(req.params.id), { recursive: true });
    fs.writeFileSync(path.join(archivos(req.params.id), f), req.body);
    res.json({ ok: true, archivo: f });
  });
  app.get('/api/paquetes/:id/archivo/:f', (req, res) => {
    const f = path.basename(String(req.params.f || ''));
    if (!ID.test(req.params.id) || !ED.ARCHIVO.test(f)) return res.status(404).end();
    res.sendFile(path.join(archivos(req.params.id), f), e => e && !res.headersSent && res.status(404).end());
  });

  // ---- el .zip para el cliente ----
  // el CSS de un tema propio se escribe con «html.TEMA …»: aquí TEMA pasa a ser la clase del paquete (d-<id>)
  const cssTema = (id, css) => ED.limpiarCss(css).replace(/\bTEMA\b/g, 'd-' + id);
  const imagenesCss = css => [...String(css || '').matchAll(/url\(\s*['"]?([\w.\- ]{1,80}\.(png|jpe?g|gif|webp))['"]?\s*\)/gi)].map(x => x[1]);
  function hacerZip(id, p) {
    const zip = new AdmZip(), q = ED.limpiar(p);
    const faltan = [];
    for (const f of ED.archivosDe(q)) {
      const r = path.join(archivos(id), f);
      if (fs.existsSync(r)) zip.addFile(f, fs.readFileSync(r)); else faltan.push(f);
    }
    // tus letras: van dentro, así el cliente las ve aunque no las tenga
    const css = [];
    for (const fu of ED.fuentesDe(q)) {
      const f = fu.slice(2), r = path.join(FUENTES, f);
      if (!fs.existsSync(r)) { faltan.push(f); continue; }
      zip.addFile('fuentes/' + f, fs.readFileSync(r));
      const fmt = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' }[f.split('.').pop().toLowerCase()];
      css.push(`@font-face{font-family:"SLP ${f.replace(/\.[^.]+$/, '')}";src:url("${encodeURIComponent(f)}") format("${fmt}");font-display:block;}`);
    }
    if (css.length) zip.addFile('fuentes/fuentes.css', Buffer.from(css.join('\n')));
    // tema propio: su CSS (con «TEMA» cambiado por el nombre del paquete) y las imágenes que use
    if (q.tema.incluir && q.tema.base === 'propio') {
      zip.addFile('tema.css', Buffer.from(cssTema(id, q.tema.css)));
      for (const f of imagenesCss(q.tema.css)) { const r = path.join(archivos(id), f); if (fs.existsSync(r) && !zip.getEntry(f)) zip.addFile(f, fs.readFileSync(r)); }
    }
    // alertas: sus imágenes o GIF propios y sus sonidos subidos
    if (q.alertas) for (const t of Object.values(q.alertas.tipos)) {
      if (t.media === 'propia' && t.archivo && !zip.getEntry('alertas/' + t.archivo)) {
        const r = path.join(DATA_DIR, 'recompensas', t.archivo); if (fs.existsSync(r)) zip.addFile('alertas/' + t.archivo, fs.readFileSync(r)); else faltan.push(t.archivo);
      }
      if (/^f:/.test(t.sonido)) {
        const f = t.sonido.slice(2), r = path.join(DATA_DIR, 'sonidos', f);
        if (/\.(mp3|ogg|wav|m4a)$/i.test(f) && fs.existsSync(r) && !zip.getEntry('sonidos/' + f)) zip.addFile('sonidos/' + f, fs.readFileSync(r));
      }
    }
    const para = q.cliente ? ` para ${q.cliente}` : '', hay = ED.contenidoDe(q);
    const lleva = [hay.tema && 'el estilo de los overlays', hay.alertas && 'las alertas', hay.pantallas && 'las pantallas de inicio, pausa y fin'].filter(Boolean);
    zip.addFile('modulo.json', Buffer.from(JSON.stringify({
      id, nombre: q.nombre, tipo: 'paquete', version: q.version, autor: q.autor || 'Hecho a medida', premium: false,
      descripcion: `Paquete hecho a medida${para}: ${lleva.length > 1 ? lleva.slice(0, -1).join(', ') + ' y ' + lleva.at(-1) : lleva[0]}.`,
      fondo: 'linear-gradient(135deg,#1e1b4b,#7c3aed)', escena: q,
    }, null, 1)));
    return { buffer: zip.toBuffer(), faltan };
  }
  const subir = v => { const [a, b, c] = v.split('.').map(Number); return `${a}.${b}.${c + 1}`; };
  // guarda el .zip en la carpeta de paquetes (cada exportación sube la versión: el cliente ve que es nueva)
  function exportar(id, nueva = true) {
    const p = leer(id); if (!p) throw new Error('Ese paquete no existe');
    const q = ED.limpiar(p);
    const hay = ED.contenidoDe(q);
    if (!hay.tema && !hay.alertas && !hay.pantallas) throw new Error('El paquete está vacío: ponle un estilo, unas alertas o unas pantallas');
    if (nueva !== false && p.exportado) q.version = subir(q.version);
    const { buffer, faltan } = hacerZip(id, q);
    const dir = SALIDA(); fs.mkdirSync(dir, { recursive: true });
    const nombre = `${nombreArchivo(q.cliente ? q.cliente + ' - ' + q.nombre : q.nombre)} v${q.version}.zip`;
    fs.writeFileSync(path.join(dir, nombre), buffer);
    guardar(id, { ...q, exportado: Date.now() });
    return { ok: true, archivo: path.join(dir, nombre), nombre, carpeta: dir, version: q.version, tamano: buffer.length, faltan };
  }
  app.post('/api/paquetes/:id/exportar', (req, res) => {
    if (!proyecto(req, res)) return;
    try { res.json(exportar(req.params.id, req.body?.nueva)); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  app.get('/api/paquetes/:id/descargar', (req, res) => {
    const p = proyecto(req, res); if (!p) return;
    const q = ED.limpiar(p);
    res.attachment(`${nombreArchivo(q.nombre)} v${q.version}.zip`).type('application/zip').send(hacerZip(req.params.id, q).buffer);
  });
  // instalarlo en esta misma app y ponerlo en las pantallas: para verlo en OBS antes de mandarlo
  app.post('/api/paquetes/:id/probar', (req, res) => {
    const p = proyecto(req, res); if (!p) return;
    try {
      const m = MODULOS.instalarZip(hacerZip(req.params.id, ED.limpiar(p)).buffer);
      res.json({ ok: true, id: m.id }); // la página lo «usa» después con /api/paquete/aplicar (así se puede deshacer)
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  // vista previa del tema propio en el editor (sin instalar): /overlay/paquete-vista/<id>/tema.css y sus imágenes
  app.get('/overlay/paquete-vista/:id/:f', (req, res) => {
    const p = leer(req.params.id); if (!p) return res.status(404).end();
    const f = path.basename(String(req.params.f || ''));
    if (f === 'tema.css') return res.type('text/css').set('Cache-Control', 'no-store').send(cssTema(req.params.id, ED.limpiar(p).tema.css));
    if (!ED.ARCHIVO.test(f)) return res.status(404).end();
    res.sendFile(path.join(archivos(req.params.id), f), e => e && !res.headersSent && res.status(404).end());
  });
  // abrir un paquete .zip (tuyo o de otro) para editarlo aquí
  app.post('/api/paquetes-importar', express.raw({ type: () => true, limit: '300mb' }), (req, res) => {
    try {
      let zip, m;
      try { zip = new AdmZip(req.body); m = JSON.parse(zip.getEntry('modulo.json').getData().toString('utf8')); } catch { throw new Error('Ese archivo no es un paquete'); }
      if (!['escena', 'paquete'].includes(m.tipo)) throw new Error('Ese .zip no es un paquete (es otro tipo de módulo)');
      const q = ED.limpiar(m.escena);
      if (m.id && q.tema.css) q.tema.css = q.tema.css.split('d-' + m.id).join('TEMA'); // el CSS vuelve a escribirse con «TEMA»
      const id = ID.test(m.id || '') && !leer(m.id) ? m.id : slug(q.nombre) + '-' + crypto.randomBytes(2).toString('hex');
      guardar(id, q);
      for (const e of zip.getEntries()) {
        if (e.isDirectory) continue;
        const n = e.entryName, base = path.basename(n);
        if (ED.ARCHIVO.test(n)) fs.writeFileSync(path.join(archivos(id), base), e.getData());
        else if (/^alertas\/[\w.\- ]{1,80}\.(png|jpe?g|gif|webp|webm|mp4)$/i.test(n)) { fs.mkdirSync(path.join(DATA_DIR, 'recompensas'), { recursive: true }); fs.writeFileSync(path.join(DATA_DIR, 'recompensas', base), e.getData()); }
        else if (/^sonidos\/[\w.\- ]{1,80}\.(mp3|ogg|wav|m4a)$/i.test(n)) { fs.mkdirSync(path.join(DATA_DIR, 'sonidos'), { recursive: true }); fs.writeFileSync(path.join(DATA_DIR, 'sonidos', base), e.getData()); }
        else if (/^fuentes\/[\w.\- ]{1,80}\.(ttf|otf|woff2?)$/i.test(n)) { fs.mkdirSync(FUENTES, { recursive: true }); fs.writeFileSync(path.join(FUENTES, base), e.getData()); }
      }
      res.json({ ok: true, id });
    } catch (e) { res.status(400).json({ error: e.message }); }
  });
  // abrir la carpeta (o señalar el .zip) en el Explorador / Finder: solo desde este PC
  app.post('/api/paquetes-carpeta', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde el PC' });
    const dir = SALIDA(); fs.mkdirSync(dir, { recursive: true });
    const f = req.body?.archivo && path.resolve(String(req.body.archivo));
    const zip = f && f.startsWith(dir + path.sep) && fs.existsSync(f) ? f : null;
    try {
      if (process.platform === 'win32') spawn('explorer.exe', zip ? ['/select,', zip] : [dir], { detached: true, stdio: 'ignore' }).unref();
      else if (process.platform === 'darwin') spawn('open', zip ? ['-R', zip] : [dir], { detached: true, stdio: 'ignore' }).unref();
      else spawn('xdg-open', [dir], { detached: true, stdio: 'ignore' }).unref();
    } catch {}
    res.json({ ok: true });
  });
  // para el Estudio: crea un paquete de cliente con un tema ya hecho (su CSS con «TEMA» y sus imágenes) y lo exporta
  function crearDesdeTema({ nombre, cliente, css, imagenes }) {
    const id = slug(cliente || nombre) + '-' + crypto.randomBytes(2).toString('hex');
    const base = ED.porDefecto();
    const p = ED.limpiar({ ...base, nombre: String(nombre || 'Paquete').slice(0, 60), cliente: String(cliente || '').slice(0, 60), autor: 'AlAire',
      tema: { ...base.tema, incluir: true, base: 'propio', css } });
    guardar(id, p);
    for (const f of imagenes || []) fs.copyFileSync(f, path.join(archivos(id), path.basename(f)));
    return id;
  }
  return { exportar, crearDesdeTema };
};

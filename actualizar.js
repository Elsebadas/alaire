// ---------- Actualizaciones: «Hay una versión nueva» → Actualizar ----------
// Mira las versiones publicadas en GitHub (package.json → actualizaciones.github = "usuario/repositorio").
// Windows: baja el instalador nuevo en segundo plano, comprueba que llegó entero (tamaño y huella SHA-256 que da GitHub)
//          y, cuando la persona pulsa «Actualizar», la app (proceso principal) lo instala sin preguntar nada y se vuelve a abrir.
//          Sus ajustes, overlays y módulos se quedan: están en otra carpeta.
// Mac:     sin firma de Apple no se puede instalar sola: el botón abre la página de descarga.
// Solo en la versión de clientes; la tuya (MIO) la instalas tú a mano.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const nums = v => String(v || '').replace(/^v/i, '').split(/[.-]/).slice(0, 3).map(n => parseInt(n, 10) || 0);
const masNueva = (a, b) => { const x = nums(a), y = nums(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };

module.exports = function actualizar({ app, DATA_DIR, EDICION, broadcast, esEstePC }) {
  const PKG = require('./package.json');
  const VERSION = PKG.version;
  const REPO = process.env.SL_REPO || PKG.actualizaciones?.github || '';
  const API = process.env.SL_GITHUB_API || 'https://api.github.com'; // SL_GITHUB_API solo para pruebas
  const ACTIVO = EDICION !== 'mio' && /^[\w.-]+\/[\w.-]+$/.test(REPO);
  const DIR = path.join(DATA_DIR, 'actualizacion');
  const PLAT = process.platform;
  // estado: 'nada' · 'buscando' · 'nueva' (Mac: hay que descargarla) · 'descargando' · 'lista' · 'error'
  let E = { estado: 'nada', nueva: null, notas: '', pagina: '', progreso: 0, error: '', archivo: '', alSalir: false, mirado: 0 };
  const pub = () => ({ version: VERSION, activo: ACTIVO, plataforma: PLAT, estado: E.estado, nueva: E.nueva, notas: E.notas, pagina: E.pagina,
    progreso: E.progreso, error: E.error, alSalir: E.alSalir, mirado: E.mirado, puedeInstalar: PLAT === 'win32' && E.estado === 'lista' && !!process.parentPort });
  const cambio = () => broadcast({ type: 'actualizacion', actualizacion: pub() });

  // qué archivo de la versión publicada es para este PC
  function elegir(assets) {
    if (PLAT === 'win32') return assets.find(a => /Setup.*\.exe$/i.test(a.name) && !/MIO/i.test(a.name));
    if (PLAT === 'darwin') return assets.find(a => /mac.*\.zip$/i.test(a.name) && a.name.includes(process.arch === 'arm64' ? 'arm64' : 'x64')) || assets.find(a => /mac.*\.zip$/i.test(a.name));
    return null;
  }

  async function buscar() {
    if (!ACTIVO || ['buscando', 'descargando'].includes(E.estado)) return;
    if (E.estado === 'lista') return; // ya bajada: no hace falta mirar otra vez
    E.estado = 'buscando'; E.error = ''; cambio();
    try {
      const r = await fetch(`${API}/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'AlAire' }, signal: AbortSignal.timeout(15000) });
      if (r.status === 404) { E.estado = 'nada'; return; } // aún no hay ninguna versión publicada
      if (!r.ok) throw new Error('GitHub contestó ' + r.status);
      const rel = await r.json();
      E.mirado = Date.now();
      if (!masNueva(rel.tag_name, VERSION)) { E.estado = 'nada'; E.nueva = null; return; }
      E.nueva = String(rel.tag_name).replace(/^v/i, ''); E.notas = String(rel.body || '').slice(0, 3000); E.pagina = rel.html_url || `https://github.com/${REPO}/releases/latest`;
      const a = elegir(rel.assets || []);
      if (PLAT !== 'win32' || !a) { E.estado = 'nueva'; return; } // Mac (o sin instalador para este PC): se descarga desde su página
      await descargar(a);
    } catch (e) { E.estado = 'error'; E.error = e.message; }
    finally { if (E.estado === 'buscando') E.estado = 'nada'; cambio(); }
  }

  async function descargar(a) {
    fs.mkdirSync(DIR, { recursive: true });
    const nombre = path.basename(a.name).replace(/[^\w .()-]/g, '_'), final = path.join(DIR, nombre), parte = final + '.parte';
    const huella = /^sha256:([a-f0-9]{64})$/i.exec(a.digest || '')?.[1];
    const ok = f => { try { const st = fs.statSync(f); return st.size === a.size && (!huella || crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') === huella.toLowerCase()); } catch { return false; } };
    // los instaladores viejos se borran
    for (const f of fs.readdirSync(DIR)) if (f !== nombre) fs.rmSync(path.join(DIR, f), { force: true });
    if (ok(final)) { E.archivo = final; E.estado = 'lista'; E.progreso = 1; return; }
    E.estado = 'descargando'; E.progreso = 0; cambio();
    const r = await fetch(a.browser_download_url, { headers: { 'User-Agent': 'AlAire' }, signal: AbortSignal.timeout(30 * 60e3) });
    if (!r.ok || !r.body) throw new Error('No se pudo descargar (' + r.status + ')');
    const out = fs.createWriteStream(parte); let bajado = 0, ultimo = 0;
    for await (const trozo of r.body) {
      out.write(trozo); bajado += trozo.length; E.progreso = a.size ? bajado / a.size : 0;
      if (Date.now() - ultimo > 1000) { ultimo = Date.now(); cambio(); }
    }
    await new Promise((res, rej) => out.end(e => e ? rej(e) : res()));
    if (!ok(parte)) { fs.rmSync(parte, { force: true }); throw new Error('El instalador llegó incompleto o no coincide; se volverá a intentar'); }
    fs.renameSync(parte, final);
    E.archivo = final; E.estado = 'lista'; E.progreso = 1;
  }

  app.get('/api/actualizacion', (req, res) => res.json(pub()));
  app.post('/api/actualizacion/buscar', async (req, res) => { if (E.estado === 'error') E.estado = 'nada'; await buscar(); res.json(pub()); });
  // instalar: lo hace la app (proceso principal), que es quien puede cerrarse y abrir el instalador
  app.post('/api/actualizacion/instalar', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Se actualiza desde el PC del directo' });
    if (!(PLAT === 'win32' && E.estado === 'lista' && E.archivo)) return res.status(400).json({ error: 'No hay ninguna actualización lista' });
    if (!process.parentPort) return res.status(400).json({ error: 'Abre AlAire con su icono para actualizar' });
    const cuando = req.body?.cuando === 'alSalir' ? 'alSalir' : 'ahora';
    E.alSalir = cuando === 'alSalir'; cambio();
    process.parentPort.postMessage({ tipo: 'actualizar', archivo: E.archivo, cuando });
    res.json({ ok: true, cuando });
  });

  if (ACTIVO) { setTimeout(buscar, 20e3); setInterval(buscar, 6 * 3600e3); } // al abrir (sin molestar al arrancar) y cada 6 horas
  return { pub, REPO, ACTIVO };
};

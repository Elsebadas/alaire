// ---------- Usar un paquete instalado: pone de una vez su estilo de overlays, sus alertas y sus pantallas ----------
// Antes guarda lo que tenías (datos/antes-del-paquete.json) para poder volver con «Volver a lo de antes».
// Después el streamer lo puede cambiar todo como siempre (otro tema, otros colores, otras alertas…): son ajustes normales.
const fs = require('fs');
const path = require('path');
const ED = require('./public/overlay/escena-diseno.js');

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
const AJ = ['c1', 'c2', 'cfondo', 'ctexto', 'fuente', 'fuentet'];

module.exports = function paqueteAplicar({ app, config, saveConfig, broadcast, ALERTAS, DIRECTO, DATA_DIR }) {
  const MOD_DIR = path.join(DATA_DIR, 'modulos'), ANTES = path.join(DATA_DIR, 'antes-del-paquete.json');
  const leerMod = id => { try { return JSON.parse(fs.readFileSync(path.join(MOD_DIR, id, 'modulo.json'), 'utf8')); } catch { return null; } };

  // el tema de los overlays está en los enlaces de la escena (los hace la página Overlays): los rehacemos con el tema nuevo
  function ponerTema(t) {
    const ui = config.overlayUI = config.overlayUI || {}; ui.controls = ui.controls || {};
    ui.controls[':diseno'] = t.diseno;
    for (const k of AJ) ui.controls[':' + k] = k === 'fuente' ? (t.fuente || 'moderna') : String(t[k] || '').replace(/^#/, ''); // los colores, sin «#», como los guarda Overlays
    ui.porTema = { ...(ui.porTema || {}), [t.diseno]: Object.fromEntries(AJ.map(k => [k, ui.controls[':' + k]])) };
    if (t.camEstilo) ui.controls['camara:estilo'] = t.camEstilo; // «Como mis overlays»: el marco de la cámara que trae el paquete
    const conTema = src => {
      const [ruta, q = ''] = src.split('?'), p = new URLSearchParams(q);
      if (t.diseno && t.diseno !== 'clasico') p.set('diseno', t.diseno); else p.delete('diseno');
      for (const k of AJ) { const v = t[k] && !(k === 'fuente' && t[k] === 'moderna') ? String(t[k]).replace(/^#/, '') : ''; if (v) p.set(k, v); else p.delete(k); }
      if (t.camEstilo && /\/overlay\/camara\.html/.test(ruta)) { if (t.camEstilo === 'degradado') p.delete('estilo'); else p.set('estilo', t.camEstilo); }
      const s = p.toString(); return s ? `${ruta}?${s}` : ruta;
    };
    if (config.escena) for (const f of ['h', 'v']) (config.escena[f] || []).forEach(o => { if (!/\/overlay\/imagen\.html/.test(o.src)) o.src = conTema(o.src); });
    saveConfig(); if (config.escena) broadcast({ type: 'escena', escena: config.escena });
  }
  const temaActual = () => {
    const c = config.overlayUI?.controls || {};
    return { diseno: c[':diseno'] || 'clasico', ...Object.fromEntries(AJ.map(k => [k, c[':' + k] || ''])), camEstilo: c['camara:estilo'] || 'degradado' };
  };
  // los archivos de las alertas (imágenes y sonidos propios) pasan a tus carpetas, como si los hubieras subido tú
  function copiarArchivos(id) {
    for (const [sub, dest] of [['alertas', path.join(DATA_DIR, 'recompensas')], ['sonidos', path.join(DATA_DIR, 'sonidos')]]) {
      const dir = path.join(MOD_DIR, id, sub); if (!fs.existsSync(dir)) continue;
      fs.mkdirSync(dest, { recursive: true });
      for (const f of fs.readdirSync(dir)) fs.copyFileSync(path.join(dir, f), path.join(dest, f));
    }
    // sus letras propias también, para que salgan en las alertas y los overlays
    const fu = path.join(MOD_DIR, id, 'fuentes'), dest = path.join(DATA_DIR, 'fuentes');
    if (fs.existsSync(fu)) { fs.mkdirSync(dest, { recursive: true }); for (const f of fs.readdirSync(fu)) if (/\.(ttf|otf|woff2?)$/i.test(f)) fs.copyFileSync(path.join(fu, f), path.join(dest, f)); }
  }

  // el diseño de las alertas del paquete, pero con lo tuyo de cada aviso: si está activo, sus textos, tu imagen y tu sonido subidos
  function conTusTextos(nuevo, mio) {
    const r = { ...nuevo, tema: '', tipos: { ...(nuevo.tipos || {}) }, plat: { ...(nuevo.plat || {}) } }; // tema '' = el mismo que los overlays
    const tuyo = (base, m) => {
      const t = { ...(base || {}), on: m.on, etiqueta: m.etiqueta || base?.etiqueta || '', titulo: m.titulo || base?.titulo || '', mensaje: m.mensaje || base?.mensaje || '' }; // vacío = no escribiste nada: va el del paquete
      if (m.media === 'propia' && m.archivo) Object.assign(t, { media: 'propia', archivo: m.archivo });
      if (/^f:/.test(m.sonido || '')) Object.assign(t, { sonido: m.sonido, volumen: m.volumen });
      return t;
    };
    const paq = { ...r.tipos }; // el diseño del paquete, antes de ponerle lo tuyo
    for (const [k, m] of Object.entries(mio?.tipos || {})) r.tipos[k] = tuyo(paq[k], m);
    // lo que hiciste aparte para una plataforma (p. ej. solo Kick): el diseño del paquete con tus textos e imágenes de esa plataforma
    for (const [pl, x] of Object.entries(mio?.plat || {})) if (x?.propio)
      r.plat[pl] = { propio: true, tipos: Object.fromEntries(Object.entries(x.tipos || {}).map(([k, m]) => [k, tuyo(nuevo.plat?.[pl]?.tipos?.[k] || paq[k], m)])) };
    return r;
  }
  app.get('/api/paquete', (req, res) => {
    let antes = null; try { antes = JSON.parse(fs.readFileSync(ANTES, 'utf8')); } catch {}
    res.json({ actual: config.paqueteActual || '', nombre: config.paqueteActual ? leerMod(config.paqueteActual)?.nombre || '' : '', puedeDeshacer: !!antes });
  });
  app.post('/api/paquete/aplicar', (req, res) => {
    const id = String(req.body?.id || ''), m = ID.test(id) ? leerMod(id) : null;
    if (!m || !['paquete', 'escena'].includes(m.tipo)) return res.status(404).json({ error: 'Ese paquete no está instalado' });
    const d = ED.limpiar(m.escena), hay = ED.contenidoDe(d), hecho = [];
    // qué partes poner (sin «partes»: todo lo que traiga) · pantallas: 'hv', 'h' (solo horizontal), 'v' (solo vertical) o '' (no)
    const pa = req.body?.partes && typeof req.body.partes === 'object' ? req.body.partes : { tema: true, alertas: true, pantallas: 'hv' };
    const enP = ['hv', 'h', 'v'].includes(pa.pantallas) ? pa.pantallas : pa.pantallas === true ? 'hv' : '';
    if (!(hay.tema && pa.tema) && !(hay.alertas && pa.alertas) && !(hay.pantallas && enP)) return res.status(400).json({ error: 'No has elegido nada que poner' });
    // lo de antes (solo la primera vez: si aplicas otro paquete encima, «deshacer» vuelve a lo tuyo, no al paquete anterior)
    if (!config.paqueteActual || !fs.existsSync(ANTES))
      fs.writeFileSync(ANTES, JSON.stringify({ tema: temaActual(), alertas: ALERTAS.diseno(), escena: config.pantallaEscena || '', escenaEn: config.pantallaEscenaEn || 'hv', pantEstilo: config.pantallaEstilo || null }, null, 1));
    copiarArchivos(id);
    if (hay.tema && pa.tema) {
      const t = d.tema;
      ponerTema({ diseno: t.base === 'propio' ? id : t.base, c1: t.c1, c2: t.c2, cfondo: t.cfondo, ctexto: t.ctexto, fuente: t.fuente, fuentet: t.fuentet, camEstilo: 'tema' });
      // la pantalla normal, con el tema nuevo: sin el fondo, colores ni letra que hubieras elegido (lo que sale, chat, meta…, se queda)
      if (config.pantallaEstilo) { Object.assign(config.pantallaEstilo, { fondo: 'animado', archivo: '', colores: 'tema', fuente: '', fuentet: '' }); saveConfig(); broadcast({ type: 'pantallaEstilo', estilo: config.pantallaEstilo }); }
      hecho.push('estilo de los overlays');
    }
    if (hay.alertas && pa.alertas) { ALERTAS.poner(conTusTextos(d.alertas, ALERTAS.diseno())); hecho.push('alertas'); }
    if (hay.pantallas && enP) { DIRECTO.ponerEscena(id, enP); hecho.push(enP === 'hv' ? 'pantallas' : enP === 'h' ? 'pantallas en horizontal' : 'pantallas en vertical'); }
    config.paqueteActual = id; saveConfig();
    broadcast({ type: 'paquete', actual: id });
    res.json({ ok: true, hecho });
  });
  app.post('/api/paquete/deshacer', (req, res) => {
    let a; try { a = JSON.parse(fs.readFileSync(ANTES, 'utf8')); } catch { return res.status(400).json({ error: 'No hay nada que deshacer' }); }
    ponerTema(a.tema); ALERTAS.poner(a.alertas); DIRECTO.ponerEscena(a.escena, a.escenaEn);
    if (a.pantEstilo) { config.pantallaEstilo = a.pantEstilo; broadcast({ type: 'pantallaEstilo', estilo: a.pantEstilo }); }
    config.paqueteActual = ''; saveConfig(); fs.rmSync(ANTES, { force: true });
    broadcast({ type: 'paquete', actual: '' });
    res.json({ ok: true });
  });
};

// Estadísticas del directo y patrocinios (todo se queda en este PC: no se envía nada a ningún sitio).
//
// · Estadísticas: cada minuto, si estás en directo, apunta cuántos espectadores tienes en cada plataforma.
//   Así el streamer tiene su «ficha» (horas en directo, media y pico de espectadores) para enseñársela a una marca.
// · Patrocinios: el overlay «Patrocinador» avisa cada vez que sale; se cuenta cuántas veces salió y ante cuánta gente
//   (los espectadores de esa plataforma en ese momento). Es el informe para la marca.
const fs = require('fs');
const path = require('path');

const PLATS = ['tiktok', 'kick', 'twitch', 'youtube'];
const CORTE = 10 * 60e3; // si pasan 10 min sin estar en directo, el siguiente directo es otro

module.exports = function patrocinios({ app, state, DATA_DIR, esEstePC }) {
  const FILE = path.join(DATA_DIR, 'estadisticas.json');
  let D = { sesiones: [], impresiones: {} };
  try { D = { ...D, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
  let gt = null;
  const guardar = () => { clearTimeout(gt); gt = setTimeout(() => { try { fs.writeFileSync(FILE, JSON.stringify(D)); } catch {} }, 2000); };

  const espectadores = p => {
    const v = state[p]?.viewers;
    return typeof v === 'number' && v >= 0 ? v : null;
  };

  // ---- cada minuto: ¿en directo? ----
  function muestra() {
    if (state.demo) return; // el modo prueba no cuenta
    const ahora = Date.now(), vivos = PLATS.filter(p => espectadores(p) !== null);
    if (!vivos.length) return;
    let s = D.sesiones.at(-1);
    if (!s || ahora - s.fin > CORTE) { s = { inicio: ahora, fin: ahora, minutos: 0, pl: {} }; D.sesiones.push(s); }
    s.fin = ahora; s.minutos++;
    for (const p of vivos) {
      const v = espectadores(p), x = s.pl[p] ||= { min: 0, suma: 0, pico: 0 };
      x.min++; x.suma += v; x.pico = Math.max(x.pico, v);
    }
    if (D.sesiones.length > 400) D.sesiones = D.sesiones.slice(-400);
    guardar();
  }
  setInterval(muestra, 60e3);

  // resumen de los últimos N días
  function resumen(dias = 30) {
    const desde = Date.now() - dias * 864e5, ss = D.sesiones.filter(s => s.fin >= desde && s.minutos >= 5);
    const pl = {};
    for (const s of ss) for (const [p, x] of Object.entries(s.pl)) {
      const r = pl[p] ||= { directos: 0, minutos: 0, suma: 0, pico: 0 };
      r.directos++; r.minutos += x.min; r.suma += x.suma; r.pico = Math.max(r.pico, x.pico);
    }
    for (const r of Object.values(pl)) { r.media = r.minutos ? Math.round(r.suma / r.minutos) : 0; delete r.suma; }
    const minutos = ss.reduce((a, s) => a + s.minutos, 0);
    // media total: la suma de las plataformas a la vez (si emites en varias, se suman)
    const mediaTotal = ss.length ? Math.round(ss.reduce((a, s) => a + Object.values(s.pl).reduce((b, x) => b + (x.min ? x.suma / x.min : 0), 0), 0) / ss.length) : 0;
    return { dias, directos: ss.length, horas: Math.round(minutos / 6) / 10, mediaTotal, plataformas: pl,
      ultimos: ss.slice(-20).reverse().map(s => ({ inicio: s.inicio, minutos: s.minutos, pl: Object.fromEntries(Object.entries(s.pl).map(([p, x]) => [p, { media: Math.round(x.suma / x.min), pico: x.pico }])) })) };
  }

  // ---- patrocinador: el overlay avisa cuando sale ----
  const ultima = new Map(); // marca|plataforma → hora (para no contar dos veces la misma salida si el overlay está en dos sitios)
  const nombreOk = m => String(m || '').trim().slice(0, 40);
  app.post('/api/patrocinio/visto', (req, res) => {
    const marca = nombreOk(req.body?.marca), solo = String(req.body?.solo || '').split(',').filter(p => PLATS.includes(p));
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde este PC' });
    if (!marca || state.demo) return res.json({ ok: true, contado: false });
    const plats = solo.length ? solo : PLATS, ahora = Date.now();
    let vistas = 0, alguna = false;
    for (const p of plats) {
      const v = espectadores(p); if (v === null) continue; // solo cuenta en directo
      const k = marca + '|' + p; if (ahora - (ultima.get(k) || 0) < 45e3) continue;
      ultima.set(k, ahora); vistas += v; alguna = true;
    }
    if (!alguna) return res.json({ ok: true, contado: false });
    const m = D.impresiones[marca] ||= { veces: 0, vistas: 0, desde: ahora, ultima: 0, dias: {} };
    const f = new Date(ahora), dia = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`, d = m.dias[dia] ||= { veces: 0, vistas: 0 };
    m.veces++; m.vistas += vistas; m.ultima = ahora; d.veces++; d.vistas += vistas;
    guardar();
    res.json({ ok: true, contado: true });
  });

  app.get('/api/estadisticas', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde este PC' });
    const dias = Math.max(1, Math.min(365, Number(req.query.dias) || 30));
    res.json({ resumen: resumen(dias), impresiones: D.impresiones });
  });
  // borrar un directo (p. ej. uno de prueba) o todas las estadísticas
  app.post('/api/estadisticas/borrar', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde este PC' });
    const inicio = Number(req.body?.inicio);
    D.sesiones = inicio ? D.sesiones.filter(s => s.inicio !== inicio) : [];
    guardar(); res.json({ ok: true });
  });
  // empezar de cero el informe de una marca (p. ej. al empezar otra campaña)
  app.post('/api/patrocinio/borrar', (req, res) => {
    if (!esEstePC(req)) return res.status(403).json({ error: 'Solo desde este PC' });
    const marca = nombreOk(req.body?.marca);
    if (marca && D.impresiones[marca]) { delete D.impresiones[marca]; guardar(); }
    res.json({ ok: true });
  });
  return { resumen };
};

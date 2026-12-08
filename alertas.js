// ---------- Alertas: el diseño de cada tipo de aviso (página 🔔 Alertas de la app) ----------
// Se guarda en datos/alertas.json. El overlay de alertas lo lee al abrirse y se actualiza en vivo cuando cambias algo,
// así no hay que tocar OBS ni TikTok LIVE Studio.
const fs = require('fs');
const path = require('path');
const D = require('./public/overlay/alertas-diseno.js');

module.exports = function alertas({ app, broadcast, DATA_DIR, config }) {
  const FILE = path.join(DATA_DIR, 'alertas.json');
  let diseno;
  try { diseno = D.limpiar(JSON.parse(fs.readFileSync(FILE, 'utf8'))); } catch { diseno = desdeOverlays(); guardar(); }
  function guardar() { try { fs.writeFileSync(FILE, JSON.stringify(diseno, null, 1)); } catch {} }

  // la primera vez: lo que tenías puesto en Overlays → Alertas (sonidos, mensajes, duración, mínimos…)
  function desdeOverlays() {
    const d = D.porDefecto(), c = config.overlayUI?.controls || {};
    const v = k => c['alertas:' + k], t = d.tipos;
    const snd = { gift: v('sonido'), big: v('sonidogrande'), sub: v('sonidosub'), subs: v('sonidosub'), follow: v('sonidofollow'), host: v('sonidohost'), reward: v('sonidocanje') };
    for (const k in snd) if (snd[k]) t[k].sonido = snd[k] === 'igual' ? (snd.gift || t.gift.sonido) : snd[k];
    if (v('volumen') != null) for (const k in t) t[k].volumen = Number(v('volumen'));
    const seg = Number(v('segundos'));
    if (seg) { for (const k of ['gift', 'sub', 'subs', 'host']) t[k].segundos = seg; t.big.segundos = seg + 3; t.reward.segundos = Math.max(2, seg - 1); }
    if (v('min') != null) d.min = Number(v('min'));
    if (v('grande') != null) d.grande = Number(v('grande'));
    if (v('follows') === false) t.follow.on = false;
    if (v('hosts') === false) t.host.on = false;
    if (v('canjes') === false) t.reward.on = false;
    const msg = { follow: 'msgfollow', gift: 'msggift', sub: 'msgsub', subs: 'msgsubs', host: 'msghost', reward: 'msgcanje' };
    for (const k in msg) if (v(msg[k])) t[k].mensaje = v(msg[k]);
    return D.limpiar(d);
  }

  // lo leen los overlays (también desde otro PC con OBS, sin PIN: solo es leer)
  app.get('/api/alertas', (req, res) => res.json(diseno));
  app.post('/api/alertas', (req, res) => {
    diseno = D.limpiar(req.body);
    guardar(); broadcast({ type: 'alertas', alertas: diseno });
    res.json({ ok: true, alertas: diseno });
  });
  // poner un diseño entero (al usar un paquete, o al deshacerlo)
  function poner(d) { diseno = D.limpiar(d); guardar(); broadcast({ type: 'alertas', alertas: diseno }); return diseno; }
  return { diseno: () => diseno, poner };
};

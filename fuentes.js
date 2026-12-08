// ---------- Tus letras (fuentes): se suben desde la app y las usan todos los overlays ----------
// Se guardan en datos/fuentes y se sirven en /fuentes-propias/ (los overlays de OBS en otro PC las leen sin PIN).
// /fuentes-propias/fuentes.css tiene un @font-face por cada una, con el nombre «SLP <archivo sin extensión>».
const fs = require('fs');
const path = require('path');
const express = require('express');

module.exports = function fuentes({ app, DATA_DIR }) {
  const DIR = path.join(DATA_DIR, 'fuentes'); fs.mkdirSync(DIR, { recursive: true });
  const EXT = /\.(ttf|otf|woff2?)$/i, FMT = { ttf: 'truetype', otf: 'opentype', woff: 'woff', woff2: 'woff2' };
  const limpio = n => {
    const b = path.basename(String(n || '')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(-80);
    return EXT.test(b) && !b.startsWith('.') ? b : '';
  };
  const lista = () => fs.readdirSync(DIR).filter(f => EXT.test(f) && limpio(f) === f).sort((a, b) => a.localeCompare(b));

  app.get('/fuentes-propias/fuentes.css', (req, res) => {
    res.type('text/css').set('Cache-Control', 'no-cache').send(lista().map(f =>
      `@font-face{font-family:"SLP ${f.replace(EXT, '')}";src:url("${encodeURIComponent(f)}") format("${FMT[f.split('.').pop().toLowerCase()]}");font-display:block;}`).join('\n'));
  });
  app.use('/fuentes-propias', express.static(DIR));
  app.get('/api/fuentes', (req, res) => res.json({ archivos: lista().map(f => ({ id: 'p:' + f, n: f.replace(EXT, '') })) }));
  app.post('/api/fuentes', express.raw({ type: () => true, limit: '12mb' }), (req, res) => {
    const f = limpio(req.query.nombre);
    if (!f) return res.status(400).json({ error: 'Tiene que ser una letra .ttf, .otf, .woff o .woff2' });
    if (!req.body?.length) return res.status(400).json({ error: 'Archivo vacío' });
    // que de verdad sea una fuente (mira los primeros bytes)
    const m = req.body.subarray(0, 4).toString('latin1');
    if (!['\0\x01\0\0', 'OTTO', 'true', 'wOFF', 'wOF2'].includes(m)) return res.status(400).json({ error: 'Ese archivo no parece una letra (fuente)' });
    fs.writeFileSync(path.join(DIR, f), req.body);
    res.json({ ok: true, id: 'p:' + f, n: f.replace(EXT, '') });
  });
  app.delete('/api/fuentes/:f', (req, res) => {
    const f = limpio(req.params.f); if (f) fs.rmSync(path.join(DIR, f), { force: true });
    res.json({ ok: true });
  });
};

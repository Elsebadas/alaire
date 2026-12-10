// Nombre para guardar un archivo subido sin pisar otro distinto: «giphy.gif» → «giphy-2.gif».
// Si ya existe el mismo archivo (mismos bytes), se reutiliza su nombre. Los nombres sin letras («😂.gif» → «-.gif») pasan a «archivo.gif».
const fs = require('fs'), path = require('path');
module.exports = function nombreLibre(dir, nombre, datos) {
  const ext = path.extname(nombre); let base = nombre.slice(0, nombre.length - ext.length);
  if (!/[a-z0-9]/i.test(base)) base = 'archivo';
  for (let i = 1; ; i++) {
    const n = base + (i > 1 ? '-' + i : '') + ext, f = path.join(dir, n);
    if (!fs.existsSync(f)) return n;
    try { if (fs.statSync(f).size === datos.length && fs.readFileSync(f).equals(datos)) return n; } catch {}
  }
};
if (require.main === module) { // prueba: node nombre-libre.js
  const os = require('os'), assert = require('assert'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'nl-'));
  const a = Buffer.from('a'), b = Buffer.from('b');
  assert.strictEqual(module.exports(d, 'giphy.gif', a), 'giphy.gif'); fs.writeFileSync(path.join(d, 'giphy.gif'), a);
  assert.strictEqual(module.exports(d, 'giphy.gif', a), 'giphy.gif');
  assert.strictEqual(module.exports(d, 'giphy.gif', b), 'giphy-2.gif');
  assert.strictEqual(module.exports(d, '-.gif', b), 'archivo.gif');
  fs.rmSync(d, { recursive: true }); console.log('ok');
}

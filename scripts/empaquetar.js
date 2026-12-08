// Empaqueta cada carpeta de catalogo-fuente/<id> en catalogo/paquetes/<id>-<version>.zip
// y escribe catalogo/catalogo.json (lo que la app enseña en la pestaña Módulos).
// Uso: npm run empaquetar   ·   Para publicar de verdad: subir catalogo/ a tu web o a GitHub Releases.
const fs = require('fs');
const path = require('path');
const AdmZip = require('adm-zip');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'catalogo-fuente');
const OUT = path.join(ROOT, 'catalogo');
fs.rmSync(path.join(OUT, 'paquetes'), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'paquetes'), { recursive: true });
fs.rmSync(path.join(OUT, 'vistas'), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'vistas'), { recursive: true });

const modulos = [];
for (const id of fs.readdirSync(SRC).sort()) {
  const dir = path.join(SRC, id);
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'modulo.json'), 'utf8'));
  if (m.id !== id) throw new Error(`${id}: el id de modulo.json no coincide con la carpeta`);
  const entrada = { ...m };
  delete entrada.overlay; // la posición y los ajustes van dentro del paquete
  // vista.png: la imagen de la tarjeta en la tienda (va aparte, se ve sin descargar el módulo)
  if (fs.existsSync(path.join(dir, 'vista.png'))) {
    fs.copyFileSync(path.join(dir, 'vista.png'), path.join(OUT, 'vistas', `${id}.png`));
    entrada.vista = `${id}.png`;
  }
  if (!m.proximamente) {
    const zip = new AdmZip();
    zip.addLocalFolder(dir, '', f => f !== 'vista.png');
    const nombre = `${id}-${m.version}.zip`;
    zip.writeZip(path.join(OUT, 'paquetes', nombre));
    entrada.paquete = nombre;
    entrada.tamano = fs.statSync(path.join(OUT, 'paquetes', nombre)).size;
    entrada.sha256 = require('crypto').createHash('sha256').update(fs.readFileSync(path.join(OUT, 'paquetes', nombre))).digest('hex');
  }
  modulos.push(entrada);
  console.log(`${m.proximamente ? '…' : '✓'} ${m.nombre} (${m.tipo}${m.premium ? ', Premium' : ''})`);
}
// orden: temas, overlays, sonidos, complementos
const orden = { tema: 0, overlay: 1, sonidos: 2, complemento: 3 };
modulos.sort((a, b) => orden[a.tipo] - orden[b.tipo] || a.nombre.localeCompare(b.nombre));
fs.writeFileSync(path.join(OUT, 'catalogo.json'), JSON.stringify({ version: 1, actualizado: new Date().toISOString(), modulos }, null, 2));
console.log(`\nCatálogo: ${modulos.length} módulos → catalogo/catalogo.json`);

// Revisa la app antes de publicar: «npm run revisar».
// Busca los fallos que no se ven hasta abrir la app:
//  1. Errores de escritura en cualquier .js (y en los <script> dentro de las páginas).
//  2. Dos scripts de la misma página que usan el mismo nombre (let/const/class/function).
//     Con let/const la página entera deja de funcionar (así se rompió el editor del Deck);
//     con function, la segunda pisa a la primera sin avisar.
//  3. Páginas que cargan un script que no existe.
// Sale con error (código 1) si encuentra algo, para que «Publicar versión» se pare.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const PUB = path.join(RAIZ, 'public');
const problemas = [];
const rel = f => path.relative(RAIZ, f).replace(/\\/g, '/');

function archivos(dir, ext, fuera = []) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'dist', '.git', 'antes', ...fuera].includes(e.name)) out.push(...archivos(p, ext, fuera)); }
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

// 1. sintaxis de los .js
const js = archivos(RAIZ, '.js', ['web', 'catalogo', 'catalogo-fuente']);
for (const f of js) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { problemas.push(`${rel(f)}: error de escritura\n    ${String(e.stderr || e.message).trim().split('\n').slice(0, 4).join('\n    ')}`); }
}

// rutas que el servidor sirve desde node_modules
const ESPECIALES = { '/lib/mpegts/': 'node_modules/mpegts.js/dist/', '/lib/': 'node_modules/hls.js/dist/' };
function rutaDe(src, pagina) {
  if (/^(https?:)?\/\//.test(src)) return null;
  src = src.split(/[?#]/)[0];
  for (const [pre, dir] of Object.entries(ESPECIALES)) if (src.startsWith(pre)) return path.join(RAIZ, dir, src.slice(pre.length));
  return src.startsWith('/') ? path.join(PUB, src) : path.join(path.dirname(pagina), src);
}

// nombres declarados arriba del todo en un script (sin sangría = nivel superior)
function nombres(code) {
  const out = [];
  for (const linea of code.split('\n')) {
    const m = linea.match(/^(?:async\s+)?(let|const|var|function\*?|class)\s+(.*)/);
    if (!m) continue;
    const tipo = m[1].replace('*', '');
    if (tipo === 'function' || tipo === 'class') { const n = m[2].match(/^([A-Za-z_$][\w$]*)/); if (n) out.push([tipo, n[1]]); continue; }
    // let a = 1, b = 2 · const { x, y } = … no se cuenta (raro arriba del todo)
    const resto = m[2];
    const primero = resto.match(/^([A-Za-z_$][\w$]*)/); if (primero) out.push([tipo, primero[1]]);
    // más nombres en la misma línea («let a = 1, b = 2»): trozos separados por comas fuera de () [] {} y comillas
    const trozos = []; let prof = 0, comilla = '', trozo = '';
    for (const ch of resto) {
      if (comilla) { if (ch === comilla) comilla = ''; trozo += ch; continue; }
      if ('"\'`'.includes(ch)) { comilla = ch; trozo += ch; continue; }
      if ('([{'.includes(ch)) prof++; else if (')]}'.includes(ch)) prof--;
      if (prof === 0 && ch === ';') break;
      if (prof === 0 && ch === ',') { trozos.push(trozo); trozo = ''; continue; }
      trozo += ch;
    }
    trozos.push(trozo);
    for (const t of trozos.slice(1)) { const n = t.match(/^\s*([A-Za-z_$][\w$]*)\s*(=|$)/); if (n) out.push([tipo, n[1]]); }
  }
  return out;
}

// 2 y 3. cada página con sus scripts
const paginas = archivos(PUB, '.html');
for (const pag of paginas) {
  const html = fs.readFileSync(pag, 'utf8');
  const vistos = new Map(); // nombre → [tipo, de dónde]
  const re = /<script([^>]*)>([\s\S]*?)<\/script>/g;
  let m, n = 0;
  while ((m = re.exec(html))) {
    const attrs = m[1];
    if (/type\s*=\s*["']?(module|application\/json|text\/template)/i.test(attrs)) continue;
    const src = attrs.match(/src\s*=\s*["']([^"']+)["']/);
    let code, origen;
    if (src) {
      const f = rutaDe(src[1], pag); if (!f) continue;
      if (!fs.existsSync(f)) { problemas.push(`${rel(pag)}: carga «${src[1]}», que no existe`); continue; }
      code = fs.readFileSync(f, 'utf8'); origen = rel(f);
    } else {
      code = m[2]; origen = `${rel(pag)} (script en la página nº ${++n})`;
      try { new vm.Script(code, { filename: origen }); }
      catch (e) { problemas.push(`${origen}: error de escritura: ${e.message}`); continue; }
    }
    const propios = new Set();
    for (const [tipo, nombre] of nombres(code)) {
      if (propios.has(nombre)) continue; propios.add(nombre);
      const antes = vistos.get(nombre);
      if (antes && antes[1] !== origen) {
        const grave = ['let', 'const', 'class'].includes(tipo) || ['let', 'const', 'class'].includes(antes[0]);
        problemas.push(`${rel(pag)}: «${nombre}» está en ${antes[1]} y en ${origen}` +
          (grave ? ' → la página deja de funcionar' : ' → la segunda pisa a la primera'));
      } else if (!antes) vistos.set(nombre, [tipo, origen]);
    }
  }
}

if (problemas.length) {
  console.error(`✗ La revisión encontró ${problemas.length} problema(s):\n`);
  for (const p of problemas) console.error('  • ' + p);
  process.exit(1);
}
console.log(`✓ Todo bien: ${js.length} archivos .js y ${paginas.length} páginas revisadas.`);

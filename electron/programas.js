// ---------- Programas que se abren con AlAire ----------
// Por ejemplo el bot de música de !play: se abre al arrancar la app, se vuelve a abrir solo si se cierra
// y se cierra al salir. Van en segundo plano (sin ventana); lo que escriben se guarda en datos/programas/<nombre>.log.
// Se eligen SOLO desde el icono de la bandeja (no desde la web): así nadie desde el móvil ni desde una página
// puede poner un programa para que se ejecute en tu PC.
const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');

module.exports = function programas({ DATA_DIR, avisar, alCambiar }) {
  const FILE = path.join(DATA_DIR, 'programas.json'), LOGS = path.join(DATA_DIR, 'programas');
  fs.mkdirSync(LOGS, { recursive: true });
  let lista = [];
  try { lista = JSON.parse(fs.readFileSync(FILE, 'utf8')).filter(p => p && typeof p.ruta === 'string'); } catch {}
  const guardar = () => fs.writeFileSync(FILE, JSON.stringify(lista, null, 2));
  const vivos = new Map(); // ruta → { hijo, fallos, timer }
  let parando = false;
  const nombreDe = ruta => path.basename(ruta).replace(/\.[^.]+$/, '');
  const logDe = p => path.join(LOGS, (p.nombre || nombreDe(p.ruta)).replace(/[^\p{L}\p{N}\- ]+/gu, '_') + '.log');
  const estadoDe = p => vivos.get(p.ruta) || vivos.set(p.ruta, { hijo: null, fallos: 0, timer: null }).get(p.ruta);

  function lanzar(p) {
    const e = estadoDe(p);
    clearTimeout(e.timer); e.timer = null;
    if (e.hijo || parando) return;
    if (!fs.existsSync(p.ruta)) { avisar(`No encuentro «${p.nombre}»: ${p.ruta}`); return; }
    const archivo = logDe(p);
    try { if (fs.statSync(archivo).size > 2e6) fs.unlinkSync(archivo); } catch {} // que el registro no crezca sin fin
    const log = fs.createWriteStream(archivo, { flags: 'a' });
    const ext = path.extname(p.ruta).toLowerCase(), win = process.platform === 'win32';
    const bat = win && ['.bat', '.cmd'].includes(ext), sh = !win && ['.sh', '.command'].includes(ext);
    const [cmd, args] = bat ? [process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `""${p.ruta}""`] /* con /s, cmd quita las comillas de fuera: así aguanta espacios en la ruta */] : sh ? ['/bin/sh', [p.ruta]] : [p.ruta, []];
    let hijo;
    try {
      // sin ventana; la entrada cerrada hace que un «pause» al final del .bat no se quede esperando
      hijo = spawn(cmd, args, { cwd: path.dirname(p.ruta), windowsHide: true, windowsVerbatimArguments: bat, stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1' } });
    } catch (err) { log.end(`No se pudo abrir: ${err.message}\n`); avisar(`No se pudo abrir «${p.nombre}»: ${err.message}`); return; }
    e.hijo = hijo;
    const inicio = Date.now();
    log.write(`\n=== ${new Date().toLocaleString()} · abierto por AlAire ===\n`);
    hijo.stdout.pipe(log, { end: false }); hijo.stderr.pipe(log, { end: false });
    hijo.on('error', err => log.write(`error: ${err.message}\n`));
    hijo.on('exit', code => {
      e.hijo = null;
      log.end(`=== ${new Date().toLocaleString()} · se cerró (código ${code}) ===\n`);
      alCambiar();
      if (parando || !lista.includes(p) || p.apagado) return;
      // si se cierra enseguida una y otra vez, algo va mal: se para y avisa en vez de insistir sin fin
      e.fallos = Date.now() - inicio < 30000 ? e.fallos + 1 : 0;
      if (e.fallos >= 5) { avisar(`«${p.nombre}» se cierra solo nada más abrirse. Mira su registro (icono de la bandeja → Programas).`); e.fallos = 0; return; }
      e.timer = setTimeout(() => lanzar(p), 3000 * Math.max(1, e.fallos));
    });
    alCambiar();
  }
  // cierra el programa y todo lo que abrió (el .bat abre Python, etc.)
  function parar(p) {
    const e = vivos.get(p.ruta); if (!e) return;
    clearTimeout(e.timer); e.timer = null;
    const h = e.hijo; if (!h) return;
    try { if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(h.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); else h.kill(); } catch {}
  }

  return {
    arrancar() { for (const p of lista) if (!p.apagado) lanzar(p); },
    pararTodo() { parando = true; for (const p of lista) parar(p); },
    abierto: p => !!vivos.get(p.ruta)?.hijo,
    lista: () => lista,
    anadir(ruta) {
      if (lista.some(p => p.ruta.toLowerCase() === ruta.toLowerCase())) return;
      const p = { nombre: nombreDe(ruta), ruta }; lista.push(p); guardar(); lanzar(p); alCambiar();
    },
    quitar(p) { lista = lista.filter(x => x !== p); guardar(); parar(p); vivos.delete(p.ruta); alCambiar(); },
    reiniciar(p) { p.apagado = false; guardar(); parar(p); const e = estadoDe(p); e.fallos = 0; setTimeout(() => lanzar(p), 800); },
    apagar(p) { p.apagado = true; guardar(); parar(p); alCambiar(); },
    log: logDe,
  };
};

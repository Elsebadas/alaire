// AlAire · proceso principal de Electron
// Arranca el servidor de overlays en segundo plano, abre la ventana del launcher y deja un icono en la bandeja.
// Cerrar la ventana NO apaga los overlays: siguen funcionando hasta «Salir» en la bandeja.
const { app, BrowserWindow, Tray, Menu, utilityProcess, shell, dialog, clipboard, nativeImage, globalShortcut, session, desktopCapturer } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

const PORT = Number(process.env.SL_PORT) || 3000; // SL_PORT solo para pruebas
const BASE = `http://localhost:${PORT}`;
const ROOT = path.join(__dirname, '..');
let win = null, tray = null, server = null, saliendo = false;

if (process.env.SL_DATOS) app.setPath('userData', process.env.SL_DATOS); // SL_DATOS solo para pruebas: otra carpeta de datos, sin tocar la de verdad
else { // AlAire antes se llamaba «Stream Launcher»: si ya tenías datos con ese nombre, se siguen usando (no se mueve nada)
  const vieja = path.join(app.getPath('appData'), 'Stream Launcher');
  if (!fs.existsSync(path.join(app.getPath('userData'), 'datos')) && fs.existsSync(path.join(vieja, 'datos'))) app.setPath('userData', vieja);
}
if (process.platform === 'win32') app.setAppUserModelId('app.alaire.desktop'); // Windows: la barra de tareas la agrupa como «AlAire», con su logo
if (!app.requestSingleInstanceLock()) app.quit(); // solo una copia abierta
app.on('second-instance', () => mostrar());
// Mac: clic en el icono del Dock = volver a enseñar la ventana
app.on('activate', () => mostrar());

const DATA_DIR = path.join(app.getPath('userData'), 'datos');
fs.mkdirSync(DATA_DIR, { recursive: true });
const log = fs.createWriteStream(path.join(DATA_DIR, 'servidor.log'), { flags: 'a' });

// programas que se abren con la app (p. ej. el bot de música de !play) y se vuelven a abrir si se cierran
const PROGRAMAS = require('./programas')({ DATA_DIR,
  avisar: t => tray?.displayBalloon ? tray.displayBalloon({ title: 'AlAire', content: t }) : dialog.showErrorBox('AlAire', t),
  alCambiar: () => menuBandeja() });

function arrancarServidor() {
  server = utilityProcess.fork(path.join(ROOT, 'server.js'), [], {
    env: { ...process.env, DATA_DIR, PORT: String(PORT) }, stdio: 'pipe', serviceName: 'Servidor de overlays',
  });
  server.stdout?.on('data', d => log.write(d));
  server.stderr?.on('data', d => log.write(d));
  // el servidor avisa cuando la persona pulsa «Actualizar» (ver actualizar.js)
  server.on('message', m => {
    if (m?.tipo === 'actualizar') pedirActualizar(m.archivo, m.cuando);
    if (m?.tipo === 'vozApp') { if (m.on) crearVozApp(); else vozApp?.destroy(); } // el reproductor del lector solo existe si se usa
    if (m?.tipo === 'oido') crearOido(); // la onda de la música: su ventana solo existe cuando hay música
  });
  server.on('exit', code => {
    log.write(`\n[servidor terminó: ${code}]\n`);
    if (!saliendo) setTimeout(arrancarServidor, 2000); // si se cae, se vuelve a levantar
  });
}

// ---- actualizar: abre el instalador nuevo (bajado y comprobado por el servidor) sin preguntar nada ----
// «ahora»: se cierra, se instala y se vuelve a abrir sola · «alSalir»: se instala cuando cierras la app
let instalarAlSalir = null;
function abrirInstalador(archivo, reabrir) {
  const dir = path.join(DATA_DIR, 'actualizacion'), f = path.resolve(String(archivo || ''));
  if (process.platform !== 'win32' || path.dirname(f) !== dir || !/\.exe$/i.test(f) || !fs.existsSync(f)) return false; // solo el que bajó la app
  try {
    const p = require('child_process').spawn(f, ['/S', ...(reabrir ? ['--force-run'] : [])], { detached: true, stdio: 'ignore' });
    p.on('error', e => log.write(`
[instalador: ${e.message}]
`));
    p.unref();
    return true;
  } catch (e) {
    // «spawn UNKNOWN»: Windows no deja lanzarlo directamente (pide permisos de administrador, o lo frena
    // Smart App Control / el antivirus). Antes la app se caía con un error; ahora se abre como con doble clic.
    log.write(`
[instalador: ${e.message}; se abre con doble clic]
`);
    return 'dobleClic';
  }
}
const PAG_DESCARGAS = (() => { try { return `https://github.com/${require('../package.json').actualizaciones.github}/releases/latest`; } catch { return 'https://github.com'; } })();
function abrirComoDobleClic(f, reabrir) {
  shell.openPath(path.resolve(String(f))).then(err => {
    if (!err) { if (reabrir) { saliendo = true; app.quit(); } return; }
    log.write(`
[instalador con doble clic: ${err}]
`);
    dialog.showMessageBox({ type: 'warning', title: 'AlAire', buttons: ['Abrir descargas', 'Cerrar'], defaultId: 0,
      message: 'Windows no dejó abrir la actualización',
      detail: 'Puede ser el antivirus o «Smart App Control» de Windows. Descarga el instalador nuevo desde la página de descargas y ábrelo. Si sale «Windows protegió su PC», pulsa «Más información» → «Ejecutar de todas formas». Tus ajustes y overlays no se pierden.' })
      .then(r => { if (r.response === 0) shell.openExternal(PAG_DESCARGAS); });
  });
}
function pedirActualizar(archivo, cuando) {
  if (cuando === 'alSalir') { instalarAlSalir = archivo; return; }
  instalarAlSalir = null;
  const r = abrirInstalador(archivo, true);
  if (r === 'dobleClic') abrirComoDobleClic(archivo, true);
  else if (r) { saliendo = true; app.quit(); }
}

// espera a que responda el servidor (y comprueba que es el del launcher, no el panel viejo)
function esperarServidor(intentos = 60) {
  return new Promise(resolve => {
    const probar = n => http.get(`${BASE}/api/modulos`, r => { r.resume(); resolve(r.statusCode === 200 ? 'ok' : 'viejo'); })
      .on('error', () => n > 0 ? setTimeout(() => probar(n - 1), 250) : resolve('no'));
    probar(intentos);
  });
}

function crearVentana() {
  win = new BrowserWindow({
    width: 1320, height: 840, minWidth: 980, minHeight: 640, show: false, backgroundColor: '#0b0c10',
    title: 'AlAire', icon: path.join(ROOT, 'public', process.platform === 'win32' ? 'icono.ico' : 'icono.png'), autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.loadURL(`${BASE}/launcher/`);
  win.once('ready-to-show', () => win.show());
  // enlaces externos (Kick, TikTok, tu web…) en el navegador normal
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url) && !url.startsWith(BASE)) shell.openExternal(url); return { action: 'deny' }; });
  // cerrar = se va a la bandeja y la ventana se cierra de verdad: libera unos 300-400 MB; los overlays, chats, bots y el Deck los mueve el servidor
  win.on('close', () => { if (!saliendo) avisoBandeja(); });
  win.on('closed', () => { win = null; });
}
let avisado = false;
function avisoBandeja() {
  if (avisado || !tray) return; avisado = true;
  tray.displayBalloon?.({ title: 'AlAire sigue abierto', content: 'Los overlays siguen funcionando. Para cerrarlo del todo: clic derecho en el icono → Salir.' });
}
function mostrar() { if (!win) return crearVentana(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); }

function crearBandeja() {
  // Windows usa el .ico; Mac y Linux, el .png (en la barra de menús de Mac va pequeño)
  const img = process.platform === 'win32' ? nativeImage.createFromPath(path.join(ROOT, 'public', 'icono.ico'))
    : nativeImage.createFromPath(path.join(ROOT, 'public', 'icono.png')).resize({ width: 18, height: 18 });
  tray = new Tray(img);
  tray.setToolTip('AlAire · overlays activos');
  tray.on('click', mostrar);
  menuBandeja();
}
// el menú se rehace cuando cambia algo (p. ej. un programa se abre o se cierra)
function menuBandeja() {
  if (!tray) return;
  const progs = PROGRAMAS.lista().map(p => ({
    label: `${PROGRAMAS.abierto(p) ? '🟢' : p.apagado ? '⚪' : '🔴'} ${p.nombre}`, submenu: [
      { label: PROGRAMAS.abierto(p) ? 'Reiniciar' : 'Abrir ahora', click: () => PROGRAMAS.reiniciar(p) },
      ...(PROGRAMAS.abierto(p) ? [{ label: 'Cerrar (hasta que lo vuelvas a abrir)', click: () => PROGRAMAS.apagar(p) }] : []),
      { label: 'Ver lo que va diciendo (registro)', click: () => shell.openPath(PROGRAMAS.log(p)) },
      { type: 'separator' },
      { label: 'Quitar de la lista', click: () => PROGRAMAS.quitar(p) },
    ] }));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir AlAire', click: mostrar },
    { type: 'separator' },
    { label: 'Copiar enlace «Todo en uno» horizontal (OBS)', click: () => clipboard.writeText(`${BASE}/overlay/todo.html`) },
    { label: 'Copiar enlace «Todo en uno» vertical (TikTok)', click: () => clipboard.writeText(`${BASE}/overlay/todo.html?formato=vertical`) },
    { label: 'Copiar enlace TikTok horizontal (OBS)', click: () => clipboard.writeText(`${BASE}/overlay/todo.html?plataforma=tiktok&formato=horizontal`) },
    { type: 'separator' },
    { label: 'Programas que se abren con la app', submenu: [
      ...progs, ...(progs.length ? [{ type: 'separator' }] : []),
      { label: '＋ Añadir un programa…', click: anadirPrograma },
    ] },
    { label: 'Abrir carpeta de datos', click: () => shell.openPath(DATA_DIR) },
    { label: 'Salir (apaga los overlays)', click: () => { saliendo = true; app.quit(); } },
  ]));
}
async function anadirPrograma() {
  const win32 = process.platform === 'win32';
  const r = await dialog.showOpenDialog({ title: 'Programa que se abrirá con AlAire (p. ej. «Iniciar bot.bat» del bot de música)',
    properties: ['openFile'], filters: win32 ? [{ name: 'Programas', extensions: ['bat', 'cmd', 'exe'] }] : [] });
  if (!r.canceled && r.filePaths[0]) PROGRAMAS.anadir(r.filePaths[0]);
}

app.whenReady().then(async () => {
  if (process.platform === 'darwin') app.dock?.setIcon(path.join(ROOT, 'public', 'icono.png')); // icono propio en el Dock del Mac
  arrancarServidor();
  const estado = await esperarServidor();
  if (estado !== 'ok') {
    dialog.showErrorBox('No se pudo arrancar AlAire', estado === 'viejo'
      ? 'El puerto 3000 lo está usando el panel antiguo. Ciérralo (su ventana de consola) y vuelve a abrir AlAire.'
      : 'El servidor de overlays no respondió. Mira el archivo servidor.log en la carpeta de datos.');
    saliendo = true; server?.kill(); return app.quit();
  }
  crearBandeja();
  crearVentana();
  atajos();
  // el «oído» de la música no se abre aquí: se abre solo cuando suena algo (ver crearOido)
  PROGRAMAS.arrancar();
});
// la onda del overlay de música: una ventana invisible escucha el audio del PC y manda cuánto suena cada nota.
// Solo en Windows (es el único que deja escuchar el sonido del sistema así). No graba nada.
let oido = null;
function crearOido() {
  if (process.platform !== 'win32' || oido) return;
  const ses = session.fromPartition('oido');
  ses.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb(s[0] ? { video: s[0], audio: 'loopback' } : {})).catch(() => cb({}));
  });
  oido = new BrowserWindow({ show: false, width: 200, height: 100, skipTaskbar: true, webPreferences: { partition: 'oido', backgroundThrottling: false, sandbox: true, contextIsolation: true } });
  oido.webContents.on('will-navigate', e => e.preventDefault());
  oido.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  oido.loadURL(`${BASE}/oido.html`);
  oido.on('closed', () => { oido = null; });
}
// ---- voz del lector en la app: una ventanita escondida que reproduce el lector por los altavoces del PC ----
// Solo se abre si el lector está encendido y eliges «En la app» (así no se oye doble con OBS y TikTok LIVE Studio a la vez);
// el servidor avisa (tipo 'vozApp') al arrancar y cada vez que cambias el lector. Si no, no gasta memoria.
let vozApp = null;
function crearVozApp() {
  if (vozApp) return;
  vozApp = new BrowserWindow({ show: false, width: 200, height: 100, skipTaskbar: true,
    webPreferences: { partition: 'vozapp', backgroundThrottling: false, sandbox: true, contextIsolation: true, autoplayPolicy: 'no-user-gesture-required' } });
  vozApp.webContents.on('will-navigate', e => e.preventDefault());
  vozApp.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  vozApp.webContents.on('did-fail-load', () => setTimeout(() => vozApp?.webContents.reload(), 3000)); // por si el servidor tarda
  vozApp.loadURL(`${BASE}/overlay/lector.html?app=1&subtitulo=0`);
  vozApp.on('closed', () => { vozApp = null; });
}
// atajos del lector de chat: funcionan aunque estés dentro del juego
function postear(ruta) {
  const r = http.request(`${BASE}${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' } }, res => res.resume());
  r.on('error', () => {}); r.end('{}');
}
function atajos() {
  globalShortcut.register('CommandOrControl+Alt+S', () => postear('/api/lector/saltar'));     // saltar el mensaje que se está leyendo
  globalShortcut.register('CommandOrControl+Alt+M', () => postear('/api/lector/silenciar'));  // silenciar / volver a activar
}
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', e => { /* se queda en la bandeja */ });
app.on('before-quit', () => {
  saliendo = true; server?.kill(); PROGRAMAS.pararTodo();
  if (instalarAlSalir) { if (abrirInstalador(instalarAlSalir, false) === 'dobleClic') shell.openPath(path.resolve(String(instalarAlSalir))); instalarAlSalir = null; } // la actualización que dejaste para «al cerrar»
});

// ---------- Bots → Bot de chat: comandos, mensajes automáticos, bienvenida y filtro de spam ----------
// Usa lo del script principal: $, api, esc y toast. CB es «var» para que bots.js pueda leer si está encendido.
var CB = null;
let tCB = null;
function guardarChatbot(ya) {
  clearTimeout(tCB);
  // lo de la pantalla manda: el servidor guarda su versión limpia, pero aquí no se pisa lo que se está escribiendo
  const ir = () => api('/api/chatbot', CB).then(() => estadoBots()).catch(() => {});
  if (ya) ir(); else tCB = setTimeout(ir, 500);
}
function cargarChatbot() {
  fetch('/api/chatbot').then(r => r.json()).then(r => { CB = r.config; pintarChatbot(); estadoBots(); }).catch(() => {});
}
function pintarChatbot() {
  if (!CB) return;
  $('cbOn').classList.toggle('on', !!CB.activo);
  $('cbTxtOn').textContent = CB.activo ? 'Encendido' : 'Apagado';
  $('cbNombre').value = CB.nombre;
  $('cbLista').checked = CB.listaComandos;
  $('cbMin').value = CB.minMensajes;
  $('cbBienv').checked = CB.bienvenida; $('cbBienvTxt').value = CB.textoBienvenida;
  const f = CB.filtro;
  $('cbFiltro').checked = f.activo; $('cbEnl').checked = f.enlaces; $('cbMalas').checked = f.malas;
  $('cbMay').checked = f.mayusculas; $('cbRep').checked = f.repetidos; $('cbAvisar').checked = f.avisar; $('cbProh').value = f.propias;
  document.querySelectorAll('#bot-chat .cb-sub').forEach(x => x.classList.toggle('apagado', !f.activo));
  pintarCmds(); pintarTemps();
}
function pintarCmds() {
  $('cbCmds').innerHTML = CB.comandos.map((c, i) => `<div class="cb-fila" data-i="${i}">
    <input type="text" data-c="cmd" value="${esc(c.cmd)}" maxlength="24" placeholder="!comando">
    <input type="text" data-c="resp" value="${esc(c.resp)}" maxlength="400" placeholder="Lo que contesta el bot">
    <span class="ctl"><input type="number" data-c="espera" value="${c.espera}" min="0" max="600"> s</span>
    <input type="checkbox" data-c="activo" ${c.activo ? 'checked' : ''} title="Encendido">
    <button class="btn cb-x" title="Quitar" onclick="quitarCmd(${i})">🗑</button></div>`).join('')
    || '<p class="nota">Aún no hay comandos. Añade uno, por ejemplo <b>!redes</b>.</p>';
}
function pintarTemps() {
  $('cbTemps').innerHTML = CB.temporizadores.map((t, i) => `<div class="cb-fila cb-t" data-i="${i}">
    <input type="text" data-t="texto" value="${esc(t.texto)}" maxlength="400" placeholder="Lo que dice el bot">
    <span class="ctl">cada <input type="number" data-t="cada" value="${t.cada}" min="2" max="240"> min</span>
    <input type="checkbox" data-t="activo" ${t.activo ? 'checked' : ''} title="Encendido">
    <button class="btn cb-x" title="Quitar" onclick="quitarTemp(${i})">🗑</button></div>`).join('')
    || '<p class="nota">Aún no hay mensajes automáticos.</p>';
}
function nuevoCmd() { CB.comandos.push({ cmd: '!', resp: '', activo: true, espera: 15 }); pintarCmds(); $('cbCmds').lastElementChild.querySelector('input').focus(); }
function quitarCmd(i) { CB.comandos.splice(i, 1); pintarCmds(); guardarChatbot(true); }
function nuevoTemp() { CB.temporizadores.push({ texto: '', cada: 15, activo: true }); pintarTemps(); $('cbTemps').lastElementChild.querySelector('input').focus(); }
function quitarTemp(i) { CB.temporizadores.splice(i, 1); pintarTemps(); guardarChatbot(true); }
// los comandos a medio escribir (sin respuesta) no se guardan en el servidor, pero sí se quedan en pantalla
$('cbCmds').addEventListener('input', e => {
  const f = e.target.closest('.cb-fila'), k = e.target.dataset.c; if (!f || !k) return;
  const c = CB.comandos[+f.dataset.i];
  c[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? +e.target.value : e.target.value;
  guardarChatbot();
});
$('cbTemps').addEventListener('input', e => {
  const f = e.target.closest('.cb-fila'), k = e.target.dataset.t; if (!f || !k) return;
  const t = CB.temporizadores[+f.dataset.i];
  t[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? +e.target.value : e.target.value;
  guardarChatbot();
});
// al salir del campo del comando: «Redes» → «!redes»
$('cbCmds').addEventListener('change', e => {
  if (e.target.dataset.c !== 'cmd') return;
  let v = e.target.value.trim().toLowerCase().split(/\s+/)[0] || '';
  if (v && !v.startsWith('!')) v = '!' + v;
  e.target.value = v; CB.comandos[+e.target.closest('.cb-fila').dataset.i].cmd = v; guardarChatbot(true);
});
$('cbOn').onclick = () => { CB.activo = !CB.activo; pintarChatbot(); guardarChatbot(true); toast(CB.activo ? '💬 Bot de chat encendido' : 'Bot de chat apagado'); };
[['cbNombre', 'nombre'], ['cbBienvTxt', 'textoBienvenida']].forEach(([id, k]) => $(id).oninput = () => { CB[k] = $(id).value; guardarChatbot(); });
$('cbMin').oninput = () => { CB.minMensajes = +$('cbMin').value; guardarChatbot(); };
$('cbLista').onchange = () => { CB.listaComandos = $('cbLista').checked; guardarChatbot(true); };
$('cbBienv').onchange = () => { CB.bienvenida = $('cbBienv').checked; guardarChatbot(true); };
[['cbFiltro', 'activo'], ['cbEnl', 'enlaces'], ['cbMalas', 'malas'], ['cbMay', 'mayusculas'], ['cbRep', 'repetidos'], ['cbAvisar', 'avisar']]
  .forEach(([id, k]) => $(id).onchange = () => { CB.filtro[k] = $(id).checked; guardarChatbot(true); });
$('cbProh').oninput = () => { CB.filtro.propias = $('cbProh').value; guardarChatbot(); };
function probarChatbot(enDirecto) {
  const texto = $('cbPrueba').value.trim(); if (!texto) return;
  clearTimeout(tCB);
  api('/api/chatbot', CB).then(() => api('/api/chatbot/probar', { texto, enDirecto, decir: enDirecto })).then(r => {
    const el = $('cbRes'); el.hidden = false;
    el.innerHTML = r.filtro && CB.filtro.activo ? `🛡️ El filtro lo escondería: <b>${esc(r.filtro)}</b>`
      : r.respuesta ? `<span class="cb-bot">🤖 ${esc(CB.nombre)}</span> ${esc(r.respuesta)}`
      : texto.startsWith('!') ? 'Ese comando no existe (o está apagado).' : 'No es un comando: el bot no contesta.';
    if (enDirecto) toast('📡 Enviado al chat de tus overlays');
  });
}
document.head.insertAdjacentHTML('beforeend', `<style>
.cb-aviso { display: flex; gap: 14px; align-items: center; margin-bottom: 12px; border-color: color-mix(in srgb, var(--acc, #8b5cf6) 40%, var(--line-2)); }
.cb-aviso .ic { font-size: 26px; } .cb-aviso .tx { display: flex; flex-direction: column; gap: 2px; } .cb-aviso .tx span { color: var(--mut); font-size: 13.5px; }
.cb-probar { display: flex; gap: 8px; flex-wrap: wrap; padding-top: 14px; } .cb-probar input { flex: 1; min-width: 220px; }
.cb-res { margin-top: 10px; padding: 10px 14px; border-radius: 10px; background: var(--card-2); font-size: 14px; }
.cb-bot { font-weight: 700; color: #c4b5fd; margin-right: 4px; }
.cb-cab, .cb-fila { display: grid; grid-template-columns: 140px 1fr 90px 28px 40px; gap: 8px; align-items: center; }
.cb-cab { font-size: 12px; color: var(--mut); font-weight: 600; padding: 0 2px 6px; }
.cb-fila { margin-bottom: 8px; } .cb-fila.cb-t { grid-template-columns: 1fr 140px 28px 40px; }
.cb-fila input[type=text] { width: 100%; min-width: 0; } .cb-fila .ctl { display: flex; align-items: center; gap: 5px; color: var(--mut); font-size: 13px; white-space: nowrap; }
.cb-fila input[type=number] { width: 62px; } .cb-x { padding: 6px 8px; }
.cb-vars code, #bot-chat .set code { font-size: 12px; }
</style>`);
cargarChatbot();

// ---------- escribir en el chat de verdad: conectar Kick y Twitch ----------
let CTAS = null, firmaCtas = '';
const LOGO = {
  kick: '<span class="cb-lg kick"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h5v5h2V6h2V4h2V3h5v6h-2v2h-2v2h2v2h2v6h-5v-1h-2v-2h-2v-2H9v5H4z"/></svg></span>',
  twitch: '<span class="cb-lg twitch"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3 3 6v13h4v2h3l2-2h3l5-5V3zm15 10-3 3h-4l-2 2v-2H7V5h12zM15 7h2v5h-2zm-5 0h2v5h-2z"/></svg></span>',
};
function cargarCuentasBot() {
  return fetch('/api/chatbot/cuentas').then(r => r.json()).then(c => { if (!c.error) { CTAS = c; pintarCuentas(); } }).catch(() => {});
}
function pintarCuentas(forzar) {
  if (!CTAS || !CB) return;
  const firma = JSON.stringify([CTAS, CB.real]);
  if (firma === firmaCtas && !forzar) return; firmaCtas = firma;
  // lo que se está escribiendo en los campos no se pierde al repintar
  const guardado = {}; document.querySelectorAll('.cb-cuenta input[id]').forEach(i => guardado[i.id] = i.value);
  const k = CTAS.kick, t = CTAS.twitch;
  const err = x => x.error ? `<div class="cb-err">⚠ ${esc(x.error)}</div>` : '';
  const conectada = (p, x) => `<div class="cb-ok"><b>🟢 Conectado como ${esc(x.login || '¿?')}</b><span>Escribe en el chat de <b>${esc(x.canal || x.login)}</b>${x.canal ? '' : ' (pon tu canal en Ajustes)'}</span></div>
    <label class="cb-sw"><input type="checkbox" ${CB.real[p] ? 'checked' : ''} onchange="CB.real.${p}=this.checked; guardarChatbot(true)"> Escribir aquí</label>
    <button class="btn" onclick="salirCuenta('${p}')">Desconectar</button>`;
  // Kick: cada uno usa su propia app (la clave secreta no se puede repartir)
  const guiaKick = `<details class="cb-guia" ${k.tieneApp ? '' : 'open'}><summary><b>${k.propia ? 'Cambiar mi app de Kick' : k.alaire ? 'Usar mi propia app de Kick' : 'Crea tu app de Kick'}</b> · una sola vez, unos 5 minutos</summary><ol>
      <li>Activa la <b>verificación en dos pasos (2FA)</b> en tu cuenta de Kick: Kick la pide para crear apps.</li>
      <li>Abre el apartado de desarrolladores de Kick y pulsa <b>Create App</b>.<br><button class="btn" onclick="window.open('https://kick.com/settings/developer','_blank')">↗ Abrir kick.com/settings/developer</button></li>
      <li>Nombre y descripción: lo que quieras (por ejemplo «Mi bot AlAire»). En <b>Redirect URL</b> pega esta dirección exacta:<br><code>${esc(k.vuelta)}</code> <button class="btn" onclick="copiarCb('${esc(k.vuelta)}')">📋 Copiar</button></li>
      <li>En los permisos (<b>scopes</b>) marca <b>leer usuario</b> (user:read), <b>leer canal</b> (channel:read) y <b>escribir en el chat</b> (chat:write). Guarda.</li>
      <li>Copia el <b>Client ID</b> y el <b>Client Secret</b> y pégalos aquí. El secreto se queda solo en este PC.<div class="cb-app"><input type="text" id="cbKickId" placeholder="Client ID" value="${esc(k.clientId)}"><input type="password" id="cbKickSec" placeholder="Client Secret"><button class="btn pri" onclick="guardarAppKick()">Guardar</button>${k.propia && k.alaire ? '<button class="btn" onclick="guardarAppKick(true)">Volver a la de AlAire</button>' : ''}</div></li>
    </ol></details>`;
  $('cbKick').innerHTML = `<div class="cb-fila-c">${LOGO.kick}<div class="cb-tit"><b>Kick</b></div>
    ${k.conectado ? conectada('kick', k) : k.tieneApp ? `<span class="cb-mut">Sin conectar</span><button class="btn pri" onclick="conectarKick()">Conectar Kick</button>` : '<span class="cb-mut">Primero crea tu app (abajo)</span>'}</div>
    ${err(k)}${k.conectado ? '' : guiaKick}`;
  // Twitch: con la app pública de AlAire basta un código; si no hay, cada uno pone la suya
  const guiaTw = `<details class="cb-guia" ${t.disponible ? '' : 'open'}><summary><b>${t.disponible ? 'Usar mi propia app de Twitch' : 'Crea tu app de Twitch'}</b> · una sola vez, unos 5 minutos</summary><ol>
      <li>Activa la <b>verificación en dos pasos (2FA)</b> en tu cuenta de Twitch (Ajustes → Seguridad y privacidad).</li>
      <li>Abre la consola de desarrolladores de Twitch y pulsa <b>Register Your Application</b>.<br><button class="btn" onclick="window.open('https://dev.twitch.tv/console/apps','_blank')">↗ Abrir dev.twitch.tv/console/apps</button></li>
      <li>Nombre: uno que nadie haya usado (por ejemplo «AlAire bot de tucanal»). <b>OAuth Redirect URLs</b>: <code>http://localhost</code> (no se usa, pero lo pide). <b>Category</b>: Chat Bot. <b>Client Type</b>: <b>Public</b>. Pulsa Create.</li>
      <li>Pulsa <b>Manage</b>, copia el <b>Client ID</b> y pégalo aquí (no hace falta el secreto).<div class="cb-app"><input type="text" id="cbTwId" placeholder="Client ID"><button class="btn pri" onclick="guardarAppTwitch()">Guardar</button>${t.propio ? '<button class="btn" onclick="guardarAppTwitch(true)">Volver a la de AlAire</button>' : ''}</div></li>
    </ol></details>`;
  const codigo = t.codigo ? `<div class="cb-codigo"><span>Abre <b>twitch.tv/activate</b>, inicia sesión con la cuenta del bot y escribe este código:</span><b class="cod">${esc(t.codigo.codigo)}</b>
    <button class="btn pri" onclick="window.open('${esc(t.codigo.url)}','_blank')">↗ Abrir Twitch</button><span class="cb-mut">Esperando a que aceptes…</span></div>` : '';
  $('cbTwitch').innerHTML = `<div class="cb-fila-c">${LOGO.twitch}<div class="cb-tit"><b>Twitch</b></div>
    ${t.conectado ? conectada('twitch', t) : t.disponible ? `<span class="cb-mut">Sin conectar</span><button class="btn pri" onclick="conectarTwitch()">${t.codigo ? 'Pedir otro código' : 'Conectar Twitch'}</button>` : '<span class="cb-mut">Primero crea tu app (abajo)</span>'}</div>
    ${codigo}${err(t)}${t.conectado ? '' : guiaTw}`;
  Object.entries(guardado).forEach(([id, v]) => { if ($(id) && v) $(id).value = v; });
}
function copiarCb(t) { navigator.clipboard.writeText(t).then(() => toast('✓ Copiado'), () => toast('Selecciónalo y cópialo a mano')); }
async function guardarAppKick(quitar) {
  const r = await api('/api/chatbot/kick/app', quitar ? {} : { clientId: $('cbKickId').value, secret: $('cbKickSec').value });
  if (r.error) return toast('⚠ ' + r.error);
  $('cbKickSec').value = ''; if (quitar) $('cbKickId').value = ''; CTAS = r.cuentas; pintarCuentas(true); toast(quitar ? 'Usando la app de AlAire' : '✓ App de Kick guardada: ahora pulsa «Conectar Kick»');
}
async function guardarAppTwitch(quitar) {
  const r = await api('/api/chatbot/twitch/app', { clientId: quitar ? '' : $('cbTwId').value });
  if (r.error) return toast('⚠ ' + r.error);
  $('cbTwId').value = ''; CTAS = r.cuentas; pintarCuentas(true); toast(quitar ? 'Usando la app de AlAire' : '✓ App de Twitch guardada: ahora pulsa «Conectar Twitch»');
}
async function conectarKick() {
  let r; try { r = await (await fetch('/api/chatbot/kick/entrar')).json(); } catch { r = { error: 'No se pudo' }; }
  if (r.error) return toast('⚠ ' + r.error);
  window.open(r.url, '_blank'); toast('Acepta en la página de Kick que se abrió'); vigilarCuentas();
}
async function conectarTwitch() {
  const r = await api('/api/chatbot/twitch/entrar', {});
  if (r.error) return toast('⚠ ' + r.error);
  window.open(r.url, '_blank'); await cargarCuentasBot(); vigilarCuentas();
}
async function salirCuenta(p) { const r = await api('/api/chatbot/salir', { plataforma: p }); if (r.cuentas) { CTAS = r.cuentas; pintarCuentas(true); } toast('Desconectado'); }
// mientras se conecta (en el navegador), se mira cada 2 s si ya quedó
let tVig = null;
function vigilarCuentas() {
  clearInterval(tVig); const hasta = Date.now() + 10 * 60e3;
  tVig = setInterval(() => { if (Date.now() > hasta) clearInterval(tVig); cargarCuentasBot(); }, 2000);
}
setInterval(() => { if ($('p-bots').classList.contains('on') && !$('bot-chat').hidden) cargarCuentasBot(); }, 8000);
document.head.insertAdjacentHTML('beforeend', `<style>
.cb-cuenta { padding: 12px 0; border-bottom: 1px solid var(--line); } .cb-cuenta:first-child { padding-top: 0; }
.cb-fila-c { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.cb-lg { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; flex: none; } .cb-lg svg { width: 20px; height: 20px; }
.cb-lg.kick { background: #53fc18; color: #0b0d0a; } .cb-lg.twitch { background: #9146ff; color: #fff; }
.cb-tit { min-width: 70px; } .cb-tit b { font-size: 15px; } .cb-mut { color: var(--mut); font-size: 13px; flex: 1; }
.cb-ok { flex: 1; display: flex; flex-direction: column; gap: 2px; } .cb-ok span { color: var(--mut); font-size: 13px; }
.cb-sw { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--mut); }
.cb-err { margin-top: 8px; color: #fca5a5; font-size: 13px; }
.cb-guia { margin-top: 10px; } .cb-guia summary { cursor: pointer; font-size: 13.5px; color: var(--mut); } .cb-guia summary b { color: var(--txt); }
.cb-guia ol { margin: 10px 0 0; padding-left: 22px; display: flex; flex-direction: column; gap: 8px; font-size: 13.5px; line-height: 1.5; }
.cb-guia code { font-size: 12.5px; padding: 2px 6px; border-radius: 6px; background: var(--card-2); user-select: all; }
.cb-app { display: flex; gap: 8px; margin-top: 6px; flex-wrap: wrap; } .cb-app input { flex: 1; min-width: 180px; }
.cb-codigo { margin-top: 10px; padding: 12px 14px; border-radius: 12px; background: color-mix(in srgb, #9146ff 14%, var(--card-2)); display: flex; align-items: center; gap: 12px; flex-wrap: wrap; font-size: 13.5px; }
.cb-codigo .cod { font: 800 22px ui-monospace, Consolas, monospace; letter-spacing: .12em; padding: 4px 12px; border-radius: 8px; background: var(--card); user-select: all; }
</style>`);
// las cuentas se pintan cuando ya está la configuración (CB.real)
const _pintarChatbot = pintarChatbot;
pintarChatbot = function () { _pintarChatbot(); pintarCuentas(true); };
cargarCuentasBot();

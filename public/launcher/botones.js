// dónde sale la imagen o GIF en el directo (el tamaño es el % de la pantalla que ocupa como mucho)
const BOT_POS = { centro: 'En el centro', arriba: 'Arriba', abajo: 'Abajo', izquierda: 'A la izquierda', derecha: 'A la derecha',
  'arriba-izq': 'Arriba a la izquierda', 'arriba-der': 'Arriba a la derecha', 'abajo-izq': 'Abajo a la izquierda', 'abajo-der': 'Abajo a la derecha' };
// ---------- editor de la botonera: cada botón con su nombre, emoji, color y lo que hace (puede hacer varias cosas a la vez) ----------
// Usa lo del launcher: $, esc, api, toast. Sonidos viene de /overlay/sonidos.js.
let BOT = [], BOT_SEL = null, BOT_IMGS = [], BOT_SND = [], BOT_CAMBIOS = false;
const ACC = {
  efecto: ['Efecto en pantalla', { '': 'Ninguno', ...Object.fromEntries(Object.entries(Efectos.lista).map(([k, v]) => [k, v.n])) }],
  pantalla: ['Pantalla', { '': 'No cambiar', empezando: '⏳ Poner «Empezando pronto»', pausa: '☕ Poner «Vuelvo enseguida»', fin: '👋 Poner «Fin del directo»', quitar: '✕ Quitar la pantalla', '+1': '＋1 minuto a la cuenta atrás', '+5': '＋5 minutos a la cuenta atrás' }],
  cola: ['Partidas con viewers', { '': 'Nada', alternar: 'Abrir / cerrar la cola', abrir: 'Abrir la cola', cerrar: 'Cerrar la cola', siguiente: 'Sacar a los siguientes', vaciar: 'Vaciar la cola' }],
  encuesta: ['Encuesta', { '': 'Nada', cerrar: 'Cerrar la votación', quitar: 'Quitarla de pantalla' }],
  sorteo: ['Sorteo', { '': 'Nada', cerrar: 'Cerrar inscripción', sortear: '🎲 Sortear', quitar: 'Quitarlo de pantalla' }],
  lector: ['Lector de chat', { '': 'Nada', saltar: 'Saltar el mensaje', silenciar: 'Silenciar / activar' }],
  escena: ['Escena de overlays (y de OBS)', { '': 'No cambiar' }], // tus escenas de Overlays → Tus escenas
};

async function cargarBotones() {
  try {
    BOT = (await (await fetch('/api/botonera')).json()).botones;
    BOT_IMGS = (await (await fetch('/api/recompensas')).json()).imagenes || [];
    BOT_SND = (await (await fetch('/api/sonidos')).json()).files || [];
    const ui = (await (await fetch('/api/escena')).json()).ui || {};
    ACC.escena[1] = { '': 'No cambiar', ...Object.fromEntries((ui.escenas || []).map(e => [e.id, '🎬 ' + e.nombre])) };
  } catch { return toast('⚠ No se pudo cargar el Deck'); }
  BOT_CAMBIOS = false; pintarBotonesEd();
}
// qué hace un botón, en pocas palabras
function resumenBoton(b) {
  const p = [];
  if (b.efecto) p.push((ACC.efecto[1][b.efecto] || b.efecto).replace(/ \(.*\)/, ''));
  if (b.sonido) p.push('🔊 ' + (b.sonido.startsWith('f:') ? b.sonido.slice(2).replace(/\.[^.]+$/, '') : (Sonidos.nombres[b.sonido] || b.sonido)));
  if (b.imagen) p.push('🖼 imagen'); if (b.texto) p.push('🔤 «' + b.texto + '»');
  for (const k of ['pantalla', 'cola', 'encuesta', 'sorteo', 'lector', 'escena']) if (b[k]) p.push(ACC[k][1][b[k]] || '🎬 escena borrada');
  return p.join(' + ') || 'No hace nada todavía';
}
function pintarBotonesEd() { pintarLista(); pintarEditor(); }
// solo la lista de botones y el botón de guardar (no toca el editor, así no se pierde lo que escribes)
function pintarLista() {
  const grupos = new Map();
  BOT.forEach((b, i) => { if (!grupos.has(b.grupo)) grupos.set(b.grupo, []); grupos.get(b.grupo).push([b, i]); });
  $('botLista').innerHTML = [...grupos].map(([g, bs]) => `<div class="bgrupo"><span class="lb">${esc(g)}</span><div class="btiles">${bs.map(([b, i]) =>
    `<button class="btile ${BOT_SEL === i ? 'sel' : ''} ${b.oculto ? 'oculto' : ''}" style="${b.color ? `--c:${esc(b.color)}` : ''}" onclick="editarBoton(${i})" title="${esc(resumenBoton(b))}">
      <span class="e">${esc(b.emoji)}</span><b>${esc(b.nombre)}</b><small>${esc(resumenBoton(b))}</small></button>`).join('')}</div></div>`).join('')
    || '<p class="vacio">No hay botones. Pulsa «＋ Nuevo botón».</p>';
  $('botGuardar').disabled = !BOT_CAMBIOS;
  $('botGuardar').textContent = BOT_CAMBIOS ? '💾 Guardar cambios' : '✓ Guardado';
}
function nuevoBoton() {
  BOT.push({ id: Math.random().toString(36).slice(2, 10), emoji: '⭐', nombre: 'Mi botón', grupo: 'Mis botones', color: '', efecto: 'confeti', sonido: 'fanfarria', volumen: .7, imagen: '', texto: '', segundos: 6, tamano: 50, tamanoV: 60, posicion: 'centro',
    pantalla: '', cola: '', encuesta: '', sorteo: '', lector: '', oculto: false });
  BOT_SEL = BOT.length - 1; cambioBoton();
  setTimeout(() => $('botEd').scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
}
function editarBoton(i) { BOT_SEL = BOT_SEL === i ? null : i; pintarBotonesEd(); if (BOT_SEL !== null) setTimeout(() => $('botEd').scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50); }
function cambioBoton() { BOT_CAMBIOS = true; pintarBotonesEd(); }

function pintarEditor() {
  const ed = $('botEd'), b = BOT[BOT_SEL];
  if (!b) { ed.hidden = true; return; }
  ed.hidden = false;
  const opt = (v, t, sel) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`;
  const sel = k => `<select data-k="${k}">${Object.entries(ACC[k][1]).map(([v, t]) => opt(v, t, b[k])).join('')}</select>`;
  const grupos = [...new Set(BOT.map(x => x.grupo))];
  const sonidos = [['', 'Sin sonido'], ...Object.entries(Sonidos.nombres), ...BOT_SND.map(f => ['f:' + f, '🎵 ' + f])];
  ed.innerHTML = `<div class="bed-cab"><span class="e">${esc(b.emoji)}</span><b>${esc(b.nombre)}</b><span class="sp"></span>
      <button class="btn" onclick="moverBoton(-1)" title="Mover antes">↑</button><button class="btn" onclick="moverBoton(1)" title="Mover después">↓</button>
      <button class="btn" onclick="probarBoton()">▶ Probar</button><button class="btn danger" onclick="borrarBoton()">🗑 Borrar</button></div>
    <div class="bed-grid">
      <label>Emoji<input type="text" data-k="emoji" maxlength="8" value="${esc(b.emoji)}"></label>
      <label>Nombre<input type="text" data-k="nombre" maxlength="30" value="${esc(b.nombre)}"></label>
      <label>Sección<input type="text" data-k="grupo" maxlength="30" value="${esc(b.grupo)}" list="botGrupos"><datalist id="botGrupos">${grupos.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <label>Color<span class="fila"><input type="color" data-k="color" value="${esc(b.color || '#7c5cff')}"><label class="chk"><input type="checkbox" data-k="sincolor" ${b.color ? '' : 'checked'}> Sin color</label></span></label>
    </div>
    <h3>Lo que se ve y se oye en el directo</h3>
    <div class="bed-grid">
      <label>${ACC.efecto[0]}${selectEfecto('data-k="efecto"', b.efecto)}</label>
      <label>Sonido<span class="fila"><select data-k="sonido">${sonidos.map(([v, t]) => opt(v, t, b.sonido)).join('')}</select><button class="btn" onclick="oirSonido()" title="Escuchar aquí">▶</button>
        <label class="btn" title="Subir tu sonido (mp3, ogg, wav o m4a)">⬆<input type="file" id="botSndF" accept=".mp3,.ogg,.wav,.m4a,.aac,.webm,.opus,audio/*" hidden></label></span></label>
      <label>Volumen<span class="fila"><input type="range" data-k="volumen" min="0.05" max="1" step="0.05" value="${b.volumen}"><output>${Math.round(b.volumen * 100)}%</output></span></label>
      <label>Imagen o GIF en grande<span class="fila"><select data-k="imagen">${opt('', 'Ninguna', b.imagen)}${BOT_IMGS.map(n => opt(n, n, b.imagen)).join('')}</select>
        <label class="btn" title="Subir una imagen o GIF">⬆<input type="file" id="botImgF" accept=".png,.jpg,.jpeg,.gif,.webp,image/*" hidden></label></span></label>
      <div class="ancho"><label>Dónde sale la imagen y de qué tamaño, en cada pantalla <small style="font-weight:400;opacity:.7">· arrástrala para moverla y tira de la esquina para el tamaño</small></label><div id="botCaja"></div></div>
      <label class="ancho">Texto en grande (opcional)<input type="text" data-k="texto" maxlength="120" value="${esc(b.texto)}" placeholder="Ej.: ¡GG! · ¡Bienvenidos! · Hora del susto 👻"></label>
      <label>Segundos en pantalla<input type="number" data-k="segundos" min="1" max="30" value="${b.segundos}"></label>
      <div class="ancho" id="botFx"></div>
    </div>
    <h3>Además, en la app</h3>
    <div class="bed-grid">${['escena', 'pantalla', 'cola', 'encuesta', 'sorteo', 'lector'].map(k => `<label>${ACC[k][0]}${sel(k)}</label>`).join('')}
      <label class="chk ancho"><input type="checkbox" data-k="oculto" ${b.oculto ? 'checked' : ''}> Esconder este botón en el móvil (sin borrarlo)</label></div>`;
  ed.querySelectorAll('[data-k]').forEach(el => el.oninput = el.onchange = () => {
    const k = el.dataset.k;
    if (k === 'sincolor') b.color = el.checked ? '' : ed.querySelector('[data-k="color"]').value;
    else if (k === 'color') { b.color = el.value; ed.querySelector('[data-k="sincolor"]').checked = false; }
    else if (el.type === 'checkbox') b[k] = el.checked;
    else if (el.type === 'range' || el.type === 'number') b[k] = Number(el.value);
    else b[k] = el.value;
    if (k === 'volumen') el.nextElementSibling.textContent = Math.round(b.volumen * 100) + '%';
    if (k === 'imagen') pintarCaja(b);
    if (k === 'efecto') { b.fx = null; pintarFx(b); }
    BOT_CAMBIOS = true;
    // la lista de arriba se actualiza sin rehacer el editor (para no perder el cursor)
    clearTimeout(pintarLista.t); pintarLista.t = setTimeout(pintarLista, el.type === 'text' ? 250 : 0);
    if (k === 'emoji' || k === 'nombre') ed.querySelector('.bed-cab').firstElementChild.nextElementSibling.textContent = b.nombre, ed.querySelector('.bed-cab .e').textContent = b.emoji;
  });
  pintarCaja(b); pintarFx(b);
  // tu propio sonido: se sube a la misma carpeta que los de Overlays → Alertas y queda elegido en este botón
  $('botSndF').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 15 * 1024 * 1024) return toast('⚠ Muy grande: máximo 15 MB');
    const r = await (await fetch('/api/sonidos?nombre=' + encodeURIComponent(f.name), { method: 'POST', body: f })).json().catch(() => ({ error: 'No se pudo subir' }));
    if (r.error || !r.ok) return toast('⚠ ' + (r.error || 'No se pudo subir'));
    BOT_SND = [...new Set([...BOT_SND, r.name])].sort((a, c) => a.localeCompare(c)); b.sonido = 'f:' + r.name; cambioBoton();
    Sonidos.any(b.sonido, b.volumen); toast('✓ Sonido subido y puesto en este botón');
  };
  $('botImgF').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    const r = await (await fetch('/api/recompensas/imagen?nombre=' + encodeURIComponent(f.name), { method: 'POST', body: f })).json();
    if (r.error) return toast('⚠ ' + r.error);
    BOT_IMGS = [...new Set([...BOT_IMGS, r.nombre])]; b.imagen = r.nombre; if (b.efecto === 'tuimagen' && !b.fx?.img) b.fx = { ...(b.fx || {}), img: r.nombre }; cambioBoton(); toast('✓ Imagen subida');
  };
}
function moverBoton(d) { const i = BOT_SEL, j = i + d; if (j < 0 || j >= BOT.length) return; [BOT[i], BOT[j]] = [BOT[j], BOT[i]]; BOT_SEL = j; cambioBoton(); }
function borrarBoton() { if (!confirm(`¿Borrar el botón «${BOT[BOT_SEL].nombre}»?`)) return; BOT.splice(BOT_SEL, 1); BOT_SEL = null; cambioBoton(); }
function oirSonido() { const b = BOT[BOT_SEL]; if (b?.sonido) Sonidos.any(b.sonido, b.volumen); }
// ajustes del efecto (cantidad, tamaño, velocidad…) con su vista previa
function pintarFx(b) { const el = $('botFx'); if (el) fxEditor(el, b, BOT_IMGS, () => { BOT_CAMBIOS = true; pintarLista(); }); }
// la vista de cada pantalla (caja.js): mover y cambiar el tamaño de la imagen
function pintarCaja(b) {
  const el = $('botCaja'); if (!el) return;
  cajaEditor(el, b, b.imagen ? '/recompensas/img/' + encodeURIComponent(b.imagen) : '', () => { BOT_CAMBIOS = true; pintarLista(); });
}
async function probarBoton() { const r = await api('/api/botonera/pulsar', { boton: BOT[BOT_SEL] }); toast(r.error ? '⚠ ' + r.error : '▶ Lanzado en el directo'); }
async function guardarBotones() {
  const r = await api('/api/botonera', { botones: BOT });
  if (r.error) return toast('⚠ ' + r.error);
  BOT = r.botones; BOT_CAMBIOS = false; pintarBotonesEd(); toast('✓ Deck guardado: ya sale en el móvil');
}
async function restaurarBotones() {
  if (!confirm('¿Volver a los botones de serie? Se pierden los que creaste.')) return;
  const r = await api('/api/botonera/restaurar'); BOT = r.botones; BOT_SEL = null; BOT_CAMBIOS = false; pintarBotonesEd(); toast('↺ Deck restablecido');
}

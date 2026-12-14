// ---------- página Alertas: el diseño de cada aviso, con vista previa en vivo ----------
// Usa lo del script principal: $, esc, api, toast. El diseño se guarda solo (POST /api/alertas) y el overlay
// de alertas lo recibe al momento. La vista previa es el mismo overlay (/overlay/alertas.html?vista=1).
const AD = window.AlertasDiseno;
let AL_TEMA_OV = 'clasico', AL_TEMAS_MOD = [], AL_MIS_FUENTES = [];
// plataforma que estás editando: '' = «Todas» (el diseño general) · tiktok, kick, twitch, youtube (su propio diseño, si lo activas)
let AL_PLAT = AD.PLATS[localStorage.getItem('alPlat')] ? localStorage.getItem('alPlat') : '';
const propioAl = () => !!(AL_PLAT && AL.plat?.[AL_PLAT]?.propio);
const tiposAl = () => (propioAl() ? AL.plat[AL_PLAT].tipos : AL.tipos);
let AL = null, AL_TIPO = localStorage.getItem('alTipo') || 'gift', AL_MEDIOS = [], AL_SONIDOS = [], AL_LISTA = false, AL_CAJA = { w: 600, h: 240 };

async function cargarAlertas() {
  const pide = u => fetch(u).then(r => r.json()).catch(() => null);
  const [d, m, s, e, mods, fts] = await Promise.all([pide('/api/alertas'), pide('/api/medios'), pide('/api/sonidos'), pide('/api/escena'), pide('/api/modulos/instalados'), pide('/api/fuentes')]);
  AL = AD.limpiar(d); AL_MEDIOS = m?.archivos || []; AL_SONIDOS = s?.files || [];
  // la vista previa usa el mismo estilo (tema, diseño, letra…) y el mismo tamaño de recuadro que tu overlay de alertas
  const ov = (e?.escena?.h || []).find(o => o.id === 'alertas' || /\/overlay\/alertas\.html/.test(o.src));
  if (ov) AL_CAJA = { w: ov.w || 600, h: ov.h || 240 };
  const q = new URLSearchParams(((ov?.src || '').split('?')[1]) || '');
  q.delete('solo'); q.set('vista', '1');
  const src = '/overlay/alertas.html?' + q;
  if ($('alFrame').getAttribute('src') !== src) { AL_LISTA = false; $('alFrame').src = src; }
  $('alMin').value = AL.min; $('alGrande').value = AL.grande;
  AL_TEMA_OV = q.get('diseno') || 'clasico'; if (AL_TEMA_OV === 'lcd') AL_TEMA_OV = 'digital'; // nombre viejo
  AL_TEMAS_MOD = (Array.isArray(mods) ? mods : mods?.instalados || []).filter(x => x.tipo === 'tema' || x.tipo === 'paquete' && x.escena?.tema?.incluir && x.escena.tema.base === 'propio').map(x => [x.id, x.nombre || x.id]);
  AL_MIS_FUENTES = fts?.archivos || [];
  pintarTemaAl();
  pintarPlatsAl(); pintarTiposAl(); pintarEditorAl(); medirMarco(); vistaAl();
}
addEventListener('message', m => { if (m.origin === location.origin && m.data?.alertasVista === 'lista') { AL_LISTA = true; vistaAl(); } });
function vistaAl(sonar, ciclo) { if (AL && AL_LISTA) $('alFrame').contentWindow.postMessage({ alertas: AL, tipo: AL_TIPO, plataforma: AL_PLAT, sonar: !!sonar, ciclo: !!ciclo }, location.origin); }
const alCiclo = () => vistaAl(false, true); // «Ver la animación»: entra, sale y vuelve a entrar
const alSonar = () => vistaAl(true);
function alProbarDirecto() { api('/api/test-alert', { tipo: AL_TIPO, plataforma: AL_PLAT }); toast('🔔 Alerta de prueba enviada (no cuenta para la meta)'); }

// ---------- guardar (solo, al cambiar algo) ----------
let alT = null;
function cambioAl(repintar) {
  vistaAl(); if (repintar) pintarEditorAl(); pintarTiposAl();
  $('alGuardado').textContent = '…'; clearTimeout(alT);
  alT = setTimeout(async () => {
    const r = await api('/api/alertas', AL);
    $('alGuardado').textContent = r.error ? '⚠ No se guardó' : '✓ Guardado';
  }, 350);
}
$('alMin').onchange = () => { AL.min = Math.max(0, Number($('alMin').value) || 0); cambioAl(); };
$('alGrande').onchange = () => { AL.grande = Math.max(1, Number($('alGrande').value) || 1); cambioAl(); };

// ---------- tema y letra de las alertas ----------
// de serie: Clásico y Neón · Digital, Pop, Táctico, Héroe y Noir se instalan (gratis) desde Módulos y salen en AL_TEMAS_MOD
const AL_TEMAS = [['clasico', 'Clásico'], ['neon', 'Neón']];
const AL_NOM = { digital: 'Digital', pop: 'Pop', tactico: 'Táctico', heroe: 'Héroe', noir: 'Noir' };
function pintarTemaAl() {
  const nom = Object.fromEntries([...Object.entries(AL_NOM), ...AL_TEMAS, ...AL_TEMAS_MOD]);
  const ya = AL.tema && AL_NOM[AL.tema] && !AL_TEMAS_MOD.some(x => x[0] === AL.tema) ? [[AL.tema, AL_NOM[AL.tema]]] : []; // el que ya tenías puesto
  $('alTemas').innerHTML = [['', `Igual que tus overlays (${nom[AL_TEMA_OV] || AL_TEMA_OV})`], ...AL_TEMAS, ...ya, ...AL_TEMAS_MOD]
    .map(([v, t]) => `<button data-v="${v}" class="${(AL.tema || '') === v ? 'on' : ''}">${t}</button>`).join('');
  $('alTemas').querySelectorAll('button').forEach(b => b.onclick = () => { AL.tema = b.dataset.v; pintarTemaAl(); cambioAl(); });
  // las letras: «igual que tus overlays» y luego todas por grupos (con su letra de muestra)
  const grupos = {}; Fuentes.LISTA.forEach(f => (grupos[f.g] ||= []).push(f));
  const opc = (id, n, fam) => `<option value="${id}" style="font-family:${fam.replace(/"/g, "'")}">${esc(n)}</option>`;
  const cuerpo = Fuentes.GRUPOS.filter(g => grupos[g]).map(g => `<optgroup label="${g}">${grupos[g].map(f => opc(f.id, f.n, f.fam)).join('')}</optgroup>`).join('')
    + (AL_MIS_FUENTES.length ? `<optgroup label="Tus letras">${AL_MIS_FUENTES.map(f => opc(f.id, f.n, `'SLP ${f.n}'`)).join('')}</optgroup>` : '');
  $('alFuente').innerHTML = '<option value="">Igual que tus overlays</option>' + cuerpo; $('alFuente').value = AL.fuente || '';
  $('alFuenteT').innerHTML = '<option value="">Igual que la letra</option>' + cuerpo; $('alFuenteT').value = AL.fuentet || '';
}
$('alFuente').onchange = e => { AL.fuente = e.target.value; cambioAl(); };
$('alFuenteT').onchange = e => { AL.fuentet = e.target.value; cambioAl(); };
['/overlay/fuentes/fuentes.css', '/overlay/fuentes/extra/fuentes-extra.css', '/fuentes-propias/fuentes.css'].forEach(h => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; document.head.appendChild(l); });

// ---------- plataformas: «Todas» o cada una con su diseño ----------
const AL_COLOR = { tiktok: 'var(--tt)', kick: 'var(--kick)', twitch: 'var(--twitch)', youtube: 'var(--yt)' };
function pintarPlatsAl() {
  $('alPlats').innerHTML = [['', 'Todas'], ...Object.entries(AD.PLATS)].map(([p, n]) => `<button data-p="${p}" class="${p === AL_PLAT ? 'on' : ''}">
    ${p ? `<i class="pt" style="--pc:${AL_COLOR[p]}"></i>` : ''}${n}${p && AL.plat?.[p]?.propio ? ' <small>propio</small>' : ''}</button>`).join('');
  $('alPlats').querySelectorAll('button').forEach(b => b.onclick = () => { AL_PLAT = b.dataset.p; localStorage.setItem('alPlat', AL_PLAT); pintarPlatsAl(); pintarTiposAl(); pintarEditorAl(); vistaAl(); });
  const n = AD.PLATS[AL_PLAT];
  $('alPropio').hidden = !AL_PLAT;
  if (AL_PLAT) {
    $('alPropioChk').checked = propioAl();
    $('alPropioTx').innerHTML = propioAl() ? `Lo que cambies aquí solo afecta a las alertas de <b>${n}</b>.`
      : `Ahora ${n} usa el diseño de «Todas». Actívalo para que las alertas de ${n} tengan su propio aspecto, sonido y textos.`;
    $('alPropioTit').textContent = 'Diseño propio para ' + n;
  }
}
function alPropio(on) {
  AL.plat ||= {};
  if (on) AL.plat[AL_PLAT] = { propio: true, tipos: JSON.parse(JSON.stringify(AL.tipos)) }; // empieza como «Todas»
  else delete AL.plat[AL_PLAT];
  pintarPlatsAl(); cambioAl(true);
  toast(on ? `✓ ${AD.PLATS[AL_PLAT]} tiene ahora su propio diseño` : `${AD.PLATS[AL_PLAT]} vuelve a usar el diseño de «Todas»`);
}
// ---------- lista de tipos ----------
function pintarTiposAl() {
  const lista = AL_PLAT ? AD.TIPOS_PLAT[AL_PLAT] : Object.keys(AD.TIPOS), T = tiposAl();
  if (!lista.includes(AL_TIPO)) AL_TIPO = lista[0];
  $('alTipos').innerHTML = lista.map(k => `<button data-t="${k}" class="${k === AL_TIPO ? 'on' : ''} ${T[k].on ? '' : 'off'}">
    <span>${AD.ICONOS[k]}</span>${AD.nombreTipo(k, AL_PLAT)}${T[k].on ? '' : ' <small>apagada</small>'}</button>`).join('');
  $('alTipos').querySelectorAll('button').forEach(b => b.onclick = () => { AL_TIPO = b.dataset.t; localStorage.setItem('alTipo', AL_TIPO); pintarTiposAl(); pintarEditorAl(); vistaAl(); });
}

// ---------- editor del tipo elegido ----------
const opciones = (lista, v) => Object.entries(lista).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('');
function opcionesSonido(v) {
  const n = typeof Sonidos !== 'undefined' ? Sonidos.nombres : {}; // Sonidos es «const» en sonidos.js: no está en window
  return Object.entries(n).map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('')
    + (AL_SONIDOS.length ? `<optgroup label="Tus sonidos">${AL_SONIDOS.map(f => `<option value="f:${esc(f)}"${'f:' + f === v ? ' selected' : ''}>${esc(f)}</option>`).join('')}</optgroup>` : '')
    + `<option value="0"${v === '0' ? ' selected' : ''}>Sin sonido</option>`;
}
function pintarEditorAl() {
  const c = tiposAl()[AL_TIPO], k = AL_TIPO;
  const rango = (id, min, max, step, v, txt) => `<div class="ctl"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><output>${txt}</output></div>`;
  $('alEd').innerHTML = `
    <div class="al-cab"><span class="al-ic">${AD.ICONOS[k]}</span><b>${AD.nombreTipo(k, AL_PLAT)}</b>
      <span class="al-on">${c.on ? 'Encendida' : 'Apagada'}</span><div class="interruptor ${c.on ? 'on' : ''}" id="alOn" title="Encender / apagar este aviso"></div></div>

    <div class="al-sec">Forma</div>
    <div class="set"><div class="tx"><b>Formato</b></div><div class="seg al-seg" id="alFormato">${Object.entries(AD.FORMATOS).map(([v, t]) => `<button data-v="${v}" class="${v === c.formato ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="set"><div class="tx"><b>Tamaño</b></div>${rango('alTam', .5, 2.5, .05, c.tamano, Math.round(c.tamano * 100) + '%')}</div>

    <div class="al-sec">Fondo y colores</div>
    <div class="set"><div class="tx"><b>Fondo</b></div><span class="al-fila"><select id="alFondo">${opciones(AD.FONDOS, c.fondo)}</select>
      <input type="color" id="alColor" value="${c.color}" ${c.fondo === 'color' ? '' : 'hidden'} title="Color del fondo"></span></div>
    <div class="set"><div class="tx"><b>Color del texto</b><span>Sin marcar: el de tu tema.</span></div><span class="al-fila"><input type="checkbox" id="alTxtOn" ${c.texto ? 'checked' : ''}><input type="color" id="alTxt" value="${c.texto || '#ffffff'}" ${c.texto ? '' : 'disabled'}></span></div>
    <div class="set"><div class="tx"><b>Color de detalle</b><span>Sin marcar: el de cada plataforma.</span></div><span class="al-fila"><input type="checkbox" id="alAccOn" ${c.acento ? 'checked' : ''}><input type="color" id="alAcc" value="${c.acento || '#8b5cf6'}" ${c.acento ? '' : 'disabled'}></span></div>

    <div class="al-sec">Imagen o GIF</div>
    <div class="set"><div class="tx"><b>Imagen</b></div><select id="alMedia">${opciones(AD.MEDIOS, c.media)}</select></div>
    <div id="alPropia" ${c.media === 'propia' ? '' : 'hidden'}>
      <div class="galeria al-gal">${AL_MEDIOS.map(m => `<span class="al-it"><button class="it ${m.nombre === c.archivo ? 'on' : ''}" data-f="${esc(m.nombre)}" title="${esc(m.nombre)}">${m.video
        ? `<video src="/recompensas/img/${encodeURIComponent(m.nombre)}" muted autoplay loop playsinline></video>` : `<img src="/recompensas/img/${encodeURIComponent(m.nombre)}" alt="">`}</button><button class="al-x" data-del="${esc(m.nombre)}" title="Borrar esta imagen" aria-label="Borrar ${esc(m.nombre)}">🗑</button></span>`).join('')}
        <label class="it al-subir" title="Subir imagen, GIF o vídeo">⬆<small>Subir</small><input type="file" id="alSubir" accept=".png,.jpg,.jpeg,.gif,.webp,.webm,.mp4,image/*,video/webm,video/mp4" hidden></label></div>
      ${AL_MEDIOS.length ? '' : '<p class="nota" style="margin:0 0 8px">Sube un GIF, una imagen o un vídeo corto (webm o mp4).</p>'}
    </div>
    <div class="set" ${c.media === 'ninguna' ? 'hidden' : ''}><div class="tx"><b>Tamaño de la imagen</b></div>${rango('alMTam', .5, 3, .05, c.mediaTam, Math.round(c.mediaTam * 100) + '%')}</div>

    <div class="al-sec">Texto</div>
    <p class="al-ayuda">Escribe lo que quieras que diga. Se cambian solos: <b>${AD.HUECOS[k]}</b> {plataforma}. Vacío = lo de siempre.</p>
    <div class="set"><div class="tx"><b>Etiqueta de arriba</b><span>La línea pequeña, por ejemplo «TIKTOK · ${esc(AD.ETIQUETA[k]).toUpperCase()}».</span></div>
      <span class="al-fila"><input type="checkbox" id="alEtqOn" ${c.verEtiqueta ? 'checked' : ''} title="Enseñar la etiqueta"><input type="text" id="alEtq" maxlength="60" value="${esc(c.etiqueta)}" placeholder="{plataforma} · ${esc(AD.ETIQUETA[k])}" ${c.verEtiqueta ? '' : 'disabled'} style="max-width:240px"></span></div>
    <div class="set"><div class="tx"><b>Título en grande</b><span>Lo de siempre: el nombre. Por ejemplo <b>Gracias {user}</b>.</span></div>
      <input type="text" id="alTit" maxlength="80" value="${esc(c.titulo)}" placeholder="{user}" style="max-width:320px"></div>
    <div class="set"><div class="tx"><b>Mensaje de debajo</b><span>Por ejemplo <b>${esc(AD.EJEMPLOS[k])}</b>.</span></div>
      <input type="text" id="alMsg" maxlength="120" value="${esc(c.mensaje)}" placeholder="${esc(AD.EJEMPLOS[k])}" style="max-width:320px"></div>
    <div class="al-ideas"><span>💡 Ideas:</span>${(AD.IDEAS[k] || []).map((x, i) => `<button class="btn" data-i="${i}" title="${esc(x[1])}">${esc(x[0])} · ${esc(x[1])}</button>`).join('')}
      ${c.titulo || c.mensaje || c.etiqueta ? '<button class="btn" data-i="-1">↺ Lo de siempre</button>' : ''}</div>

    <div class="al-sec">Animaciones</div>
    <div class="set"><div class="tx"><b>Al entrar</b></div><select id="alAnim">${opciones(AD.ANIMS, c.anim)}</select></div>
    <div class="set"><div class="tx"><b>Al irse</b></div><select id="alSalida">${opciones(AD.SALIDAS, c.salida)}</select></div>
    <div class="set"><div class="tx"><b>Mientras se ve</b><span>Un efecto que se repite en la tarjeta.</span></div><select id="alEfecto">${opciones(AD.EFECTOS, c.efecto)}</select></div>
    <div class="al-fila" style="justify-content:flex-end"><button class="btn" onclick="alCiclo()">▶ Ver la animación</button></div>

    <div class="al-sec">Sonido y tiempo</div>
    <div class="set"><div class="tx"><b>Sonido</b></div><span class="al-fila"><select id="alSnd">${opcionesSonido(c.sonido)}</select>
      <button class="btn" onclick="alSonar()" title="Escuchar">▶</button><label class="btn" title="Subir mp3, wav u ogg">⬆<input type="file" id="alSubirSnd" accept=".mp3,.ogg,.wav,.m4a,.aac,.webm,.opus,audio/*" hidden></label></span></div>
    <div class="set"><div class="tx"><b>Volumen</b></div>${rango('alVol', 0, 1, .05, c.volumen, Math.round(c.volumen * 100) + '%')}</div>
    <div class="set"><div class="tx"><b>Cuánto dura (segundos)</b></div>${rango('alSeg', 2, 30, 1, c.segundos, c.segundos + ' s')}</div>

    <div class="al-pie"><button class="btn" id="alTodas" title="Formato, tamaño, fondo, colores, imagen y animaciones (no los textos ni el sonido)">📋 Usar esta forma en todas</button>
      <button class="btn" id="alReset">↺ Como venía</button></div>`;

  const set = (prop, v, repintar) => { c[prop] = v; cambioAl(repintar); };
  $('alOn').onclick = () => set('on', !c.on, true);
  $('alFormato').querySelectorAll('button').forEach(b => b.onclick = () => set('formato', b.dataset.v, true));
  const deslizador = (id, prop, txt) => $(id).oninput = e => { const v = Number(e.target.value); e.target.nextElementSibling.textContent = txt(v); set(prop, v); };
  deslizador('alTam', 'tamano', v => Math.round(v * 100) + '%');
  deslizador('alMTam', 'mediaTam', v => Math.round(v * 100) + '%');
  deslizador('alVol', 'volumen', v => Math.round(v * 100) + '%');
  deslizador('alSeg', 'segundos', v => v + ' s');
  $('alAnim').onchange = e => { set('anim', e.target.value); alCiclo(); };
  $('alSalida').onchange = e => { set('salida', e.target.value); alCiclo(); };
  $('alEfecto').onchange = e => set('efecto', e.target.value);
  $('alEtqOn').onchange = e => set('verEtiqueta', e.target.checked, true);
  $('alEtq').oninput = e => set('etiqueta', e.target.value);
  $('alTit').oninput = e => set('titulo', e.target.value);
  $('alEd').querySelectorAll('.al-ideas [data-i]').forEach(b => b.onclick = () => {
    const x = (AD.IDEAS[k] || [])[+b.dataset.i];
    Object.assign(c, x ? { titulo: x[0], mensaje: x[1] } : { titulo: '', mensaje: '', etiqueta: '', verEtiqueta: true });
    cambioAl(true);
  });
  $('alFondo').onchange = e => set('fondo', e.target.value, true);
  $('alColor').oninput = e => set('color', e.target.value);
  $('alTxtOn').onchange = e => set('texto', e.target.checked ? $('alTxt').value : '', true);
  $('alTxt').oninput = e => set('texto', e.target.value);
  $('alAccOn').onchange = e => set('acento', e.target.checked ? $('alAcc').value : '', true);
  $('alAcc').oninput = e => set('acento', e.target.value);
  $('alMedia').onchange = e => { c.media = e.target.value; if (c.media === 'propia' && !c.archivo && AL_MEDIOS[0]) c.archivo = AL_MEDIOS[0].nombre; cambioAl(true); };
  $('alEd').querySelectorAll('.al-gal .it[data-f]').forEach(b => b.onclick = () => set('archivo', b.dataset.f, true));
  $('alEd').querySelectorAll('.al-gal .al-x').forEach(b => b.onclick = () => borrarImgAl(b.dataset.del));
  $('alMsg').oninput = e => set('mensaje', e.target.value);
  $('alSnd').onchange = e => { set('sonido', e.target.value); alSonar(); };
  $('alSubir').onchange = e => subirAl(e.target.files[0], 'imagen');
  $('alSubirSnd').onchange = e => subirAl(e.target.files[0], 'sonido');
  $('alTodas').onclick = () => {
    for (const t of Object.values(tiposAl())) for (const p of ['formato', 'tamano', 'fondo', 'color', 'texto', 'acento', 'media', 'archivo', 'mediaTam', 'anim', 'salida', 'efecto']) t[p] = c[p];
    cambioAl(); toast('✓ Todas las alertas tienen ahora esta forma');
  };
  $('alReset').onclick = () => { tiposAl()[k] = AD.tipoPorDefecto(k); cambioAl(true); toast('↺ ' + AD.nombreTipo(k, AL_PLAT) + ' como venía'); };
}

// borrar una imagen subida (de la galería de todos): los avisos que la usaban vuelven a su icono
async function borrarImgAl(n) {
  if (!confirm(`¿Borrar la imagen «${n}»? Se quita de tus imágenes y de los avisos que la usan.`)) return;
  try { await fetch('/api/recompensas/imagen/' + encodeURIComponent(n), { method: 'DELETE' }); } catch { return toast('⚠ No se pudo borrar'); }
  for (const g of [AL.tipos, ...Object.values(AL.plat || {}).map(p => p.tipos)]) for (const t of Object.values(g || {})) if (t.archivo === n) { t.archivo = ''; t.media = 'auto'; }
  AL_MEDIOS = AL_MEDIOS.filter(m => m.nombre !== n); cambioAl(true); toast('🗑 Borrada');
}
// subir una imagen / GIF / vídeo (a la misma carpeta que Recompensas) o un sonido (el mismo sitio que Overlays)
async function subirAl(f, que) {
  if (!f) return;
  const url = que === 'imagen' ? '/api/recompensas/imagen?nombre=' : '/api/sonidos?nombre=';
  toast('⏳ Subiendo ' + f.name + '…');
  let r; try { r = await (await fetch(url + encodeURIComponent(f.name), { method: 'POST', headers: { 'Content-Type': f.type || 'application/octet-stream' }, body: f })).json(); } catch { r = { error: 'No se pudo subir' }; }
  if (r.error || r.ok === false) return toast('⚠ ' + (r.error || 'No se pudo subir'));
  const c = tiposAl()[AL_TIPO];
  if (que === 'imagen') { AL_MEDIOS = (await (await fetch('/api/medios')).json()).archivos || AL_MEDIOS; c.media = 'propia'; c.archivo = r.nombre; }
  else { AL_SONIDOS = (await (await fetch('/api/sonidos')).json()).files || AL_SONIDOS; c.sonido = 'f:' + r.name; }
  cambioAl(true); toast('✓ Subido');
}

// ---------- marco de la vista previa: el tamaño real del recuadro de alertas, encogido para caber ----------
function medirMarco() {
  const m = $('alMarco'), f = $('alFrame'), w = m.clientWidth || 400;
  const z = Math.min(1, w / AL_CAJA.w);
  f.style.width = AL_CAJA.w + 'px'; f.style.height = AL_CAJA.h + 'px'; f.style.transform = `scale(${z})`;
  m.style.height = Math.round(AL_CAJA.h * z) + 'px';
}
new ResizeObserver(medirMarco).observe($('alMarco'));
$('alFondoVista').querySelectorAll('button').forEach(b => b.onclick = () => {
  $('alFondoVista').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  $('alMarco').dataset.fondo = b.dataset.v;
});

document.head.insertAdjacentHTML('beforeend', `<style>
.al .lec-head { align-items: center; }
.al-guardado { color: var(--mut); font-size: 13px; white-space: nowrap; }
.al-plats { display: flex; flex-wrap: wrap; gap: 6px; margin: 2px 0 10px; }
.al-plats button { display: flex; align-items: center; gap: 2px; padding: 7px 16px; border-radius: 12px; border: 1px solid var(--line-2); background: var(--card-2, var(--card)); color: var(--txt); font-weight: 700; cursor: pointer; }
.al-plats button.on { background: var(--grad, var(--acc)); color: #fff; border-color: transparent; }
.al-plats button small { font-weight: 600; opacity: .75; margin-left: 4px; }
.al-propio { display: flex; align-items: center; gap: 14px; padding: 12px 16px; margin: 0 0 12px; }
.al-propio .tx { flex: 1; } .al-propio .tx span { display: block; color: var(--mut); font-size: .88rem; margin-top: 2px; }
.al-tipos { display: flex; flex-wrap: wrap; gap: 8px; margin: 2px 0 16px; }
.al-tipos button { display: flex; align-items: center; gap: 7px; padding: 8px 14px; border-radius: 99px; border: 1px solid var(--line-2); background: var(--card); color: var(--txt); font-weight: 600; cursor: pointer; }
.al-tipos button.on { border-color: var(--acc, #8b5cf6); background: color-mix(in srgb, var(--acc, #8b5cf6) 16%, var(--card)); }
.al-tipos button.off { opacity: .6; }
.al-tipos small { color: var(--mut); font-weight: 500; }
.al-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 16px; align-items: start; }
@media (max-width: 1100px) { .al-grid { grid-template-columns: 1fr; } }
.al-vista-col { position: sticky; top: 12px; display: flex; flex-direction: column; gap: 12px; }
.al-vista-col .card { margin: 0; }
.al-cab { display: flex; align-items: center; gap: 10px; padding-bottom: 8px; }
.al-cab b { font-size: 17px; flex: 1; } .al-ic { font-size: 22px; } .al-on { color: var(--mut); font-size: 13px; }
.al-sec { margin: 14px 0 0; padding-top: 12px; border-top: 1px solid var(--line); color: var(--mut); font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
.al-ed .set { padding: 9px 0; border: 0; }
.al-ed .ctl { display: flex; align-items: center; gap: 8px; } .al-ed .ctl output { min-width: 44px; text-align: right; color: var(--mut); font-size: 13px; }
.al-ed .ctl input[type=range] { width: 170px; }
.al-fila { display: flex; align-items: center; gap: 6px; }
.al-seg { flex-wrap: wrap; } .al-seg button { white-space: nowrap; }
.al-gal { padding: 6px 0 10px; }
.al-gal .it { cursor: pointer; padding: 0; overflow: hidden; }
.al-it { position: relative; display: inline-flex; }
.al-x { position: absolute; top: 4px; right: 4px; border: 0; background: rgba(0,0,0,.7); color: #fff; border-radius: 7px; cursor: pointer; font-size: 15px; line-height: 1; padding: 4px 5px; font-family: "Segoe UI Emoji", sans-serif; }
.al-x:hover, .al-x:focus-visible { opacity: 1; background: #c0392b; }
.al-gal .it.on { outline: 2px solid var(--acc, #8b5cf6); outline-offset: 1px; }
.al-gal .it img, .al-gal .it video { max-width: 76px; max-height: 76px; object-fit: contain; }
.al-subir { cursor: pointer; flex-direction: column; color: var(--mut); font-size: 22px; display: grid !important; place-items: center; }
.al-subir small { font-size: 11px; }
.al-ayuda { color: var(--mut); font-size: 13px; margin: 8px 0 2px; }
.al-ideas { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 4px 0 6px; }
.al-ideas span { color: var(--mut); font-size: 13px; }
.al-ideas .btn { font-size: 12px; padding: 4px 10px; font-weight: 500; }
.al-temas { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
.al-temas button { padding: 6px 12px; border-radius: 99px; border: 1px solid var(--line-2); background: var(--bg); color: var(--txt); font-weight: 600; font-size: 12.5px; cursor: pointer; }
.al-temas button.on { border-color: var(--acc, #8b5cf6); background: color-mix(in srgb, var(--acc, #8b5cf6) 18%, var(--card)); }
.al-tema .set { padding: 8px 0; border: 0; } .al-tema select { max-width: 220px; }
.al-pie { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--line); }
.al-vista-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.al-vista-bar .seg button { padding: 4px 10px; font-size: 12.5px; }
.al-marco { position: relative; overflow: hidden; border-radius: 10px; background: radial-gradient(120% 120% at 20% 0%, #2a3142, #11141b); }
.al-marco[data-fondo=claro] { background: linear-gradient(135deg, #f3f4f7, #d9dce4); }
.al-marco[data-fondo=cuadros] { background: repeating-conic-gradient(#3a3d46 0 25%, #2b2e36 0 50%) 0 0 / 22px 22px; }
.al-marco iframe { position: absolute; left: 0; top: 0; border: 0; transform-origin: 0 0; background: transparent; }
.al-vista-bot { display: flex; gap: 8px; justify-content: flex-end; margin-top: 10px; }
</style>`);
if ($("p-alertas").classList.contains("on")) cargarAlertas(); // si la app se abrió en esta página

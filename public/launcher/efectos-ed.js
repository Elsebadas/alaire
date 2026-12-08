// ---------- Efectos en pantalla: la lista (por grupos) y el panel para ajustarlos, con vista previa ----------
// Lo usan la Botonera (botones.js) y Recompensas (recompensas.js). Efectos viene de /overlay/efectos-lista.js.
document.head.insertAdjacentHTML('beforeend', `<style>
  .fxed { display: grid; grid-template-columns: minmax(260px, 1fr) minmax(240px, 1.1fr); gap: 14px; padding: 12px; border-radius: 12px; border: 1px solid var(--line-2, #333); background: rgba(255,255,255,.025); }
  @media (max-width: 760px) { .fxed { grid-template-columns: 1fr; } }
  .fxed .ctl { display: grid; gap: 9px; align-content: start; }
  .fxed .ctl > label { display: grid; gap: 4px; font-size: 12.5px; color: var(--mut, #999); }
  .fxed .ctl .fila { display: flex; align-items: center; gap: 8px; } .fxed .ctl .fila input[type=range] { flex: 1; }
  .fxed output { min-width: 62px; font-size: 12px; color: var(--txt, #eee); text-align: right; }
  .fxed .ctl select, .fxed .ctl input[type=text] { width: 100%; }
  .fxed .chk { display: flex !important; align-items: center; gap: 6px; color: var(--txt, #eee); font-size: 12.5px; }
  .fxed .tit { font-weight: 700; font-size: 13px; color: var(--txt, #eee); display: flex; align-items: center; gap: 8px; } .fxed .tit .sp { flex: 1; }
  .fxed .tit .btn { padding: 4px 9px; font-size: 12px; }
  .fxed .pv { position: relative; border-radius: 10px; overflow: hidden; background: radial-gradient(circle at 30% 20%, #2a2f45, #0d0e14 70%); border: 1px solid var(--line-2, #333); align-self: start; }
  .fxed .pv iframe { position: absolute; left: 0; top: 0; width: 1280px; height: 720px; border: 0; transform-origin: 0 0; pointer-events: none; }
  .fxed .pv small { position: absolute; left: 8px; bottom: 6px; font-size: 11px; color: rgba(255,255,255,.55); }
  .fxed .ayuda { font-size: 11.5px; color: var(--mut, #999); line-height: 1.35; }
</style>`);

// el desplegable de efectos, por grupos · ninguno = el valor de «sin efecto» ('' en la botonera, 'ninguno' en recompensas)
function selectEfecto(attr, valor, ninguno = '', textoNinguno = 'Ninguno') {
  const grupos = {};
  for (const [k, v] of Object.entries(Efectos.lista)) (grupos[v.g] ||= []).push([k, v.n]);
  const o = (k, t) => `<option value="${esc(k)}" ${k === valor ? 'selected' : ''}>${esc(t)}</option>`;
  return `<select ${attr}>${o(ninguno, textoNinguno)}${Object.entries(grupos).map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(([k, t]) => o(k, t)).join('')}</optgroup>`).join('')}</select>`;
}
const efectoAjustable = id => Efectos.esPart(id) || Efectos.lista[id]?.color;

// panel de ajustes: obj = { efecto, fx } (el botón o la regla) · imagenes = las subidas · alCambiar() = guardar
function fxEditor(el, obj, imagenes, alCambiar) {
  const id = obj.efecto, info = Efectos.lista[id];
  if (!info || info.tipo === 'golpe' && !info.color) { el.innerHTML = info ? `<div class="fxed"><div class="ctl"><div class="tit">${esc(info.n)}</div><p class="ayuda">Este efecto no tiene ajustes. Mira cómo queda a la derecha.</p></div><div class="pv"><iframe></iframe><small>Vista previa</small></div></div>` : ''; if (info) vista(); return; }
  const fx = obj.fx || {}, part = info.tipo === 'part';
  const rango = (k, min, max, paso, txt) => `<label>${txt}<span class="fila"><input type="range" data-fx="${k}" min="${min}" max="${max}" step="${paso}" value="${fx[k] ?? 1}"><output>${veces(fx[k] ?? 1)}</output></span></label>`;
  const opt = (v, t, sel) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`;
  el.innerHTML = `<div class="fxed"><div class="ctl">
      <div class="tit">✨ Ajustar «${esc(info.n.replace(/ \(.*\)/, ''))}»<span class="sp"></span><button class="btn" type="button" data-fxreset>↺ Como venía</button></div>
      ${part ? rango('cantidad', .2, 3, .1, 'Cantidad') + rango('tamano', .4, 3, .1, 'Tamaño') + rango('velocidad', .3, 3, .1, 'Velocidad')
        + `<label>Dirección<select data-fx="direccion">${Object.entries(Efectos.DIRS).map(([v, t]) => opt(v, t, fx.direccion || '')).join('')}</select></label>` : ''}
      ${info.emojis ? `<label>Tus emojis <small style="opacity:.7">(opcional: pon los que quieras, p. ej. 🐸🍕💀)</small><input type="text" data-fx="emojis" maxlength="40" value="${esc(fx.emojis || '')}" placeholder="Los de siempre"></label>` : ''}
      ${info.color ? `<label>Color<span class="fila"><input type="color" data-fx="color" value="${esc(fx.color || '#ff3d6e')}"><label class="chk"><input type="checkbox" data-fx="sincolor" ${fx.color ? '' : 'checked'}> ${id === 'rayo' ? 'Blanco' : 'Colores variados'}</label></span></label>` : ''}
      ${info.img ? `<label>Tu imagen (sube una con ⬆ en «Imagen» y elígela aquí)<select data-fx="img">${opt('', imagenes.length ? 'Elige una imagen…' : 'Aún no has subido ninguna', fx.img || '')}${imagenes.map(n => opt(n, n, fx.img || '')).join('')}</select></label>` : ''}
    </div><div class="pv"><iframe></iframe><small>Vista previa · así se verá en el directo</small></div></div>`;
  el.querySelectorAll('[data-fx]').forEach(c => c.oninput = c.onchange = () => {
    const k = c.dataset.fx, f = obj.fx = { ...(obj.fx || {}) };
    if (k === 'sincolor') { if (c.checked) delete f.color; else f.color = el.querySelector('[data-fx="color"]').value; }
    else if (k === 'color') { f.color = c.value; el.querySelector('[data-fx="sincolor"]').checked = false; }
    else if (c.type === 'range') { f[k] = Number(c.value); c.nextElementSibling.textContent = veces(f[k]); }
    else if (c.value) f[k] = c.value; else delete f[k];
    obj.fx = Efectos.limpiarFx(f); alCambiar(); vista();
  });
  el.querySelector('[data-fxreset]').onclick = () => { obj.fx = null; alCambiar(); fxEditor(el, obj, imagenes, alCambiar); };
  vista();
  function veces(v) { v = Number(v); return v === 1 ? 'Normal' : '×' + v.toFixed(1).replace('.0', ''); }
  // la vista previa es el overlay de verdad a 1280×720, encogido para que quepa
  function vista() {
    const pv = el.querySelector('.pv'), fr = pv?.querySelector('iframe'); if (!fr) return;
    const encaja = () => { const k = pv.clientWidth / 1280; fr.style.transform = `scale(${k})`; pv.style.height = 720 * k + 'px'; };
    encaja(); if (!pv._ro) { pv._ro = new ResizeObserver(encaja); pv._ro.observe(pv); }
    // solo se anima mientras se ve: si haces scroll o cambias de página, se para (no gasta)
    const url = () => `/overlay/efectos.html?mudo=1&repetir=1&segundos=4&probar=${encodeURIComponent(obj.efecto)}&fx=${encodeURIComponent(JSON.stringify(obj.fx || {}))}`;
    pv._url = url;
    if (!pv._io) { pv._io = new IntersectionObserver(([en]) => { pv._visto = en.isIntersecting; const f = pv.querySelector('iframe'); if (!f) return;
      if (!pv._visto) f.src = 'about:blank'; else if (pv._url) f.src = pv._url(); }); pv._io.observe(pv); }
    clearTimeout(el._t);
    el._t = setTimeout(() => { if (pv._visto !== false) fr.src = url(); }, 250);
  }
}

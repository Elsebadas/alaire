// ---------- Dónde sale la imagen o GIF: una vista de cada pantalla (Kick/OBS en horizontal y TikTok en vertical) ----------
// Arrastras la imagen para moverla y tiras de la esquina para hacerla más grande o más pequeña. De fondo, tus overlays.
// Se guarda como caja: { h: {x, y, w, h}, v: {x, y, w, h} } en % de la pantalla.
(() => {
  const css = document.createElement('style');
  css.textContent = `
  .cajas { display: flex; gap: 22px; flex-wrap: wrap; align-items: flex-start; }
  .cj-col { display: flex; flex-direction: column; gap: 7px; }
  .cj-t { font-size: 12.5px; font-weight: 650; color: var(--txt, #eef0f4); }
  .cj-pan { position: relative; background: #11131a repeating-conic-gradient(#171a23 0 25%, #11131a 0 50%) 0 0 / 16px 16px; border: 1px solid var(--line, #2a2e3a);
    border-radius: 8px; overflow: hidden; user-select: none; touch-action: none; }
  .cj-pan.h { width: 400px; height: 225px; } .cj-pan.v { width: 158px; height: 281px; }
  .cj-ov { position: absolute; border: 1px dashed rgba(255,255,255,.22); border-radius: 3px; color: rgba(255,255,255,.4); font-size: 9.5px; padding: 1px 3px;
    overflow: hidden; pointer-events: none; text-transform: capitalize; }
  .cj-box { position: absolute; outline: 2px solid var(--acc, #7c5cff); background: rgba(124,92,255,.14); cursor: move; display: grid; place-items: center; }
  .cj-box img { width: 100%; height: 100%; object-fit: contain; pointer-events: none; }
  .cj-box span { font-size: 11px; color: #cfc4ff; pointer-events: none; text-align: center; }
  .cj-asa { position: absolute; right: 2px; bottom: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--acc, #7c5cff); border: 2px solid #fff; cursor: nwse-resize; }
  .cj-bot { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .cj-bot button { font: inherit; font-size: 12px; padding: 4px 9px; border-radius: 7px; background: var(--card-2, #1f222b); color: inherit; border: 1px solid var(--line, #2a2e3a); cursor: pointer; }
  .cj-ayuda { color: var(--mut, #9aa0ad); font-size: 11.5px; max-width: 400px; }
  .cj-modo { display: flex; gap: 0; } .cj-modo button { font: inherit; font-size: 12px; padding: 4px 11px; background: var(--card-2, #1f222b); color: var(--mut, #9aa0ad);
    border: 1px solid var(--line, #2a2e3a); cursor: pointer; } .cj-modo button:first-child { border-radius: 7px 0 0 7px; } .cj-modo button:last-child { border-radius: 0 7px 7px 0; border-left: 0; }
  .cj-modo button.on { background: var(--acc, #7c5cff); color: #fff; border-color: var(--acc, #7c5cff); }
  .cj-box { overflow: visible; } .cj-box img { position: absolute; inset: 0; }
  .cj-mover { display: none; position: absolute; left: 4px; top: 4px; font: 600 10.5px/1 system-ui, sans-serif; padding: 4px 6px; border-radius: 5px; background: rgba(0,0,0,.7); color: #fff; cursor: move; z-index: 2; }
  .cj-box.rec .cj-mover { display: block; }
  .cj-asa { z-index: 2; }`;
  document.head.appendChild(css);

  const PX = { h: [1920, 1080], v: [1080, 1920] };
  const NOMBRES = { alertas: 'alertas', chat: 'chat', meta: 'meta', top: 'top', likes: 'likes', musica: 'música', redes: 'redes', regalos: 'regalos',
    encuesta: 'encuesta', sorteo: 'sorteo', cola: 'cola', lector: 'lector', espectadores: 'espectadores', metas: 'metas' };
  const POS = { centro: [.5, .5], arriba: [.5, 0], abajo: [.5, 1], izquierda: [0, .5], derecha: [1, .5], 'arriba-izq': [0, 0], 'arriba-der': [1, 0], 'abajo-izq': [0, 1], 'abajo-der': [1, 1] };
  let escena = null;
  const cargarEscena = () => escena || (escena = fetch('/api/escena').then(r => r.json()).then(j => j.escena || {}).catch(() => ({})));
  const r1 = n => Math.round(n * 10) / 10;

  // la caja guardada, o la que salía con el tamaño y la posición de antes
  window.cajaDe = (o, f) => {
    const c = o.caja?.[f]; if (c) return { ...c };
    const t = Number(f === 'v' ? o.tamanoV : o.tamano) || (f === 'v' ? 60 : 50), [ax, ay] = POS[o.posicion] || POS.centro;
    return { x: r1(ax * (100 - t)), y: r1(ay * (100 - t)), w: t, h: t };
  };

  // el: dónde pintarlo · o: el botón o la recompensa (se le pone o.caja) · img: url de la imagen o '' · cambio: se llama al mover
  window.cajaEditor = async (el, o, img, cambio) => {
    o.caja = { h: cajaDe(o, 'h'), v: cajaDe(o, 'v') };
    el.innerHTML = `<div class="cajas">${['h', 'v'].map(f => `<div class="cj-col">
      <div class="cj-t">${f === 'h' ? 'Kick / OBS · horizontal' : 'TikTok · vertical'}</div>
      <div class="cj-modo"><button type="button" data-m="contain" title="Se ve la imagen entera, sin cortar">Entera</button><button type="button" data-m="cover" title="Rellena la caja y corta lo que sobra: arrastra la imagen para elegir qué parte se ve">✂ Recortar</button></div>
      <div class="cj-pan ${f}" data-f="${f}"><div class="cj-box">${img ? `<img src="${img}" alt="">` : '<span>Tu imagen<br>o GIF</span>'}<b class="cj-mover" title="Arrastra para mover la caja">✥ mover</b><i class="cj-asa" title="Tira para cambiar el tamaño"></i></div></div>
      <div class="cj-bot"><button type="button" data-a="centro">Centrar</button><button type="button" data-a="grande">Grande</button><button type="button" data-a="esquina">Esquina</button><button type="button" data-a="toda" title="Ocupa toda la pantalla, recortada">Toda la pantalla</button></div>
      <small class="cj-ayuda"></small>
    </div>`).join('')}</div>`;
    const esc = await cargarEscena();
    let nw = 0, nh = 0; // tamaño real de la imagen
    const im0 = el.querySelector('img'); if (im0) { await new Promise(r => { if (im0.complete) r(); im0.onload = im0.onerror = r; }); nw = im0.naturalWidth; nh = im0.naturalHeight; }
    const ratio = nw && nh ? nw / nh : 0;

    el.querySelectorAll('.cj-pan').forEach(pan => {
      const f = pan.dataset.f, [W, H] = PX[f], col = pan.parentNode, box = pan.querySelector('.cj-box'), im = box.querySelector('img'), ayuda = col.querySelector('.cj-ayuda');
      // tus overlays de esa pantalla, de fondo, para ver dónde caben las cosas
      pan.insertAdjacentHTML('afterbegin', (esc[f] || []).filter(x => x.on).map(x => `<div class="cj-ov" style="left:${x.x / W * 100}%;top:${x.y / H * 100}%;width:${x.w / W * 100}%;height:${x.h / H * 100}%">${NOMBRES[x.id] || ''}</div>`).join(''));
      const recorta = () => o.caja[f].fit === 'cover';
      // entera: la caja tiene la forma de la imagen · recortar: la caja tiene la forma que quieras y la imagen la rellena
      const ajustar = c => {
        if (ratio && c.fit !== 'cover') c.h = c.w * W / (H * ratio);
        if (c.h > 100) { c.w = c.fit !== 'cover' ? c.w * 100 / c.h : c.w; c.h = 100; }
        c.w = Math.max(4, Math.min(100, c.w)); c.h = Math.max(4, Math.min(100, c.h));
        c.x = Math.max(0, Math.min(100 - c.w, c.x)); c.y = Math.max(0, Math.min(100 - c.h, c.y));
        for (const k of ['x', 'y', 'w', 'h']) c[k] = r1(c[k]);
        c.px = Math.max(0, Math.min(100, Math.round(c.px ?? 50))); c.py = Math.max(0, Math.min(100, Math.round(c.py ?? 50)));
        return c;
      };
      const pintar = () => {
        const c = o.caja[f];
        Object.assign(box.style, { left: c.x + '%', top: c.y + '%', width: c.w + '%', height: c.h + '%', cursor: recorta() ? 'grab' : 'move' });
        if (im) Object.assign(im.style, { objectFit: recorta() ? 'cover' : 'contain', objectPosition: recorta() ? `${c.px}% ${c.py}%` : 'center' });
        box.classList.toggle('rec', recorta());
        col.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === (c.fit || 'contain')));
        ayuda.textContent = recorta() ? 'Arrastra la imagen para elegir qué parte se ve · «✥ mover» mueve la caja' : 'Arrastra para moverla · tira del círculo para el tamaño';
      };
      o.caja[f] = ajustar(o.caja[f]); pintar();

      // entera: arrastrar = mover · recortar: arrastrar = encuadre (qué parte se ve) y «✥ mover» = mover · círculo = tamaño
      box.onpointerdown = e => {
        e.preventDefault(); box.setPointerCapture(e.pointerId);
        const r = pan.getBoundingClientRect(), b = box.getBoundingClientRect(), ini = { ...o.caja[f] }, x0 = e.clientX, y0 = e.clientY;
        const tipo = e.target.classList.contains('cj-asa') ? 'tam' : recorta() && !e.target.classList.contains('cj-mover') ? 'encuadre' : 'mover';
        // cuánto sobra de la imagen por cada lado (para que el encuadre siga al ratón)
        const k = nw ? Math.max(b.width / nw, b.height / nh) : 1, sobraX = nw * k - b.width, sobraY = nh * k - b.height;
        box.onpointermove = m => {
          const mx = m.clientX - x0, my = m.clientY - y0, dx = mx / r.width * 100, dy = my / r.height * 100;
          o.caja[f] = ajustar(tipo === 'tam' ? { ...ini, w: ini.w + dx, h: ini.h + dy }
            : tipo === 'encuadre' ? { ...ini, px: sobraX > 1 ? ini.px - mx / sobraX * 100 : ini.px, py: sobraY > 1 ? ini.py - my / sobraY * 100 : ini.py }
            : { ...ini, x: ini.x + dx, y: ini.y + dy });
          pintar();
        };
        box.onpointerup = () => { box.onpointermove = null; cambio(); };
      };
      col.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { o.caja[f] = ajustar({ ...o.caja[f], fit: b.dataset.m }); pintar(); cambio(); });
      col.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
        const c = o.caja[f], a = b.dataset.a;
        if (a === 'toda') o.caja[f] = ajustar({ ...c, fit: 'cover', x: 0, y: 0, w: 100, h: 100 });
        else {
          const w = a === 'grande' ? 90 : a === 'esquina' ? 28 : c.w, n = ajustar({ ...c, w, h: c.h * w / c.w });
          o.caja[f] = ajustar(a === 'esquina' ? { ...n, x: 100 - n.w - 2, y: 100 - n.h - 3 } : { ...n, x: (100 - n.w) / 2, y: (100 - n.h) / 2 });
        }
        pintar(); cambio();
      });
    });
  };
})();

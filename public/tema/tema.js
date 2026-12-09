/* Tema de AlAire: oscuro (por defecto), claro o como Windows, y la paleta de color.
   Se guarda en este aparato (localStorage) y se aplica a la vez en la app, el Multichat y Overlays. */
(function () {
  const sist = matchMedia('(prefers-color-scheme: light)');
  function aplicarTema() {
    const t = localStorage.getItem('alaire-tema') || 'oscuro';
    const c = localStorage.getItem('alaire-color') || 'morado';
    const h = document.documentElement;
    h.dataset.tema = t === 'auto' ? (sist.matches ? 'claro' : 'oscuro') : t;
    if (c === 'morado') delete h.dataset.color; else h.dataset.color = c;
    document.querySelectorAll('#temaSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    document.querySelectorAll('#colorSel button').forEach(b => b.classList.toggle('on', b.dataset.c === c));
  }
  window.aplicarTema = aplicarTema;
  // cuando cambias el tema en Ajustes, el Multichat y Overlays (que van dentro) se enteran al momento
  function avisar() { aplicarTema(); document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.aplicarTema?.(); } catch {} }); }
  window.ponerTema = t => { localStorage.setItem('alaire-tema', t); avisar(); };
  window.ponerColor = c => { localStorage.setItem('alaire-color', c); avisar(); };
  sist.addEventListener('change', aplicarTema);
  addEventListener('storage', e => { if (/^alaire-(tema|color)$/.test(e.key || '')) aplicarTema(); });
  aplicarTema(); addEventListener('DOMContentLoaded', aplicarTema);
})();

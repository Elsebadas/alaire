// Iconos propios (los mismos de la web): trazo grueso y redondeado, .sua = relleno suave, .rel = relleno sólido.
// Pinta los [data-ic] y pone a cada título de página una ficha con el icono de su sección del menú.
(function () {
const IC = {
  capas: '<path class="sua" d="M12 3 3 8l9 5 9-5z"/><path d="M12 3 3 8l9 5 9-5z"/><path d="m3 12.5 9 5 9-5"/><path d="m3 17 9 5 9-5" opacity=".55"/>',
  campana: '<path class="sua" d="M6 16v-5a6 6 0 0 1 12 0v5l1.6 2.2H4.4z"/><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.6 2.2H4.4z"/><path d="M10 21a2.3 2.3 0 0 0 4 0"/><path d="M20.5 4.5 19 6M3.5 4.5 5 6"/>',
  chat: '<path class="sua" d="M4 4h10a2.5 2.5 0 0 1 2.5 2.5v4.5A2.5 2.5 0 0 1 14 13.5H8.5L5 16.5v-3H4A2.5 2.5 0 0 1 1.5 11V6.5A2.5 2.5 0 0 1 4 4z"/><path d="M4 4h10a2.5 2.5 0 0 1 2.5 2.5v4.5A2.5 2.5 0 0 1 14 13.5H8.5L5 16.5v-3H4A2.5 2.5 0 0 1 1.5 11V6.5A2.5 2.5 0 0 1 4 4z"/><path d="M19.5 8.5h.5A2.5 2.5 0 0 1 22.5 11v4.5A2.5 2.5 0 0 1 20 18h-.5v3L16 18h-4.5a2.5 2.5 0 0 1-2-1"/>',
  bot: '<rect class="sua" x="3.5" y="8" width="17" height="12" rx="4.5"/><rect x="3.5" y="8" width="17" height="12" rx="4.5"/><path d="M12 4.5V8"/><circle class="rel" cx="12" cy="3.5" r="1.6"/><circle class="rel" cx="9" cy="13.5" r="1.6"/><circle class="rel" cx="15" cy="13.5" r="1.6"/><path d="M10 17h4M1.5 13v2.5M22.5 13v2.5"/>',
  musica: '<path d="M9 18V5.5l11.5-2.5v13"/><path d="m9 9.5 11.5-2.5"/><circle class="rel" cx="6.5" cy="18" r="2.8"/><circle class="rel" cx="18" cy="16" r="2.8"/>',
  voz: '<path class="sua" d="M3.5 9h3.5l5-4.5v15L7 15H3.5z"/><path d="M3.5 9h3.5l5-4.5v15L7 15H3.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6a8 8 0 0 1 0 12"/>',
  encuesta: '<rect class="sua" x="2.5" y="2.5" width="19" height="19" rx="5"/><path d="M7.5 17v-5M12 17V7M16.5 17v-3" stroke-width="3"/>',
  mando: '<path class="sua" d="M7 7.5h10a4.5 4.5 0 0 1 4.4 5.3l-.6 3.6a2.6 2.6 0 0 1-4.4 1.4L14.3 16H9.7l-2.1 1.8a2.6 2.6 0 0 1-4.4-1.4l-.6-3.6A4.5 4.5 0 0 1 7 7.5z"/><path d="M7 7.5h10a4.5 4.5 0 0 1 4.4 5.3l-.6 3.6a2.6 2.6 0 0 1-4.4 1.4L14.3 16H9.7l-2.1 1.8a2.6 2.6 0 0 1-4.4-1.4l-.6-3.6A4.5 4.5 0 0 1 7 7.5z"/><path d="M8 10.5v3.5M6.25 12.25h3.5"/><circle class="rel" cx="15.5" cy="11" r="1.2"/><circle class="rel" cx="17.5" cy="13.5" r="1.2"/>',
  pantalla: '<rect class="sua" x="2.5" y="3.5" width="19" height="13.5" rx="3"/><rect x="2.5" y="3.5" width="19" height="13.5" rx="3"/><path d="M8 21h8M12 17v4"/><path class="rel" d="M10 7.5v6l5-3z"/>',
  paleta: '<path class="sua" d="M12 2.5a9.5 9.5 0 0 0 0 19c1.4 0 2-1 1.6-2.2-.4-1.1.4-2.3 1.6-2.3h2.3a4 4 0 0 0 4-4c0-5.8-4.2-10.5-9.5-10.5z"/><path d="M12 2.5a9.5 9.5 0 0 0 0 19c1.4 0 2-1 1.6-2.2-.4-1.1.4-2.3 1.6-2.3h2.3a4 4 0 0 0 4-4c0-5.8-4.2-10.5-9.5-10.5z"/><circle class="rel" cx="7.5" cy="11.5" r="1.5"/><circle class="rel" cx="10" cy="7" r="1.5"/><circle class="rel" cx="15" cy="7.5" r="1.5"/>',
  grafica: '<path class="sua" d="M3 20V17l6-6 4 4 8-8v13z"/><path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  actualiza: '<path d="M20.5 10.5A8.5 8.5 0 0 0 5.2 6.3L3.5 8"/><path d="M3.5 3.5V8H8"/><path d="M3.5 13.5a8.5 8.5 0 0 0 15.3 4.2l1.7-1.7"/><path d="M20.5 20.5V16H16"/><path class="rel" d="m12 8.2 1 2.3 2.3 1-2.3 1-1 2.3-1-2.3-2.3-1 2.3-1z"/>',
  regalo: '<rect class="sua" x="3" y="8" width="18" height="5" rx="1.5"/><rect x="3" y="8" width="18" height="5" rx="1.5"/><path d="M5 13v6.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V13M12 8v13"/><path d="M12 8C10.5 4 6 4 6.5 6.5 7 8 12 8 12 8zM12 8c1.5-4 6-4 5.5-1.5C17 8 12 8 12 8z"/>',
  luna: '<path class="sua" d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/><circle class="rel" cx="16.5" cy="5.5" r="1.3"/><circle class="rel" cx="20" cy="9" r=".9"/>',
  movil: '<rect class="sua" x="6" y="2" width="12" height="20" rx="3.5"/><rect x="6" y="2" width="12" height="20" rx="3.5"/><path d="M10.5 18.5h3"/>'
};
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
function pintar(raiz) {
  (raiz || document).querySelectorAll('[data-ic]:not(.ic-listo)').forEach(el => { if (IC[el.dataset.ic]) { el.innerHTML = svg(IC[el.dataset.ic]); el.classList.add('ic-listo'); } });
}
window.pintarIconos = pintar;
function titulos() {
  document.querySelectorAll('section.page[id^="p-"]').forEach(sec => {
    const p = sec.id.slice(2); if (p === 'inicio') return;
    const h = sec.querySelector('h1'); const nav = document.querySelector(`nav button[data-p="${p}"] svg`);
    if (!h || !nav || h.querySelector('.tit-ic')) return;
    const t = document.createElement('span'); t.className = 'tit-ic'; t.appendChild(nav.cloneNode(true));
    h.classList.add('con-ic'); h.prepend(t);
  });
}
const ya = () => { pintar(); titulos(); };
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', ya); else ya();
})();

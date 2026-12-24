// Ayudas de los overlays nuevos (se carga después de ../comun.js, antes del código de cada overlay)

// ---------- tema, letra y colores: también se pueden cambiar en vivo (p. ej. la página Alertas) ----------
const Marca = (() => {
  const H = document.documentElement, st = H.style, cargados = new Set();
  const css = h => { if (cargados.has(h)) return; cargados.add(h); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = h; document.head.appendChild(l); };
  const FIJOS = ['digital', 'neon', 'pop', 'tactico', 'heroe', 'noir'];
  // el color principal y el segundo de cada tema (las variables que usa estilo.css)
  const VARS = { digital: ['--digital', '--digital-2'], neon: ['--n1', '--n2'], pop: ['--pop-1', '--pop-2'], tactico: ['--vr', '--vr'], heroe: ['--ow', '--ow-2'], noir: ['--oro', '--alma'] };
  let actual = 'clasico', ultimos = {};
  function tema(d) {
    d = String(d || 'clasico');
    if (d === 'lcd') d = 'digital'; // nombre viejo del tema Digital (enlaces de OBS ya puestos)
    H.classList.forEach(c => { if (c.startsWith('d-')) H.classList.remove(c); });
    actual = 'clasico';
    if (FIJOS.includes(d)) { H.classList.add('d-' + d); css('/overlay/fuentes/fuentes.css'); actual = d; }
    // temas descargados como módulo (AlAire): /overlay/mod/<id>/tema.css
    else if (/^[a-z0-9][a-z0-9-]{1,40}$/.test(d) && d !== 'clasico') { H.classList.add('d-' + d); css('/overlay/fuentes/fuentes.css'); css(param('estudio', '0') === '1' ? `/overlay/estudio-vista/${d}/tema.css` : param('pqvista', '0') === '1' ? `/overlay/paquete-vista/${d}/tema.css` : param('muestra', '0') === '1' ? `/overlay/muestra/${d}/tema.css` : `/overlay/mod/${d}/tema.css`); actual = d; } // muestra: vista previa antes de instalar
    colores(ultimos); // los colores propios van con el tema que haya
  }
  const info = id => {
    if (!id || id === 'moderna') return null;
    if (!window.Fuentes) return null;
    return Fuentes.buscar(id);
  };
  function fuente(texto, titulos) {
    const a = info(texto), b = info(titulos) || a;
    if (a) { if (a.css) css(a.css); st.setProperty('--font', a.fam); } else st.removeProperty('--font');
    if (b) { if (b.css) css(b.css); st.setProperty('--font-display', b.fam); } else st.removeProperty('--font-display');
  }
  const hex = v => /^#?[0-9a-f]{6}$/i.test(String(v || '')) ? '#' + String(v).replace('#', '') : '';
  function colores(c) {
    ultimos = c || {};
    H.classList.remove('pbg');
    for (const v of ['--c1', '--c2', '--tema-bg', '--bg', '--ink', '--ink-2', '--ink-3', ...Object.values(VARS).flat()]) st.removeProperty(v);
    if (H.classList.contains('c1')) { H.classList.remove('c1', 'acento'); st.removeProperty('--accent'); } // el color principal del tema Clásico iba como acento
    const c1 = hex(ultimos.c1), c2 = hex(ultimos.c2), fo = hex(ultimos.cfondo), tx = hex(ultimos.ctexto);
    const [v1, v2] = VARS[actual] || [];
    if (c1) { st.setProperty('--c1', c1); if (v1) st.setProperty(v1, c1); else if (!H.classList.contains('acento')) { st.setProperty('--accent', c1); H.classList.add('acento', 'c1'); } }
    if (c2) { st.setProperty('--c2', c2); if (v2) st.setProperty(v2, c2); }
    H.classList.toggle('tar-color', !!fo); // tu color de tarjeta manda aunque el tema traiga el suyo
    if (fo) { st.setProperty('--tema-bg', fo); H.classList.add('pbg'); } // el fondo de las pantallas (empezando, pausa, fin) también
    if (fo) st.setProperty('--bg', [1, 3, 5].map(i => parseInt(fo.slice(i, i + 2), 16)).join(' '));
    if (tx) { st.setProperty('--ink', tx); st.setProperty('--ink-2', `color-mix(in srgb, ${tx} 68%, transparent)`); st.setProperty('--ink-3', `color-mix(in srgb, ${tx} 45%, transparent)`); }
  }
  // textos que puede cambiar el tema (los pone el Estudio: --t-follow: "¡Bienvenido!")
  function txt(clave, def) {
    const v = getComputedStyle(H).getPropertyValue('--t-' + clave).trim().replace(/^["']|["']$/g, '');
    return v || def;
  }
  // Estudio: la vista previa pide volver a leer el tema sin recargar la página
  if (param('estudio', '0') === '1') addEventListener('message', ev => {
    if (ev.data !== 'estudio-recargar') return;
    document.querySelectorAll('link[href*="/overlay/estudio-vista/"]').forEach(l => { const n = l.cloneNode(); n.href = l.href.split('?')[0] + '?t=' + Date.now(); n.onload = () => l.remove(); l.after(n); });
  });
  return { tema, fuente, colores, txt, actual: () => actual };
})();

// ---------- personalización por parámetros del enlace ----------
// ?tema=claro · ?opacidad=0.9 (0 = sin fondo) · ?esquinas=10 · ?fuente=moderna|tecnica|mono
// ?acento=ff2d6f (un solo color en lugar de los de cada plataforma) · ?animar=0 · ?logos=0 · ?fotos=0 · ?escala=1.2
(() => {
  const H = document.documentElement, st = H.style;
  if (param('tema', 'oscuro') === 'claro') H.classList.add('claro');
  if (Q.has('opacidad')) st.setProperty('--op', Math.max(0, Math.min(1, numParam('opacidad', .9))));
  if (Q.has('opacidad') && numParam('opacidad', .9) !== .9) H.classList.add('tar-op'); // la tocaste: manda aunque el tema traiga su fondo (0,9 = la de serie: se respeta el del tema)
  if (Q.has('esquinas')) st.setProperty('--radius', Math.max(0, numParam('esquinas', 10)) + 'px');

  const a = param('acento', ''); if (/^[0-9a-f]{3,8}$/i.test(a)) { st.setProperty('--accent', '#' + a); H.classList.add('acento'); }
  if (param('animar', '1') === '0') H.classList.add('quieto');
  if (param('logos', '1') === '0') H.classList.add('sinlogos');
  if (param('fotos', '1') === '0') H.classList.add('sinfotos');
  if (param('bordes', '0') === '1') H.classList.add('bordes');
  // diseño: ?diseno=digital | neon | pop | tactico | heroe | noir | un tema descargado como módulo
  // letra: ?fuente=<id de fuentes-lista.js> (todo) · ?fuentet=<id> (solo títulos) · «p:archivo.ttf» = una tuya
  // colores del tema: ?c1= (principal) · ?c2= (segundo) · ?cfondo= (fondo de las tarjetas) · ?ctexto= (texto), en hex sin #
  Marca.tema(param('diseno', 'clasico'));
  Marca.fuente(param('fuente', ''), param('fuentet', ''));
  Marca.colores({ c1: param('c1', ''), c2: param('c2', ''), cfondo: param('cfondo', ''), ctexto: param('ctexto', '') });
  // ?tborde=1..3 (borde de la letra, en px) · ?tbcolor=hex (su color, negro si no) · ?tsombra=1|2 (sombra suave o fuerte)
  const tb = Math.max(0, Math.min(3, numParam('tborde', 0))), ts = Math.max(0, Math.min(2, numParam('tsombra', 0)));
  if (tb || ts) {
    const c = /^[0-9a-f]{3,8}$/i.test(param('tbcolor', '')) ? '#' + param('tbcolor', '') : '#000';
    const sh = []; // el borde con sombras en 16 direcciones: funciona también en el OBS más antiguo
    for (let a = 0; tb && a < 16; a++) sh.push(`${(Math.cos(a * Math.PI / 8) * tb).toFixed(2)}px ${(Math.sin(a * Math.PI / 8) * tb).toFixed(2)}px 0 ${c}`);
    if (ts === 1) sh.push('0 2px 6px rgba(0, 0, 0, .65)');
    if (ts === 2) sh.push('0 0 3px rgba(0, 0, 0, .9)', '0 3px 12px rgba(0, 0, 0, .95)');
    const e = document.createElement('style'); e.textContent = `body, body * { text-shadow: ${sh.join(', ')} !important; }`;
    (document.head || H).append(e);
  }
  // meta y tops sin tarjeta detrás (como el chat); las alertas siempre llevan su tarjeta
  if (param('tarjetas', '0') !== '1' && !Q.has('cfondo') && !/alertas|chat|musica|redes|lector|encuesta|sorteo|pantalla|cola|camara/.test(location.pathname)) H.classList.add('transparente');
  // ?fondotar=0..1: fondo de la tarjeta de este overlay (0 = sin fondo), elegido en Overlays para cada uno
  if (Q.has('fondotar')) {
    const v = Math.max(0, Math.min(1, numParam('fondotar', .9)));
    H.classList.toggle('transparente', v === 0); H.classList.toggle('fondo', v > 0);
    if (v > 0) { st.setProperty('--op', v); H.classList.add('tar-op'); }
  }
})();

const MARK_SVG = {
  tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M14 3.5v11a3.6 3.6 0 1 1-3.6-3.6"/><path d="M14 3.8c.5 2.5 2.3 4.2 5 4.4"/></svg>',
  kick: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h5.5v5.5h2V6h2V3H20v6h-2.2v2h-2v2h2v2H20v6h-6.5v-3h-2v-2.5h-2V21H4z"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.5 7.5v9l7.5-4.5z"/></svg>',
  twitch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M5 3.5h15v10.5l-4 4h-3.5l-3 3v-3H5z"/><path d="M11 8v4M15.5 8v4" stroke-linecap="round"/></svg>',
};
// iconos de tus redes (Overlays → Redes sociales y la pieza «Una red social» de los paquetes)
const ICON_RED = {
  tiktok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M14 3.5v11a3.6 3.6 0 1 1-3.6-3.6"/><path d="M14 3.8c.5 2.5 2.3 4.2 5 4.4"/></svg>',
  kick: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 3h5.5v5.5h2V6h2V3H20v6h-2.2v2h-2v2h2v2H20v6h-6.5v-3h-2v-2.5h-2V21H4z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1.1" fill="currentColor" stroke="none"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.5 7.5v9l7.5-4.5z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 4.5l14 15M19 4.5l-14 15"/></svg>',
  discord: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19 5.6A16 16 0 0 0 15 4.4l-.5 1a14 14 0 0 0-5 0l-.5-1a16 16 0 0 0-4 1.2C2.6 9.5 2 13.3 2.3 17a16 16 0 0 0 4.9 2.5l1-1.6a10 10 0 0 1-1.6-.8l.4-.3a11.5 11.5 0 0 0 10 0l.4.3-1.6.8 1 1.6A16 16 0 0 0 21.7 17c.4-4.3-.7-8-2.7-11.4zM8.7 14.8c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>',
  twitch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M5 3.5h15v10.5l-4 4h-3.5l-3 3v-3H5z"/><path d="M11 8v4M15.5 8v4" stroke-linecap="round"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4a21 21 0 0 0-2.4-.1c-2.4 0-4 1.4-4 4.1v2.1H7.6v3h2.6V21z"/></svg>',
};
const NOMBRE_RED = { tiktok: 'TikTok', kick: 'Kick', instagram: 'Instagram', youtube: 'YouTube', x: 'X', discord: 'Discord', twitch: 'Twitch', facebook: 'Facebook' };
const mark = p => `<span class="mark ${p}">${MARK_SVG[p] || ''}</span>`;
// foto de perfil con un aro del color de la plataforma; si no hay foto (o no carga), el logo
const FOTOS = param('fotos', '1') !== '0';
const face = x => x.avatar && FOTOS
  ? `<img class="face ${x.platform}" src="${esc(x.avatar)}" alt="" onerror="this.outerHTML=mark('${MARK_SVG[x.platform] ? x.platform : 'tiktok'}')">`
  : mark(x.platform);
const platName = p => ({ tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' })[p] || 'Kick';

// Convierte un evento de regalo en datos limpios: tipo, nombre, mensaje y cantidad (sin emojis)
function giftInfo(e) {
  const t = e.text || '';
  let m;
  if ((m = t.match(/regaló (\d+) sub/))) {
    const n = +m[1];
    return { kind: 'Subs regaladas', what: `Regaló ${n} ${n > 1 ? 'suscripciones' : 'suscripción'}`, qty: n, unit: n > 1 ? 'subs' : 'sub' };
  }
  if (/suscribió|renovó/.test(t)) {
    const mm = t.match(/\((\d+|\?) meses?\)/);
    const renew = /renovó/.test(t);
    return { kind: renew ? 'Renovación' : 'Suscripción',
      what: mm && mm[1] !== '?' ? `${renew ? 'Lleva' : 'Suscrito'} ${mm[1]} ${mm[1] === '1' ? 'mes' : 'meses'}` : 'Nueva suscripción',
      qty: null, unit: '' };
  }
  // superfan de TikTok y miembro de YouTube también son suscripciones (antes salían como un regalo de 500 diamantes)
  if (e.sub && !e.regaladas) {
    const mm = t.match(/\((\d+) meses?\)/), sf = e.platform === 'tiktok';
    return { kind: sf ? 'Superfan' : 'Suscripción', what: sf ? (mm ? `Superfan ${mm[1]} meses` : 'Se hizo superfan') : t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Nueva suscripción', qty: null, unit: '' };
  }
  const g = t.match(/^envió (.+?)(?:: “(.*)”)?$/) || [];
  if (e.platform === 'youtube') return { kind: 'Regalo', what: (g[1] || t).replace(/^un /, '') + (e.amount ? ` · ${e.amount}` : ''), message: g[2] || '', qty: null, unit: '' };
  const qty = e.value || parseInt(e.amount) || 0;
  return { kind: 'Regalo', what: g[1] || t, message: g[2] || '',
    qty, unit: e.platform === 'kick' ? (qty === 1 ? 'kick' : 'kicks') : e.platform === 'twitch' ? (qty === 1 ? 'bit' : 'bits') : (qty === 1 ? 'diamante' : 'diamantes') };
}

// ---------- meta cumplida: una fiesta encima de la tarjeta, con la tarjeta, la letra y el color del tema ----------
// ?fiesta=confeti (de serie) | brillo (sin confeti) | no · ?fsonido=fanfarria | f:archivo.mp3 | 0 · ?fvol=60 · ?ftexto=¡Meta cumplida!
// Un tema o un paquete la puede cambiar con .celebra (la tarjeta), .fiesta-txt (el cartel) y .fiesta i (el confeti)
// con datos de ejemplo la meta se cumple sola cada par de minutos: ahí solo suena si pulsas «Probar la animación» (prueba)
function celebrar(card, prueba) {
  const modo = param('fiesta', 'confeti'); if (modo === 'no' || !card) return;
  if (typeof Sonidos !== 'undefined' && param('mudo', '0') !== '1' && (prueba || param('demo', '0') !== '1')) Sonidos.any(param('fsonido', 'fanfarria'), Math.min(100, Math.max(0, numParam('fvol', 60))) / 100);
  card.querySelector('.fiesta')?.remove();
  card.classList.remove('celebra'); void card.offsetWidth; card.classList.add('celebra');
  const r = (a, b) => (a + Math.random() * (b - a)).toFixed(0);
  const f = document.createElement('div'); f.className = 'fiesta';
  f.innerHTML = `<div class="fiesta-txt surface display">${esc(param('ftexto', '¡Meta cumplida!'))}</div>`
    + (modo === 'confeti' ? Array.from({ length: 40 }, () => `<i style="--x:${r(5, 95)}%;--dx:${r(-90, 90)}px;--dy:${r(-130, -50)}px;--r:${r(-540, 540)}deg;--d:${(Math.random() * .35).toFixed(2)}s"></i>`).join('') : '');
  card.appendChild(f);
  clearTimeout(card._fiesta); card._fiesta = setTimeout(() => { f.remove(); card.classList.remove('celebra'); }, 4300);
}

// Animación de número que sube (p. ej. 0 → 34.999)
function countUp(el, to, ms = 700, from = 0) {
  const t0 = performance.now();
  clearInterval(el._cu);
  el._cu = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / ms), v = from + (to - from) * (1 - Math.pow(1 - k, 3));
    el.textContent = fmt(Math.round(v));
    if (k >= 1) clearInterval(el._cu);
  }, 16);
}

// Frase corta para el chat y «Último»: «envió 5× Rosa», «regaló 3 suscripciones»…
const giftPhrase = g => g.kind === 'Regalo' ? 'envió ' + g.what : g.what.charAt(0).toLowerCase() + g.what.slice(1);

// ---------- modo demostración: ?demo=1 enseña datos de ejemplo sin estar en directo ----------
if (param('demo', '0') === '1') {
  const now = () => Date.now();
  // fotos de ejemplo (iniciales sobre un degradado); en directo salen las fotos reales
  const pic = (name, h) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},55%,62%)"/><stop offset="1" stop-color="hsl(${h + 40},50%,38%)"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><text x="32" y="41" font-family="Segoe UI,sans-serif" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">${name[0].toUpperCase()}</text></svg>`);
  const FACES = { 'valen.gg': pic('valen', 330), 'NicoPlays': pic('nico', 200), 'lu_ma': pic('lu', 20), 'xSofii': pic('sofi', 270),
    'tomi.rx': pic('tomi', 160), 'Leo_Fps': pic('leo', 100), 'mari.ok': pic('mari', 300), 'santi_07': pic('santi', 40), 'cami.lol': pic('cami', 230) };
  const chats = [
    ['tiktok', 'valen.gg', 'jajaja esa jugada fue increíble'],
    ['kick', 'NicoPlays', 'buenas buenas 👋'],
    ['tiktok', 'lu_ma', '¿qué sensibilidad usas?'],
    ['kick', 'xSofii', 'otra partida más porfa'],
    ['tiktok', 'tomi.rx', 'saludos desde Colombia 🙌'],
    ['kick', 'Leo_Fps', 'ese setup está brutal'],
    ['kick', 'pablo_mx', 'ya llegué 🔥'],
    ['tiktok', 'mari.ok', 'primera vez por aquí ❤️'],
  ];
  const gifts = [
    { platform: 'kick', user: 'NicoPlays', text: 'envió Full Send: “¡vamos con todo!”', amount: '100 KICKS', value: 100 },
    { platform: 'tiktok', user: 'valen.gg', text: 'envió 5× Rosa', amount: '5 💎', value: 5,
      image: 'https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/eba3a9bb85c33e017f3648eaf88d7189~tplv-obj.png' },
    { platform: 'tiktok', user: 'lu_ma', text: 'envió 1× Universo', amount: '34999 💎', value: 34999 },
    { platform: 'kick', user: 'xSofii', text: 'regaló 5 subs', value: 2500 },
    { platform: 'kick', user: 'Leo_Fps', text: 'se suscribió (3 meses)', value: 500 },
    { platform: 'tiktok', user: 'cami.lol', kind: 'follow', type: 'follow', text: 'te empezó a seguir' },
    { platform: 'kick', user: 'santi_07', kind: 'follow', type: 'host', viewers: 42, text: 'te hostea con 42 espectadores' },
    { platform: 'kick', user: 'xSofii', kind: 'follow', type: 'reward', reward: 'Elige el siguiente juego', note: 'Minecraft', text: 'canjeó' },
    { platform: 'twitch', user: 'tomi.rx', text: 'envió 500 bits: “¡GG!”', amount: '500 BITS', value: 500 },
    { platform: 'twitch', user: 'mari.ok', kind: 'follow', type: 'host', viewers: 25, text: 'te hace raid con 25 espectadores' },
    { platform: 'youtube', user: 'pablo_mx', text: 'envió un Super Chat: “¡saludos!”', amount: '5,00 US$', value: 500 },
    { platform: 'youtube', user: 'santi_07', text: 'se hizo miembro', sub: 1, value: 500 },
  ];
  const state = {
    tiktok: { viewers: 1243, likes: 6420 }, kick: { viewers: 387 },
    goal: { title: 'Nueva webcam', target: 5000, current: 3120, tiktok: 1870, kick: 1250 },
    top: [
      { platform: 'tiktok', user: 'lu_ma', points: 2400 },
      { platform: 'kick', user: 'xSofii', points: 1500 },
      { platform: 'kick', user: 'NicoPlays', points: 620 },
      { platform: 'tiktok', user: 'valen.gg', points: 310 },
      { platform: 'tiktok', user: 'mari.ok', points: 95 },
    ],
    last: { platform: 'kick', user: 'NicoPlays', text: 'envió Full Send', value: 100, amount: '100 KICKS' },
    metas: { subs: { tiktok: 2, kick: 4, twitch: 1, youtube: 0 }, seguidores: { tiktok: 18, kick: 9, twitch: 4, youtube: 2 } },
    topLikes: [
      { platform: 'tiktok', user: 'mari.ok', likes: 4820 },
      { platform: 'tiktok', user: 'santi_07', likes: 2315 },
      { platform: 'tiktok', user: 'valen.gg', likes: 1190 },
      { platform: 'tiktok', user: 'cami.lol', likes: 640 },
      { platform: 'tiktok', user: 'tomi.rx', likes: 212 },
    ],
  };
  state.top.forEach(d => d.avatar = FACES[d.user]); state.topLikes.forEach(d => d.avatar = FACES[d.user]); state.last.avatar = FACES.NicoPlays;
  const chatEv = (c, i) => ({ platform: c[0], kind: 'chat', user: c[1], avatar: FACES[c[1]], text: c[2], time: now() - (chats.length - i) * 1500 });
  gifts.forEach(g => g.avatar = FACES[g.user]);
  conectar = ({ onInit, onState, onEvent }) => {
    // la vista previa también escucha «Probar la animación» de meta cumplida (lo único que le llega del panel)
    try { new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`).onmessage = m => { if (JSON.parse(m.data).type === 'fiesta') dispatchEvent(new Event('fiesta')); }; } catch {}
    const history = chats.map(chatEv);
    history.splice(3, 0, { ...gifts[1], kind: 'gift', time: now() - 4000 });
    setTimeout(() => { onInit?.({ history, state }); onState?.(state); }, 50);
    // ?alerta=0..4 elige qué alerta se ve primero
    let gi = numParam('alerta', 0), ci = 0;
    setTimeout(() => onEvent?.({ kind: 'gift', ...gifts[gi % gifts.length], time: now() }), 300);
    if (param('mover', '1') === '0') return;
    setInterval(() => { const c = chats[ci++ % chats.length]; onEvent?.(chatEv(c, chats.length)); }, 2600);
    setInterval(() => {
      const g = gifts[++gi % gifts.length];
      onEvent?.({ kind: 'gift', ...g, time: now() });
      if (g.kind !== 'follow') state.goal[g.platform] += 180; if (state.goal.tiktok + state.goal.kick > 5200) Object.assign(state.goal, { tiktok: 1870, kick: 1250 });
      state.goal.current = state.goal.tiktok + state.goal.kick;
      state.tiktok.viewers += Math.round(Math.random() * 20 - 8);
      onState?.(state);
    }, 8000);
  };
}

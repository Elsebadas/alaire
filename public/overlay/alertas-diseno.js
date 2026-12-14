// ---------- Diseño de las alertas: un diseño por cada tipo de aviso ----------
// Lo usan el servidor (alertas.js: guarda y limpia), el overlay (alertas.html: dibuja) y la app (página Alertas: edita).
(function (raiz) {
  const TIPOS = { follow: 'Nuevo seguidor', gift: 'Donación / regalo', big: 'Donación grande', sub: 'Suscripción', subs: 'Subs regaladas', host: 'Host / raid', reward: 'Canje de puntos' };
  // cada plataforma puede tener su propio diseño (si no, usa el de «Todas»). Qué avisos tiene cada una:
  const PLATS = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' };
  const TIPOS_PLAT = { tiktok: ['follow', 'gift', 'big', 'sub'], kick: ['follow', 'gift', 'big', 'sub', 'subs', 'host', 'reward'],
    twitch: ['gift', 'big', 'sub', 'subs', 'host', 'reward'], youtube: ['gift', 'big', 'sub', 'subs'] };
  // nombre del tipo en cada plataforma, si allí se llama distinto (en TikTok la sub es «Superfan»)
  const NOMBRE_PLAT = { tiktok: { sub: 'Superfan' } };
  const nombreTipo = (k, pl) => (NOMBRE_PLAT[pl] || {})[k] || TIPOS[k];
  const ICONOS = { follow: '👤', gift: '🎁', big: '💎', sub: '⭐', subs: '🎉', host: '🚀', reward: '🏆' };
  // huecos que se pueden poner en el mensaje de cada tipo
  const HUECOS = { follow: '{user}', gift: '{user} {regalo} {cantidad}', big: '{user} {regalo} {cantidad}', sub: '{user} {meses}', subs: '{user} {cantidad}', host: '{user} {espectadores}', reward: '{user} {recompensa}' };
  const EJEMPLOS = { follow: 'Ahora eres parte de la familia', gift: 'Mandó {regalo}, ¡gracias!', big: '¡¡Mandó {cantidad} de {regalo}!!', sub: 'Se suscribió {meses} meses, ¡bienvenido!', subs: 'Regaló {cantidad} 🎉', host: 'Llega con {espectadores} espectadores', reward: 'Canjeó {recompensa}' };
  // lo que sale en la etiqueta de arriba si no pones nada
  const ETIQUETA = { follow: 'Nuevo seguidor', gift: 'Regalo', big: 'Regalo', sub: 'Suscripción', subs: 'Subs regaladas', host: 'Host / raid', reward: 'Canje' };
  // ideas de texto para cada aviso: [título en grande, mensaje de debajo]
  const IDEAS = {
    follow: [['Gracias {user}', 'Ahora eres parte de la familia'], ['¡Bienvenido {user}!', 'Ya eres de la banda 🤘'], ['{user}', 'se unió al equipo 💜']],
    gift: [['¡Gracias {user}!', 'Mandó {regalo}'], ['{user} 🎁', 'Eres lo máximo, gracias por {regalo}'], ['¡Qué detalle, {user}!', '{cantidad} de {regalo}']],
    big: [['¡¡GRACIAS {user}!!', '{cantidad} de {regalo} 💎'], ['{user} 👑', 'Leyenda absoluta: {regalo}'], ['¡¡QUÉ LOCURA!!', '{user} mandó {regalo}']],
    sub: [['¡Gracias {user}!', 'Ya eres de la familia ⭐'], ['{user} ⭐', '{meses} meses con nosotros'], ['¡Bienvenido al club, {user}!', 'Gracias por la sub']],
    subs: [['¡{user} regaló subs!', '{cantidad} para la familia 🎉'], ['Gracias {user}', 'Regaló {cantidad}']],
    host: [['¡Llega {user}!', 'Con {espectadores} espectadores 🚀'], ['Bienvenidos, banda de {user}', 'Son {espectadores}: ¡hola a todos!']],
    reward: [['{user}', 'Canjeó {recompensa}'], ['¡{user} canjeó!', '{recompensa}']],
  };
  const FORMATOS = { horizontal: '▭ Horizontal', vertical: '▯ Vertical', compacta: '▬ Pequeña', imagen: '🖼️ Imagen grande' };
  const FONDOS = { tarjeta: 'Tarjeta', invertida: 'Tarjeta invertida', cristal: 'Cristal (transparente)', color: 'Color propio', ninguno: 'Sin fondo' };
  const MEDIOS = { auto: 'Automática (regalo, foto o logo)', propia: 'Tu imagen, GIF o vídeo', ninguna: 'Sin imagen' };
  const ANIMS = { suave: 'Suave', rebote: 'Rebote', elastico: 'Elástico', lado: 'Desde la izquierda', derecha: 'Desde la derecha', arriba: 'Desde arriba', abajo: 'Desde abajo',
    zoom: 'Zoom (se acerca)', crecer: 'Crecer desde el centro', giro: 'Girando', voltear: 'Voltear (como carta)', caer: 'Cae y rebota', desenfoque: 'Desenfoque', ninguna: 'Sin animación' };
  const SALIDAS = { suave: 'Suave (sube y se va)', desvanecer: 'Desvanecer', lado: 'Hacia la izquierda', derecha: 'Hacia la derecha', arriba: 'Hacia arriba', abajo: 'Hacia abajo',
    encoger: 'Encoger', explotar: 'Explotar', giro: 'Girando', voltear: 'Voltear', ninguna: 'Sin animación' };
  const EFECTOS = { ninguno: 'Nada', brillo: '✨ Brillo que pasa', resplandor: '💡 Resplandor', pulso: '💓 Latido', flotar: '🎈 Flotar', balanceo: '〰️ Balanceo', temblor: '📳 Temblor', arcoiris: '🌈 Borde arcoíris' };
  const SONIDO = { follow: 'pluck', gift: 'cristal', big: 'fanfarria', sub: 'estrella', subs: 'estrella', host: 'llegada', reward: 'gota' };
  const BASE = { on: true, formato: 'horizontal', tamano: 1, fondo: 'tarjeta', color: '#1b1d26', texto: '', acento: '', media: 'auto', archivo: '', mediaTam: 1, anim: 'suave', salida: 'suave', efecto: 'ninguno', sonido: '', volumen: 0.5, segundos: 6, verEtiqueta: true, etiqueta: '', titulo: '', mensaje: '' };

  function tipoPorDefecto(k) {
    const t = { ...BASE, sonido: SONIDO[k] };
    if (k === 'follow') Object.assign(t, { formato: 'compacta', segundos: 4 });
    if (k === 'big') Object.assign(t, { fondo: 'invertida', tamano: 1.1, segundos: 9, anim: 'rebote', efecto: 'brillo' });
    if (k === 'reward') t.segundos = 5;
    return t;
  }
  function porDefecto() {
    const tipos = {}; for (const k in TIPOS) tipos[k] = tipoPorDefecto(k);
    // tema y letra propios de las alertas ('' = los mismos que tus overlays)
    return { min: 0, grande: 1000, tema: '', fuente: '', fuentet: '', tipos };
  }

  const num = (v, a, z, d) => { const x = Number(v); return isFinite(x) ? Math.max(a, Math.min(z, x)) : d; };
  const de = (v, lista, d) => Object.prototype.hasOwnProperty.call(lista, v) ? v : d;
  const color = (v, d) => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : d;
  const archivo = v => { const f = String(v || '').replace(/^.*[\\/]/, ''); return /^[\w.\-]{1,80}\.(png|jpe?g|gif|webp|webm|mp4)$/i.test(f) ? f : ''; };
  const sonido = (v, d) => { const s = String(v ?? ''); return s === '0' || /^[a-z]{2,20}$/.test(s) || /^f:[\w.\- ]{1,80}$/.test(s) ? s : d; };
  const texto = (v, max) => String(v ?? '').replace(/[<>]/g, '').slice(0, max);
  // deja solo valores válidos (lo que llega de la app o del archivo guardado)
  function limpiar(d) {
    const p = porDefecto(); d = d && typeof d === 'object' ? d : {};
    const fu = v => /^(p:[\w.\- ]{1,80}\.(ttf|otf|woff2?)|[a-z0-9]{1,40})$/i.test(String(v || '')) ? String(v) : '';
    const out = { min: Math.round(num(d.min, 0, 1e7, p.min)), grande: Math.round(num(d.grande, 1, 1e8, p.grande)),
      tema: d.tema === 'lcd' ? 'digital' : /^[a-z0-9][a-z0-9-]{1,40}$/.test(String(d.tema || '')) ? d.tema : '', fuente: fu(d.fuente), fuentet: fu(d.fuentet), tipos: {} };
    const limpiarTipo = (t, b) => ({
        on: t.on === undefined ? b.on : !!t.on,
        formato: de(t.formato, FORMATOS, b.formato), tamano: num(t.tamano, .5, 2.5, b.tamano),
        fondo: de(t.fondo, FONDOS, b.fondo), color: color(t.color, b.color), texto: color(t.texto, ''), acento: color(t.acento, ''),
        media: de(t.media, MEDIOS, b.media), archivo: archivo(t.archivo), mediaTam: num(t.mediaTam, .5, 3, b.mediaTam),
        anim: de(t.anim, ANIMS, b.anim), sonido: sonido(t.sonido, b.sonido), volumen: num(t.volumen, 0, 1, b.volumen),
        segundos: num(t.segundos, 2, 30, b.segundos), salida: de(t.salida, SALIDAS, b.salida), efecto: de(t.efecto, EFECTOS, b.efecto),
        verEtiqueta: t.verEtiqueta === undefined ? b.verEtiqueta : !!t.verEtiqueta, etiqueta: texto(t.etiqueta, 60), titulo: texto(t.titulo, 80), mensaje: texto(t.mensaje, 120),
      });
    for (const k in TIPOS) out.tipos[k] = limpiarTipo((d.tipos && d.tipos[k]) || {}, p.tipos[k]);
    // diseño propio de cada plataforma: lo que no tenga, igual que en «Todas»
    out.plat = {};
    for (const pl in PLATS) {
      const x = d.plat && d.plat[pl]; if (!x || !x.propio) continue;
      out.plat[pl] = { propio: true, tipos: {} };
      for (const k in TIPOS) out.plat[pl].tipos[k] = limpiarTipo((x.tipos && x.tipos[k]) || out.tipos[k], out.tipos[k]);
    }
    return out;
  }
  // el diseño que toca a un aviso de esa plataforma
  const tipoDe = (d, k, pl) => (d.plat && d.plat[pl] && d.plat[pl].propio ? d.plat[pl].tipos[k] : d.tipos[k]) || d.tipos[k];
  const API = { TIPOS, nombreTipo, PLATS, TIPOS_PLAT, tipoDe, ICONOS, HUECOS, EJEMPLOS, ETIQUETA, IDEAS, FORMATOS, FONDOS, MEDIOS, ANIMS, SALIDAS, EFECTOS, porDefecto, tipoPorDefecto, limpiar };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.AlertasDiseno = API;
})(this);

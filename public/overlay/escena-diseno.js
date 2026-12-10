// ---------- Escenas para clientes: un fondo (dibujo, foto o vídeo) con piezas vivas encima ----------
// Las crea el dueño en la página «Paquetes» (versión MÍO) y se mandan al cliente como un .zip (módulo de tipo «escena»).
// En la app del cliente se eligen en Directo → Pantallas y se ven en «Empezando», «Pausa» y «Fin».
// Lo usan el servidor (paquetes.js y modulos.js: guardan y limpian), el overlay (escena.html: dibuja) y la app (editor).
(function (raiz) {
  const PANTALLAS = { empezando: '⏳ Empezando', pausa: '☕ Pausa', fin: '👋 Fin' };
  // w y h: tamaño con el que se añade (en % del lienzo)
  const PIEZAS = {
    titulo: { n: 'Título', ic: '🔤', d: 'El título que pones en Directo → Pantallas', w: 46, h: 11 },
    sub: { n: 'Frase de abajo', ic: '💬', d: 'La frase de debajo del título', w: 46, h: 5 },
    texto: { n: 'Texto fijo', ic: '✏️', d: 'Lo que tú escribas (nombre del canal, horario…)', w: 26, h: 7 },
    reloj: { n: 'Reloj / cuenta atrás', ic: '⏱️', d: 'La cuenta atrás de la pantalla, o la hora', w: 20, h: 13 },
    chat: { n: 'Chat en vivo', ic: '🗨️', d: 'Los últimos mensajes de todas las plataformas', w: 24, h: 38 },
    musica: { n: 'Ahora suena', ic: '🎵', d: 'La canción que está sonando', w: 30, h: 5 },
    espectadores: { n: 'Espectadores', ic: '👁️', d: 'Cuánta gente está mirando', w: 12, h: 6 },
    meta: { n: 'Meta', ic: '🎯', d: 'La barra de la meta del directo', w: 26, h: 8 },
    redes: { n: 'Tus redes', ic: '🔗', d: 'Dónde encontrar al streamer', w: 40, h: 5 },
    red: { n: 'Redes sociales del streamer', ic: '📱', d: 'Las que pone en Overlays → Redes sociales: todas en fila o solo la n.º 1, 2… (si no la tiene, no sale)', w: 40, h: 7 },
    resumen: { n: 'Resumen del directo', ic: '📊', d: 'Cuánto duró, espectadores, mensajes y seguidores', w: 28, h: 26 },
    imagen: { n: 'Imagen o GIF', ic: '🖼️', d: 'Un logo, un sticker o un GIF encima del fondo', w: 14, h: 20 },
  };
  const RELOJ = { auto: 'Cuenta atrás (si no hay, la hora)', cuenta: 'Solo la cuenta atrás', hora: 'Siempre la hora' };
  const ESTILO_RELOJ = { texto: 'Con la letra elegida', segmentos: 'Digital (7 segmentos)' };
  const FONDOS = { ninguno: 'Sin fondo', oscuro: 'Oscuro', claro: 'Claro', cristal: 'Cristal' };
  const ALINEAR = { izq: 'Izquierda', centro: 'Centro', der: 'Derecha' };
  const EFECTOS = { ninguno: 'Nada', sombra: 'Sombra', brillo: 'Brillo (neón)', contorno: 'Contorno' };
  const ANIMS = { ninguna: 'Quieta', flotar: 'Flotar', latido: 'Latido', balanceo: 'Balanceo' };
  const BASE = { tipo: 'texto', x: 10, y: 10, w: 20, h: 10, rot: 0, incl: 0, color: '#ffffff', fuente: '', tam: 1, alinear: 'centro', fondo: 'ninguno',
    efecto: 'sombra', anim: 'ninguna', opacidad: 1, texto: '', formato: 'auto', estilo: 'texto', n: 6, archivo: '', en: { empezando: true, pausa: true, fin: true } };

  function nuevaPieza(tipo, x, y) {
    const d = PIEZAS[tipo] || PIEZAS.texto;
    const p = { ...BASE, en: { ...BASE.en }, tipo, w: d.w, h: d.h, id: Math.random().toString(36).slice(2, 9) };
    p.x = x ?? Math.round((100 - d.w) / 2); p.y = y ?? Math.round((100 - d.h) / 2);
    if (tipo === 'chat') Object.assign(p, { alinear: 'izq', fondo: 'oscuro', efecto: 'ninguno', en: { empezando: true, pausa: true, fin: false } });
    if (tipo === 'resumen') Object.assign(p, { alinear: 'izq', fondo: 'oscuro', efecto: 'ninguno', en: { empezando: false, pausa: false, fin: true } });
    if (tipo === 'reloj') p.en = { empezando: true, pausa: true, fin: false };
    if (tipo === 'meta' || tipo === 'redes') Object.assign(p, { alinear: 'izq' });
    if (tipo === 'red') Object.assign(p, { n: 0, efecto: 'ninguno' });
    if (tipo === 'texto') p.texto = 'Tu texto';
    if (tipo === 'imagen') p.efecto = 'ninguno';
    return p;
  }
  const vacio = () => ({ fondos: { empezando: '', pausa: '', fin: '' }, piezas: [] });
  // el estilo de todos los overlays: un tema de serie (o «propio»: el CSS del paquete) con sus colores y letras
  const TEMAS = { clasico: 'Clásico', digital: 'Digital', neon: 'Neón', pop: 'Pop', tactico: 'Táctico', heroe: 'Héroe', noir: 'Noir', propio: 'Propio (CSS del paquete)' };
  const temaVacio = () => ({ incluir: true, base: 'clasico', c1: '', c2: '', cfondo: '', ctexto: '', fuente: '', fuentet: '', css: '' });
  const porDefecto = () => ({ nombre: 'Paquete nuevo', cliente: '', autor: '', version: '1.0.0', tema: temaVacio(), alertas: null, formatos: { h: vacio(), v: vacio() } });

  const num = (v, a, z, d) => { const x = Number(v); return isFinite(x) ? Math.max(a, Math.min(z, x)) : d; };
  const de = (v, lista, d) => Object.prototype.hasOwnProperty.call(lista, v) ? v : d;
  const color = (v, d) => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : d;
  const texto = (v, max) => String(v ?? '').replace(/[<>]/g, '').slice(0, max);
  const ARCHIVO = /^[\w.\- ]{1,80}\.(png|jpe?g|gif|webp|webm|mp4)$/i;
  const archivo = v => { const f = String(v || '').replace(/^.*[\\/]/, ''); return ARCHIVO.test(f) && !f.startsWith('.') ? f : ''; };
  const fuente = v => /^(p:[\w.\- ]{1,80}\.(ttf|otf|woff2?)|[a-z0-9]{1,40})$/i.test(String(v || '')) ? String(v) : '';
  const r2 = x => Math.round(x * 100) / 100;

  function limpiarPieza(p) {
    p = p && typeof p === 'object' ? p : {};
    const tipo = de(p.tipo, PIEZAS, 'texto'), en = p.en && typeof p.en === 'object' ? p.en : BASE.en;
    return {
      id: /^[a-z0-9]{3,12}$/.test(String(p.id || '')) ? p.id : Math.random().toString(36).slice(2, 9), tipo,
      x: r2(num(p.x, -50, 150, 10)), y: r2(num(p.y, -50, 150, 10)), w: r2(num(p.w, 1, 100, 20)), h: r2(num(p.h, 1, 100, 10)),
      rot: num(p.rot, -45, 45, 0), incl: num(p.incl, -30, 30, 0), color: color(p.color, '#ffffff'), fuente: fuente(p.fuente), tam: num(p.tam, .2, 1.5, 1),
      alinear: de(p.alinear, ALINEAR, 'centro'), fondo: de(p.fondo, FONDOS, 'ninguno'), efecto: de(p.efecto, EFECTOS, 'sombra'), anim: de(p.anim, ANIMS, 'ninguna'),
      opacidad: num(p.opacidad, .1, 1, 1), texto: texto(p.texto, 120), formato: de(p.formato, RELOJ, 'auto'), estilo: de(p.estilo, ESTILO_RELOJ, 'texto'),
      n: Math.round(num(p.n, tipo === 'red' ? 0 : 1, 12, 6)), archivo: archivo(p.archivo),
      en: { empezando: en.empezando !== false, pausa: en.pausa !== false, fin: en.fin !== false },
    };
  }
  function limpiarFormato(f) {
    f = f && typeof f === 'object' ? f : {};
    const fo = f.fondos && typeof f.fondos === 'object' ? f.fondos : {};
    return { fondos: { empezando: archivo(fo.empezando), pausa: archivo(fo.pausa), fin: archivo(fo.fin) },
      piezas: (Array.isArray(f.piezas) ? f.piezas : []).slice(0, 40).map(limpiarPieza) };
  }
  // CSS de un tema propio: sin @import ni cosas de internet (un paquete no puede llamar a otras webs), y como mucho 80 KB
  const limpiarCss = c => String(c || '').slice(0, 80000).replace(/<\/?style/gi, '').replace(/@import[^;]*;?/gi, '')
    .replace(/url\(\s*(['"]?)\s*(https?:|\/\/|file:|javascript:)[^)]*\)/gi, 'none');
  function limpiarTema(t) {
    t = t && typeof t === 'object' ? t : {};
    return { incluir: t.incluir !== false, base: de(t.base === 'lcd' ? 'digital' : t.base, TEMAS, 'clasico'), c1: color(t.c1, ''), c2: color(t.c2, ''), cfondo: color(t.cfondo, ''), ctexto: color(t.ctexto, ''),
      fuente: fuente(t.fuente), fuentet: fuente(t.fuentet), css: limpiarCss(t.css) };
  }
  // el diseño de las alertas lo limpia alertas-diseno.js (si está cargado; en el overlay de la escena no hace falta)
  const AD = raiz && raiz.AlertasDiseno || (typeof require !== 'undefined' ? (() => { try { return require('./alertas-diseno.js'); } catch { return null; } })() : null);
  function limpiar(d) {
    d = d && typeof d === 'object' ? d : {};
    const fm = d.formatos && typeof d.formatos === 'object' ? d.formatos : {};
    return { nombre: texto(d.nombre, 60).trim() || 'Paquete', cliente: texto(d.cliente, 60).trim(), autor: texto(d.autor, 60).trim(),
      version: /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(String(d.version || '')) ? d.version : '1.0.0',
      // paquetes viejos (solo pantallas): sin tema
      tema: d.tema ? limpiarTema(d.tema) : { ...temaVacio(), incluir: false },
      alertas: d.alertas && typeof d.alertas === 'object' ? (AD ? AD.limpiar(d.alertas) : d.alertas) : null,
      formatos: { h: limpiarFormato(fm.h), v: limpiarFormato(fm.v) } };
  }
  // ¿tiene algo este formato? (si el vertical está vacío, en vertical sale la pantalla normal)
  const tieneFormato = f => !!(f && (f.piezas?.length || Object.values(f.fondos || {}).some(Boolean)));
  // el fondo de una pantalla: el suyo, o el de «Empezando», o el primero que haya
  const fondoDe = (f, modo) => f.fondos[modo] || f.fondos.empezando || f.fondos.pausa || f.fondos.fin || '';
  // archivos que usa (para empaquetar)
  const archivosDe = d => {
    const s = new Set();
    for (const k of ['h', 'v']) { const f = d.formatos[k]; Object.values(f.fondos).forEach(a => a && s.add(a)); f.piezas.forEach(p => p.archivo && s.add(p.archivo)); }
    return [...s];
  };
  const fuentesDe = d => [...new Set(['h', 'v'].flatMap(k => d.formatos[k].piezas.map(p => p.fuente))
    .concat(d.tema?.incluir ? [d.tema.fuente, d.tema.fuentet] : []).concat(d.alertas ? [d.alertas.fuente, d.alertas.fuentet] : []).filter(f => f && f.startsWith('p:')))];
  // lo que lleva un paquete (para enseñarlo antes de usarlo)
  const contenidoDe = d => ({ tema: !!d.tema?.incluir, alertas: !!d.alertas, pantallas: tieneFormato(d.formatos.h) || tieneFormato(d.formatos.v) });

  const API = { TEMAS, temaVacio, limpiarTema, limpiarCss, contenidoDe, PANTALLAS, PIEZAS, RELOJ, ESTILO_RELOJ, FONDOS, ALINEAR, EFECTOS, ANIMS, nuevaPieza, porDefecto, limpiar, limpiarPieza, tieneFormato, fondoDe, archivosDe, fuentesDe, ARCHIVO };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else raiz.EscenaDiseno = API;
})(this);

// ---------- Lista de efectos en pantalla (la usan el servidor, el overlay de efectos y los editores de la app) ----------
// tipo: 'part' = partículas (se pueden ajustar) · 'golpe' = efecto de un momento (susto, temblor, rayo)
// emojis: lleva emojis (se pueden cambiar por los tuyos) · color: se le puede poner tu color
(function (raiz) {
  const lista = {
    confeti:     { n: '🎊 Confeti',               g: 'Fiesta',    tipo: 'part', color: true },
    globos:      { n: '🎈 Globos',                g: 'Fiesta',    tipo: 'part', emojis: true },
    fuegos:      { n: '🎆 Fuegos artificiales',   g: 'Fiesta',    tipo: 'part', color: true },
    explosion:   { n: '💥 Explosión de emojis',   g: 'Fiesta',    tipo: 'part', emojis: true },
    dinero:      { n: '💸 Lluvia de dinero',      g: 'Fiesta',    tipo: 'part', emojis: true },
    estrellas:   { n: '⭐ Estrellas',             g: 'Fiesta',    tipo: 'part', emojis: true },
    corazones:   { n: '💖 Corazones',             g: 'Fiesta',    tipo: 'part', emojis: true },
    nieve:       { n: '❄️ Nieve',                 g: 'Ambiente',  tipo: 'part', emojis: true },
    lluvia:      { n: '🌧️ Lluvia',                g: 'Ambiente',  tipo: 'part', color: true },
    hojas:       { n: '🍂 Hojas de otoño',        g: 'Ambiente',  tipo: 'part', emojis: true },
    burbujas:    { n: '🫧 Burbujas',              g: 'Ambiente',  tipo: 'part', color: true },
    fuego:       { n: '🔥 Fuego',                 g: 'Ambiente',  tipo: 'part', emojis: true },
    calabazas:   { n: '🎃 Calabazas',             g: 'Halloween', tipo: 'part', emojis: true },
    murcielagos: { n: '🦇 Murciélagos',           g: 'Halloween', tipo: 'part', emojis: true },
    emojis:      { n: '😂 Lluvia de tus emojis',  g: 'Los tuyos', tipo: 'part', emojis: true },
    tuimagen:    { n: '🖼️ Lluvia de tu imagen',   g: 'Los tuyos', tipo: 'part', img: true },
    susto:       { n: '😱 Susto (pantalla completa)', g: 'Golpes', tipo: 'golpe' },
    temblor:     { n: '📳 Temblor',               g: 'Golpes',    tipo: 'golpe' },
    rayo:        { n: '⚡ Rayo (destello)',        g: 'Golpes',    tipo: 'golpe', color: true },
  };
  // hacia dónde van las partículas de cada efecto, si no eliges otra cosa
  const dirDe = { corazones: 'sube', estrellas: 'sube', globos: 'sube', fuego: 'sube', burbujas: 'sube', murcielagos: 'cruza', explosion: 'explota' };
  const DIRS = { '': 'La de siempre', cae: '⬇ Cae desde arriba', sube: '⬆ Sube desde abajo', cruza: '➡ Cruza la pantalla', explota: '💥 Sale disparado del centro' };
  const ent = (v, a, b, d) => { const n = Number(v); return isFinite(n) && v !== '' && v !== null ? Math.max(a, Math.min(b, Math.round(n * 100) / 100)) : d; };
  // los ajustes de un efecto (cantidad, tamaño, velocidad…): se guardan solo si cambian algo
  function limpiarFx(fx) {
    if (!fx || typeof fx !== 'object') return null;
    const o = {};
    const c = ent(fx.cantidad, .2, 3, 1), t = ent(fx.tamano, .4, 3, 1), v = ent(fx.velocidad, .3, 3, 1);
    if (c !== 1) o.cantidad = c; if (t !== 1) o.tamano = t; if (v !== 1) o.velocidad = v;
    if (DIRS[fx.direccion] && fx.direccion) o.direccion = fx.direccion;
    const em = String(fx.emojis || '').replace(/[<>"'`\\&]/g, '').trim().slice(0, 40); if (em) o.emojis = em;
    if (/^#[0-9a-f]{6}$/i.test(fx.color || '')) o.color = fx.color.toLowerCase();
    if (/^[\w.\- ]{1,90}$/.test(fx.img || '') && !/\.\./.test(fx.img)) o.img = fx.img;
    return Object.keys(o).length ? o : null;
  }
  const L = { lista, ids: Object.keys(lista), dirDe, DIRS, limpiarFx, esPart: id => lista[id]?.tipo === 'part' };
  if (typeof module !== 'undefined' && module.exports) module.exports = L; else raiz.Efectos = L;
})(this);

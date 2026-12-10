// ---------- Encuestas y sorteos con el chat de todas las plataformas a la vez ----------
// Encuesta: el chat vota escribiendo !1, !2… (o solo el número). Un voto por persona y plataforma.
// Sorteo: el chat se apunta con una palabra (por defecto !participar) y se elige un ganador al azar.
// Los overlays (encuesta.html y sorteo.html) y la página de la app se actualizan por WebSocket.
const crypto = require('crypto');

module.exports = function dinamicas({ app, broadcast, log }) {
  let encuesta = null, sorteo = null, tEnc = null, tSor = null, pendiente = null;
  const ahora = () => Date.now();
  const clave = e => e.platform + ':' + String(e.user || '').toLowerCase();

  // ---- sorteo: quién puede participar ----
  // por plataforma: no (no participa) · todos · seguidores (solo TikTok) · fans (club de fans de TikTok desde nivelFans)
  // · regalo (TikTok: ya te regaló algo) · subs (suscriptores, miembros de YouTube y VIP)
  const PLATS_SOR = ['tiktok', 'kick', 'twitch', 'youtube'];
  const QUIEN_SOR = { tiktok: ['todos', 'seguidores', 'fans', 'regalo', 'subs', 'no'], kick: ['todos', 'subs', 'no'], twitch: ['todos', 'subs', 'no'], youtube: ['todos', 'subs', 'no'] };
  const TXT_QUIEN = { todos: 'todos', seguidores: 'seguidores', fans: 'club de fans', regalo: 'quien te regaló', subs: 'suscriptores' };
  const NOMBRE_PLAT = { tiktok: 'TikTok', kick: 'Kick', twitch: 'Twitch', youtube: 'YouTube' };
  function reglasDe(b = {}) {
    const quien = {};
    for (const p of PLATS_SOR) quien[p] = QUIEN_SOR[p].includes(b.quien?.[p]) ? b.quien[p] : 'todos';
    return { quien, nivelFans: Math.max(1, Math.min(50, Math.round(Number(b.nivelFans) || 1))), suerte: !!b.suerte };
  }
  // ¿puede entrar esta persona? (el streamer y los moderadores siempre pueden; la gente de prueba también)
  function puedeEntrar(e, r) {
    const q = r.quien[e.platform] || 'todos';
    if (q === 'no') return false;
    if (q === 'todos' || e.test || / \(prueba\)$/.test(e.user || '')) return true; // la gente del modo prueba entra siempre
    const rol = e.rol || {};
    switch (q) {
      case 'seguidores': return !!(rol.seguidor || rol.amigo);
      case 'fans': return (Number(rol.fans) || 0) >= r.nivelFans;
      case 'regalo': return !!rol.regalo;
      case 'subs': return !!(rol.sub || rol.vip);
      default: return false;
    }
  }
  // «doble de suerte»: suscriptores, VIP y club de fans entran con dos papeletas
  const papeletas = (e, r) => r.suerte && (e.rol?.sub || e.rol?.vip || Number(e.rol?.fans) > 0) ? 2 : 1;
  // el resumen que sale en la app y en el overlay: «Solo suscriptores» · «TikTok: club de fans (nivel 2+) · Kick: todos»
  function textoReglas(r) {
    const en = PLATS_SOR.filter(p => r.quien[p] !== 'no');
    if (!en.length) return 'Nadie puede participar';
    const t = p => TXT_QUIEN[r.quien[p]] + (r.quien[p] === 'fans' && r.nivelFans > 1 ? ` (nivel ${r.nivelFans}+)` : '');
    const iguales = en.every(p => r.quien[p] === r.quien[en[0]]);
    const donde = en.length === 4 ? '' : ' · solo ' + en.map(p => NOMBRE_PLAT[p]).join(', ');
    if (iguales) return (r.quien[en[0]] === 'todos' ? 'Abierto a todos' : 'Solo ' + t(en[0])) + donde;
    return en.map(p => `${NOMBRE_PLAT[p]}: ${t(p)}`).join(' · ');
  }

  // ---- lo que ven los overlays ----
  function pubEncuesta() {
    if (!encuesta) return null;
    const total = encuesta.opciones.reduce((n, o) => n + o.votos, 0);
    return { id: encuesta.id, pregunta: encuesta.pregunta, abierta: encuesta.abierta, fin: encuesta.fin, total, cambiar: encuesta.cambiar,
      opciones: encuesta.opciones.map((o, i) => ({ n: i + 1, texto: o.texto, votos: o.votos, pct: total ? Math.round(100 * o.votos / total) : 0, plataformas: o.plataformas })),
      ganadora: !encuesta.abierta && total ? encuesta.opciones.reduce((m, o, i, a) => o.votos > a[m].votos ? i : m, 0) + 1 : null,
      empate: !encuesta.abierta && total ? encuesta.opciones.filter(o => o.votos === Math.max(...encuesta.opciones.map(x => x.votos))).length > 1 : false };
  }
  function pubSorteo() {
    if (!sorteo) return null;
    const lista = [...sorteo.gente.values()];
    return { id: sorteo.id, palabra: sorteo.palabra, titulo: sorteo.titulo, abierto: sorteo.abierto, fin: sorteo.fin, total: lista.length,
      ultimos: lista.slice(-12).reverse(), ganador: sorteo.ganador, girando: sorteo.girando, nombres: sorteo.girando ? sorteo.nombres : undefined,
      anteriores: sorteo.anteriores, mensajes: sorteo.mensajes, formato: sorteo.formato, reglas: textoReglas(sorteo.reglas), quien: sorteo.reglas.quien,
      nivelFans: sorteo.reglas.nivelFans, suerte: sorteo.reglas.suerte, noPueden: sorteo.noPueden.size };
  }
  // los votos llegan muy seguidos: se manda como mucho 4 veces por segundo
  function avisar(que) {
    if (que === 'sorteo-ya') return broadcast({ type: 'sorteo', sorteo: pubSorteo() });
    pendiente = pendiente || new Set(); pendiente.add(que);
    if (avisar.t) return;
    avisar.t = setTimeout(() => {
      avisar.t = null; const p = pendiente; pendiente = null;
      if (p.has('encuesta')) broadcast({ type: 'encuesta', encuesta: pubEncuesta() });
      if (p.has('sorteo')) broadcast({ type: 'sorteo', sorteo: pubSorteo() });
    }, 250);
  }

  // ---- el chat ----
  function evento(e) {
    if (!e || e.kind !== 'chat' || !e.user || !e.text) return;
    const t = String(e.text).trim().toLowerCase();
    // encuesta: «!2», «2» o «!votar 2»
    if (encuesta?.abierta) {
      const m = t.match(/^(?:!votar\s*|!)?([1-9])$/);
      if (m) {
        const i = Number(m[1]) - 1;
        if (i < encuesta.opciones.length) {
          const k = clave(e), antes = encuesta.votos.get(k);
          if (antes === undefined || (encuesta.cambiar && antes !== i)) {
            if (antes !== undefined) { encuesta.opciones[antes].votos--; encuesta.opciones[antes].plataformas[e.platform]--; }
            encuesta.votos.set(k, i); encuesta.opciones[i].votos++;
            encuesta.opciones[i].plataformas[e.platform] = (encuesta.opciones[i].plataformas[e.platform] || 0) + 1;
            avisar('encuesta');
          }
        }
      }
    }
    // sorteo: la palabra para apuntarse
    if (sorteo?.abierto && (t === sorteo.palabra || t.startsWith(sorteo.palabra + ' '))) {
      const k = clave(e);
      if (!sorteo.gente.has(k) && !sorteo.anteriores.some(g => g.k === k)) {
        if (!puedeEntrar(e, sorteo.reglas)) { if (!sorteo.noPueden.has(k)) { sorteo.noPueden.add(k); avisar('sorteo'); } }
        else {
          sorteo.gente.set(k, { k, user: e.user, platform: e.platform, avatar: e.avatar || '', papeletas: papeletas(e, sorteo.reglas) });
          avisar('sorteo');
        }
      }
    }
    // lo que escribe el ganador después de ganar (para ver si está atento)
    if (sorteo?.ganador && clave(e) === sorteo.ganador.k && !sorteo.girando) {
      sorteo.mensajes = [...sorteo.mensajes, { text: String(e.text).slice(0, 200), time: ahora() }].slice(-5);
      avisar('sorteo');
    }
  }

  // ---- encuesta ----
  app.post('/api/encuesta', (req, res) => {
    const b = req.body || {};
    const pregunta = String(b.pregunta || '').trim().slice(0, 120);
    const opciones = (Array.isArray(b.opciones) ? b.opciones : []).map(o => String(o || '').trim().slice(0, 60)).filter(Boolean).slice(0, 9);
    if (!pregunta) return res.status(400).json({ error: 'Escribe la pregunta' });
    if (opciones.length < 2) return res.status(400).json({ error: 'Pon al menos 2 opciones' });
    const seg = Math.min(3600, Math.max(0, Number(b.segundos) || 0));
    clearTimeout(tEnc);
    encuesta = { id: crypto.randomUUID().slice(0, 8), pregunta, opciones: opciones.map(texto => ({ texto, votos: 0, plataformas: {} })),
      votos: new Map(), abierta: true, cambiar: !!b.cambiar, fin: seg ? ahora() + seg * 1000 : null };
    if (seg) tEnc = setTimeout(cerrarEncuesta, seg * 1000);
    log('system', `Encuesta: «${pregunta}». Votad con ${opciones.map((_, i) => '!' + (i + 1)).join(', ')}`);
    avisar('encuesta'); res.json({ ok: true, encuesta: pubEncuesta() });
  });
  function cerrarEncuesta() {
    clearTimeout(tEnc);
    if (!encuesta || !encuesta.abierta) return;
    encuesta.abierta = false; encuesta.fin = null;
    const p = pubEncuesta();
    log('system', p.total ? `Encuesta cerrada: gana «${encuesta.opciones[p.ganadora - 1].texto}»${p.empate ? ' (empate)' : ''} con ${p.total} votos` : 'Encuesta cerrada sin votos');
    avisar('encuesta');
  }
  app.post('/api/encuesta/cerrar', (req, res) => { cerrarEncuesta(); res.json({ ok: true, encuesta: pubEncuesta() }); });
  app.post('/api/encuesta/quitar', (req, res) => { clearTimeout(tEnc); encuesta = null; avisar('encuesta'); res.json({ ok: true }); });

  // ---- sorteo ----
  // cómo se elige en pantalla: rodillo (los nombres pasan como en una tragaperras) · ruleta · luces (una luz salta de nombre en nombre) · caja (caja sorpresa)
  const FORMATOS_SOR = ['rodillo', 'ruleta', 'luces', 'caja'];
  app.post('/api/sorteo', (req, res) => {
    const b = req.body || {};
    let palabra = String(b.palabra || '!participar').trim().toLowerCase().split(/\s+/)[0].slice(0, 30);
    if (!palabra) palabra = '!participar';
    const seg = Math.min(3600, Math.max(0, Number(b.segundos) || 0));
    clearTimeout(tSor);
    const reglas = reglasDe(b);
    if (PLATS_SOR.every(p => reglas.quien[p] === 'no')) return res.status(400).json({ error: 'Elige al menos una plataforma que pueda participar' });
    sorteo = { id: crypto.randomUUID().slice(0, 8), palabra, titulo: String(b.titulo || '').trim().slice(0, 80), gente: new Map(), abierto: true,
      fin: seg ? ahora() + seg * 1000 : null, ganador: null, girando: false, anteriores: [], mensajes: [],
      reglas, noPueden: new Set(), formato: FORMATOS_SOR.includes(b.formato) ? b.formato : 'rodillo' };
    if (seg) tSor = setTimeout(cerrarSorteo, seg * 1000);
    log('system', `Sorteo abierto${sorteo.titulo ? `: ${sorteo.titulo}` : ''}. Escribe ${palabra} para participar`);
    avisar('sorteo-ya'); res.json({ ok: true, sorteo: pubSorteo() });
  });
  function cerrarSorteo() {
    clearTimeout(tSor);
    if (!sorteo || !sorteo.abierto) return;
    sorteo.abierto = false; sorteo.fin = null;
    log('system', `Inscripción del sorteo cerrada: ${sorteo.gente.size} participantes`);
    avisar('sorteo-ya');
  }
  app.post('/api/sorteo/cerrar', (req, res) => { cerrarSorteo(); res.json({ ok: true, sorteo: pubSorteo() }); });
  // elegir ganador: el overlay hace girar los nombres unos segundos y luego enseña quién ganó.
  // «Volver a sortear» saca de la lista al ganador anterior (p. ej. si no contesta).
  app.post('/api/sorteo/sortear', (req, res) => {
    if (!sorteo) return res.status(400).json({ error: 'No hay ningún sorteo' });
    if (sorteo.girando) return res.status(409).json({ error: 'Ya está sorteando' });
    if (sorteo.abierto) cerrarSorteo();
    if (sorteo.ganador) { sorteo.anteriores.push(sorteo.ganador); sorteo.gente.delete(sorteo.ganador.k); sorteo.ganador = null; }
    const lista = [...sorteo.gente.values()];
    if (!lista.length) { avisar('sorteo-ya'); return res.status(400).json({ error: 'No queda nadie apuntado' }); }
    // cada persona entra con sus papeletas (2 con «doble de suerte»)
    const bombo = lista.flatMap(g => Array(g.papeletas || 1).fill(g));
    const ganador = bombo[crypto.randomInt(bombo.length)];
    // nombres que pasan por la ruleta (mezclados) y al final el ganador
    const mezcla = [...lista].sort(() => Math.random() - .5).slice(0, 30).map(g => ({ user: g.user, platform: g.platform }));
    sorteo.girando = true; sorteo.nombres = [...mezcla, { user: ganador.user, platform: ganador.platform }]; sorteo.mensajes = [];
    avisar('sorteo-ya');
    clearTimeout(tSor);
    tSor = setTimeout(() => {
      sorteo.girando = false; sorteo.nombres = undefined; sorteo.ganador = ganador;
      log('system', `🎉 Ganador del sorteo: ${ganador.user} (${ganador.platform})`);
      avisar('sorteo-ya');
    }, 5200);
    res.json({ ok: true });
  });
  app.post('/api/sorteo/quitar', (req, res) => { clearTimeout(tSor); sorteo = null; avisar('sorteo-ya'); res.json({ ok: true }); });

  // «Probar con chat de mentira»: gente inventada vota o se apunta poco a poco (no sale en el chat ni cuenta para nada más)
  const NOMBRES = ['valen.gg', 'NicoPlays', 'xSofii', 'lu_ma', 'Leo_Fps', 'camii', 'ElTioRata', 'mafe_23', 'Juanito', 'nana.uwu', 'PacoGamer', 'ari_ar', 'Dani_K', 'solecito', 'Mr_Toast', 'kiki', 'bruno.exe', 'Lia', 'TomiTom', 'rocio_rr'];
  const PLATS = ['tiktok', 'kick', 'twitch', 'youtube'];
  app.post('/api/dinamicas/simular', (req, res) => {
    const que = req.body?.que === 'sorteo' ? 'sorteo' : 'encuesta';
    if (que === 'encuesta' && !encuesta?.abierta) return res.status(400).json({ error: 'Primero empieza una encuesta' });
    if (que === 'sorteo' && !sorteo?.abierto) return res.status(400).json({ error: 'Primero abre la inscripción' });
    const n = encuesta?.opciones.length || 2;
    NOMBRES.forEach((user, i) => setTimeout(() => {
      const ev = { kind: 'chat', user: user + ' (prueba)', platform: PLATS[i % 4], test: true };
      if (que === 'sorteo' && sorteo?.reglas.quien[ev.platform] === 'no') return; // esa plataforma no participa
      // la primera opción gana un poco más, para que se note el resultado
      ev.text = que === 'sorteo' ? sorteo?.palabra : '!' + (Math.random() < .4 ? 1 : 1 + crypto.randomInt(n));
      if (ev.text) evento(ev);
    }, 150 + i * 220));
    res.json({ ok: true });
  });

  app.get('/api/dinamicas', (req, res) => res.json({ encuesta: pubEncuesta(), sorteo: pubSorteo() }));
  // para la página de la app: todos los apuntados (hasta 500)
  app.get('/api/sorteo/gente', (req, res) => res.json(sorteo ? [...sorteo.gente.values()].slice(-500) : []));

  return { evento, estado: () => ({ encuesta: pubEncuesta(), sorteo: pubSorteo() }) };
};

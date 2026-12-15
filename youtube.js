// ---------- YouTube: chat, Super Chats, Super Stickers y miembros, con la API oficial (YouTube Data API v3) ----------
// Hace falta una clave de API propia (gratis en Google Cloud). Google da 10.000 «unidades» al día:
//  · leer el chat cuesta 5 por consulta → la consultamos cada 8 s (≈ 4 h de directo al día)
//  · buscar si estás en directo cuesta 2 (cada 2 min mientras no lo estás) · espectadores: 1 por minuto
// Si se acerca al límite, va más despacio en vez de cortarse.
const fs = require('fs');
const path = require('path');
const API = 'https://www.googleapis.com/youtube/v3/';

// valor aproximado de 1 unidad de cada moneda en céntimos de dólar (1 punto de la meta ≈ 1 céntimo)
const CENT = { USD: 100, EUR: 108, GBP: 127, CAD: 73, AUD: 66, MXN: 5.5, COP: .025, ARS: .1, CLP: .11, PEN: 27, BRL: 18, UYU: 2.5, BOB: 14.5,
  PYG: .013, GTQ: 13, CRC: .2, DOP: 1.7, HNL: 4, NIO: 2.7, VES: 2.7, JPY: .67, KRW: .074, INR: 1.2, CHF: 112, PLN: 25 };
const LIMITE = 10000, CHAT_MS = 8000;

module.exports = function youtube({ state, pushState, pushEvent, log, subValue, DATA_DIR, fijarCuenta }) {
  if (!state.youtube) state.youtube = { user: '', status: 'desconectado', viewers: null, superchats: 0, miembros: 0 };
  let gen = 0, timer = null, vTimer = null, clave = '', canalId = '', videoId = '', chatId = '', pagina = '';

  // ---- cuota usada hoy (Google la reinicia a medianoche, hora del Pacífico) ----
  const CUOTA_FILE = path.join(DATA_DIR, 'youtube-cuota.json');
  const hoy = () => new Date(Date.now() - 8 * 3600e3).toISOString().slice(0, 10);
  let cuota = { dia: hoy(), usado: 0 };
  try { const c = JSON.parse(fs.readFileSync(CUOTA_FILE, 'utf8')); if (c.dia === hoy()) cuota = c; } catch {}
  function gastar(n) {
    if (cuota.dia !== hoy()) cuota = { dia: hoy(), usado: 0 };
    cuota.usado += n; state.youtube.cuota = cuota.usado;
    try { fs.writeFileSync(CUOTA_FILE, JSON.stringify(cuota)); } catch {}
  }
  state.youtube.cuota = cuota.dia === hoy() ? cuota.usado : 0;

  class ErrorYT extends Error { constructor(m, motivo) { super(m); this.motivo = motivo; } }
  async function api(ruta, params, coste) {
    gastar(coste);
    const r = await fetch(API + ruta + '?' + new URLSearchParams({ ...params, key: clave }), { signal: AbortSignal.timeout(10000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const motivo = j.error?.errors?.[0]?.reason || j.error?.status || String(r.status);
      throw new ErrorYT(j.error?.message || 'error ' + r.status, motivo);
    }
    return j;
  }
  const estado = (status, extra = {}) => { Object.assign(state.youtube, { status }, extra); pushState(); };
  function explicar(e) {
    const m = e.motivo || '';
    if (/quotaExceeded|dailyLimitExceeded|rateLimitExceeded/.test(m)) return 'límite diario de la API alcanzado (vuelve mañana)';
    if (/keyInvalid|API_KEY_INVALID|badRequest/.test(m) && /key/i.test(e.message)) return 'la clave de API no es válida';
    if (/accessNotConfigured|SERVICE_DISABLED/.test(m)) return 'activa «YouTube Data API v3» en Google Cloud';
    if (/forbidden|PERMISSION_DENIED|ipRefererBlocked/.test(m)) return 'la clave no tiene permiso (revisa sus restricciones)';
    return 'error de YouTube: ' + e.message.slice(0, 80);
  }

  // «@canal», enlace del canal, ID «UC…» o enlace de un directo
  function leerEntrada(txt) {
    txt = String(txt || '').trim();
    const v = txt.match(/(?:v=|youtu\.be\/|\/live\/|\/shorts\/)([\w-]{11})/);
    if (v) return { video: v[1] };
    const id = txt.match(/(UC[\w-]{22})/);
    if (id) return { canal: id[1] };
    const h = txt.match(/@([\w.\-]{3,30})/) || txt.match(/^([\w.\-]{3,30})$/);
    if (h) return { handle: '@' + h[1] };
    return {};
  }

  async function buscarDirecto(g) {
    if (g !== gen) return;
    try {
      let ids = videoId ? [videoId] : [];
      if (!ids.length) { // los directos salen en la lista de subidas del canal: 2 unidades en vez de las 100 de una búsqueda
        const pl = await api('playlistItems', { part: 'contentDetails', playlistId: 'UU' + canalId.slice(2), maxResults: 6 }, 1);
        ids = (pl.items || []).map(i => i.contentDetails.videoId);
      }
      if (g !== gen) return;
      if (ids.length) {
        const vs = await api('videos', { part: 'snippet,liveStreamingDetails', id: ids.join(',') }, 1);
        const vivo = (vs.items || []).find(v => v.liveStreamingDetails?.activeLiveChatId && !v.liveStreamingDetails.actualEndTime);
        if (g !== gen) return;
        if (vivo) {
          videoId = vivo.id; chatId = vivo.liveStreamingDetails.activeLiveChatId; pagina = '';
          estado('en vivo', { viewers: Number(vivo.liveStreamingDetails.concurrentViewers) || 0, titulo: vivo.snippet.title,
            stream: { embed: `https://www.youtube.com/embed/${vivo.id}?autoplay=1&mute=1` } });
          log('youtube', `Conectado al chat del directo «${vivo.snippet.title}»`);
          vTimer = setInterval(() => espectadores(g), 60000);
          return leerChat(g, true);
        }
      }
      estado('no está en vivo', { viewers: null, stream: null });
    } catch (e) {
      estado(explicar(e), { viewers: null });
      if (/quota|Limit/.test(e.motivo || '')) return; // no insistimos hasta que lo vuelvas a conectar
      if (/clave|permiso|activa/.test(state.youtube.status)) return;
    }
    if (g === gen) timer = setTimeout(() => buscarDirecto(g), 120000);
  }

  async function espectadores(g) {
    try {
      const vs = await api('videos', { part: 'liveStreamingDetails', id: videoId }, 1);
      if (g !== gen) return;
      const d = vs.items?.[0]?.liveStreamingDetails;
      if (d && !d.actualEndTime) { state.youtube.viewers = Number(d.concurrentViewers) || 0; pushState(); }
    } catch {}
  }

  async function leerChat(g, primera) {
    if (g !== gen) return;
    let espera = CHAT_MS;
    try {
      const r = await api('liveChat/messages', { liveChatId: chatId, part: 'snippet,authorDetails', maxResults: 200, ...(pagina ? { pageToken: pagina } : {}) }, 5);
      if (g !== gen) return;
      pagina = r.nextPageToken || pagina;
      if (!primera) for (const m of r.items || []) manejar(m); // lo de antes de conectar no se repite
      espera = Math.max(CHAT_MS, r.pollingIntervalMillis || 0);
      if (cuota.usado > LIMITE * .8) espera = Math.max(espera, 20000); // nos queda poco: más despacio
    } catch (e) {
      if (/liveChatEnded|liveChatNotFound|liveChatDisabled|notFound/.test(e.motivo || '')) {
        clearInterval(vTimer); log('youtube', 'El directo terminó.');
        videoId = leerEntrada(entrada).video || ''; chatId = '';
        estado('live terminado', { viewers: null, stream: null });
        timer = setTimeout(() => buscarDirecto(g), 120000); return;
      }
      estado(explicar(e));
      if (/quota|Limit/.test(e.motivo || '')) return;
      espera = 30000;
    }
    if (g === gen) timer = setTimeout(() => leerChat(g, false), espera);
  }

  function manejar(m) {
    const s = m.snippet || {}, a = m.authorDetails || {}, user = a.displayName || '?', avatar = a.profileImageUrl || '';
    switch (s.type) {
      case 'textMessageEvent':
        return pushEvent({ platform: 'youtube', kind: 'chat', user, avatar, text: s.textMessageDetails?.messageText || s.displayMessage || '',
          color: a.isChatOwner ? '#ffd600' : a.isChatModerator ? '#5e84f1' : a.isChatSponsor ? '#2ba640' : undefined, mod: !!(a.isChatOwner || a.isChatModerator),
          rol: { sub: !!a.isChatSponsor } });
      case 'superChatEvent': case 'superStickerEvent': {
        const d = s.superChatDetails || s.superStickerDetails || {};
        const puntos = Math.round(((Number(d.amountMicros) || 0) / 1e6) * (CENT[d.currency] ?? 1));
        state.youtube.superchats += puntos; pushState();
        const sticker = s.type === 'superStickerEvent';
        const msg = d.userComment ? `: “${d.userComment}”` : '';
        return pushEvent({ platform: 'youtube', kind: 'gift', user, avatar, regalo: sticker ? 'Super Sticker' : 'Super Chat',
          text: `envió un ${sticker ? 'Super Sticker' : 'Super Chat'}${msg}`, amount: d.amountDisplayString || '', value: puntos });
      }
      case 'newSponsorEvent':
        state.youtube.miembros += 1; pushState();
        return pushEvent({ platform: 'youtube', kind: 'gift', user, avatar, sub: 1, text: `se hizo miembro${s.newSponsorDetails?.memberLevelName ? ` (${s.newSponsorDetails.memberLevelName})` : ''}`, value: subValue() });
      case 'memberMilestoneChatEvent': {
        const d = s.memberMilestoneChatDetails || {};
        return pushEvent({ platform: 'youtube', kind: 'gift', user, avatar, sub: 1, text: `renovó su membresía (${d.memberMonth || '?'} meses)${d.userComment ? `: “${d.userComment}”` : ''}`, value: 0 });
      }
      case 'membershipGiftingEvent': {
        const n = Number(s.membershipGiftingDetails?.giftMembershipsCount) || 1;
        state.youtube.miembros += n; pushState();
        return pushEvent({ platform: 'youtube', kind: 'gift', user, avatar, sub: n, regaladas: true, text: `regaló ${n} sub${n > 1 ? 's' : ''}`, value: n * subValue() });
      }
    }
  }

  let entrada = '';
  async function conectar(txt, key) {
    const g = ++gen;
    clearTimeout(timer); clearInterval(vTimer);
    entrada = String(txt || '').trim(); clave = String(key || '').trim();
    canalId = ''; videoId = ''; chatId = ''; pagina = '';
    Object.assign(state.youtube, { user: '', viewers: null, stream: null, titulo: '' });
    if (!entrada) return estado('desconectado');
    if (!clave) return estado('falta la clave de API', { user: entrada.replace(/^.*youtube\.com\//, '').replace(/^@/, '') });
    const e = leerEntrada(entrada);
    if (!e.video && !e.canal && !e.handle) return estado('pon tu @canal o el enlace del directo');
    estado('conectando…', { user: (e.handle || e.canal || 'directo').replace(/^@/, '') });
    try {
      if (e.video) videoId = e.video;
      else if (e.canal) canalId = e.canal;
      else {
        const c = await api('channels', { part: 'id,snippet,statistics', forHandle: e.handle }, 1);
        if (g !== gen) return;
        if (!c.items?.length) return estado('ese canal no existe');
        canalId = c.items[0].id; state.youtube.user = (c.items[0].snippet?.customUrl || e.handle).replace(/^@/, '');
        if (!c.items[0].statistics?.hiddenSubscriberCount) fijarCuenta('youtube', c.items[0].statistics?.subscriberCount); // suscriptores = sus «seguidores»
      }
    } catch (err) { return estado(explicar(err)); }
    buscarDirecto(g);
  }

  return { conectar, manejar };
};

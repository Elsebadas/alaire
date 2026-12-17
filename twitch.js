// ---------- Twitch: chat, bits, subs, subs regaladas, raids y canjes ----------
// Se conecta al chat oficial de Twitch (IRC por WebSocket) como invitado («justinfan»): no hace falta cuenta ni contraseña.
// Si estás en directo, los espectadores y las fotos de perfil salen de decapi.me (API pública).
const WebSocket = require('ws');

module.exports = function twitch({ state, pushState, pushEvent, log, subValue, fijarCuenta, canjesOficiales = () => false }) {
  if (!state.twitch) state.twitch = { user: '', status: 'desconectado', viewers: null, bits: 0, subs: 0 };
  let ws = null, gen = 0, retry = null, poll = null, ping = null;
  const fotos = new Map();

  // las etiquetas de IRC vienen escapadas: \s = espacio, \: = ;
  const desescapar = v => String(v || '').replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\').replace(/\\r|\\n/g, '');
  function parsear(linea) {
    let tags = {}, resto = linea;
    if (resto.startsWith('@')) {
      const i = resto.indexOf(' ');
      for (const p of resto.slice(1, i).split(';')) { const [k, v = ''] = p.split('='); tags[k] = desescapar(v); }
      resto = resto.slice(i + 1);
    }
    const m = resto.match(/^(?::(\S+) )?(\S+)(?: (#\S+))?(?: :(.*))?$/);
    if (!m) return null;
    return { tags, prefix: m[1] || '', cmd: m[2], canal: m[3] || '', texto: m[4] || '' };
  }
  // emotes de Twitch: «25:0-4,12-16/1902:6-10» → se quitan del texto y se ponen como imagen en su sitio
  function conEmotes(texto, tag) {
    if (!tag) return { text: texto, emotes: [] };
    const chars = [...texto], trozos = [];
    for (const e of tag.split('/')) {
      const [id, pos] = e.split(':');
      for (const r of (pos || '').split(',')) { const [a, b] = r.split('-').map(Number); if (!isNaN(a)) trozos.push({ id, a, b }); }
    }
    trozos.sort((x, y) => x.a - y.a);
    let out = '', emotes = [], i = 0, n = 0;
    for (const t of trozos) {
      out += chars.slice(i, t.a).join(''); n += t.a - i;
      emotes.push({ index: n, url: `https://static-cdn.jtvnw.net/emoticons/v2/${t.id}/default/dark/2.0` });
      i = t.b + 1;
    }
    out += chars.slice(i).join('');
    return { text: out, emotes };
  }
  const nombre = t => t['display-name'] || t.login || '?';
  async function foto(user) {
    const k = user.toLowerCase();
    if (fotos.has(k)) return fotos.get(k);
    fotos.set(k, '');
    try {
      const r = await fetch('https://decapi.me/twitch/avatar/' + encodeURIComponent(k), { signal: AbortSignal.timeout(5000) });
      const u = (await r.text()).trim();
      if (/^https:\/\/static-cdn\.jtvnw\.net\//.test(u)) fotos.set(k, u);
    } catch {}
    return fotos.get(k);
  }

  function manejar(l) {
    const m = parsear(l); if (!m) return;
    const t = m.tags;
    if (m.cmd === 'PRIVMSG') {
      const user = nombre(t);
      const bits = Number(t.bits) || 0;
      if (bits > 0) {
        state.twitch.bits += bits; pushState();
        const msg = m.texto.replace(/\b[A-Za-z]+\d+\b/g, '').replace(/\s+/g, ' ').trim(); // quitamos los «Cheer100»
        return foto(user).then(avatar => pushEvent({ platform: 'twitch', kind: 'gift', user, avatar, regalo: 'Bits', text: `envió ${bits} bits${msg ? `: “${msg}”` : ''}`, amount: `${bits} BITS`, value: bits }));
      }
      // canje de puntos del canal (Twitch solo avisa en el chat de los que piden texto)
      if (t['custom-reward-id']) return canjesOficiales() ? undefined : pushEvent({ platform: 'twitch', kind: 'follow', type: 'reward', reward: 'Recompensa del canal', note: m.texto, user, text: `canjeó una recompensa: ${m.texto}` }); // conectado a Twitch en Inicio: el canje ya llega por ahí, con su nombre
      const { text, emotes } = conEmotes(m.texto, t.emotes);
      return pushEvent({ platform: 'twitch', kind: 'chat', user, color: t.color || undefined, text, emotes, avatar: fotos.get(user.toLowerCase()) || '',
        mod: t.mod === '1' || /(^|,)broadcaster\//.test(t.badges || ''),
        rol: { sub: t.subscriber === '1' || /(^|,)(subscriber|founder)\//.test(t.badges || ''), vip: t.vip === '1' || /(^|,)vip\//.test(t.badges || '') } });
    }
    if (m.cmd === 'USERNOTICE') {
      const user = nombre(t), id = t['msg-id'], meses = Number(t['msg-param-cumulative-months']) || 0, msg = m.texto ? `: “${m.texto}”` : '';
      switch (id) {
        case 'sub': case 'resub':
          state.twitch.subs += 1; pushState();
          return foto(user).then(avatar => pushEvent({ platform: 'twitch', kind: 'gift', user, avatar, sub: 1, text: `${id === 'resub' ? 'renovó su sub' : 'se suscribió'}${meses > 1 ? ` (${meses} meses)` : ''}${msg}`, value: subValue() }));
        case 'subgift':
          if (t['msg-param-origin-id'] && regaloEnLote.has(t['msg-param-origin-id'])) return; // ya contado en el lote
          state.twitch.subs += 1; pushState();
          return pushEvent({ platform: 'twitch', kind: 'gift', user, sub: 1, regaladas: true, text: 'regaló 1 sub', value: subValue() });
        case 'submysterygift': {
          const n = Number(t['msg-param-mass-gift-count']) || 1;
          if (t['msg-param-origin-id']) { regaloEnLote.add(t['msg-param-origin-id']); setTimeout(() => regaloEnLote.delete(t['msg-param-origin-id']), 60000); }
          state.twitch.subs += n; pushState();
          return foto(user).then(avatar => pushEvent({ platform: 'twitch', kind: 'gift', user, avatar, sub: n, regaladas: true, text: `regaló ${n} sub${n > 1 ? 's' : ''}`, value: n * subValue() }));
        }
        case 'raid': {
          const v = Number(t['msg-param-viewerCount']) || 0;
          return pushEvent({ platform: 'twitch', kind: 'follow', type: 'host', viewers: v, user: t['msg-param-displayName'] || user, text: `te hace raid con ${v} espectadores` });
        }
      }
    }
  }
  const regaloEnLote = new Set();

  async function vivo(canal) {
    try {
      const r = await fetch('https://decapi.me/twitch/viewercount/' + encodeURIComponent(canal), { signal: AbortSignal.timeout(8000) });
      const txt = (await r.text()).trim();
      if (/^\d+$/.test(txt)) {
        Object.assign(state.twitch, { status: 'en vivo', viewers: Number(txt),
          stream: { embed: `https://player.twitch.tv/?channel=${encodeURIComponent(canal)}&parent=localhost&muted=true&autoplay=true` } });
      } else if (/offline/i.test(txt)) Object.assign(state.twitch, { status: 'no está en vivo', viewers: null, stream: null });
      pushState();
      // seguidores totales del canal (para la meta «desde el total»)
      const f = (await (await fetch('https://decapi.me/twitch/followcount/' + encodeURIComponent(canal), { signal: AbortSignal.timeout(8000) })).text()).trim();
      if (/^\d+$/.test(f)) fijarCuenta('twitch', Number(f));
    } catch {}
  }

  function conectar(canal) {
    const g = ++gen;
    clearTimeout(retry); clearInterval(poll); clearInterval(ping);
    if (ws) { try { ws.removeAllListeners(); ws.close(); } catch {} ws = null; }
    canal = String(canal || '').trim().replace(/^.*twitch\.tv\//i, '').replace(/^[@#]/, '').split(/[/?]/)[0].toLowerCase();
    Object.assign(state.twitch, { user: canal, viewers: null, stream: null, status: canal ? 'conectando…' : 'desconectado' });
    pushState();
    if (!canal) return;
    if (!/^[a-z0-9_]{3,25}$/.test(canal)) { state.twitch.status = 'nombre de canal no válido'; return pushState(); }
    const s = new WebSocket('wss://irc-ws.chat.twitch.tv:443'); ws = s;
    s.on('open', () => {
      s.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      s.send('PASS SCHMOOPIIE'); s.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)));
      s.send('JOIN #' + canal);
      ping = setInterval(() => { try { s.send('PING :tmi.twitch.tv'); } catch {} }, 240000);
    });
    s.on('message', d => {
      for (const l of String(d).split('\r\n')) {
        if (!l) continue;
        if (l.startsWith('PING')) { s.send('PONG :tmi.twitch.tv'); continue; }
        if (/ JOIN #/.test(l) && /justinfan/.test(l)) { log('twitch', `Conectado al chat de ${canal}`); if (state.twitch.status === 'conectando…') { state.twitch.status = 'chat conectado'; pushState(); } vivo(canal); continue; }
        if (/ RECONNECT/.test(l)) { s.close(); continue; }
        if (/ NOTICE .*(not exist|suspended|banned)/i.test(l)) { state.twitch.status = 'ese canal no existe'; pushState(); continue; }
        try { manejar(l); } catch (e) { console.log('[twitch]', e.message); }
      }
    });
    s.on('close', () => {
      clearInterval(ping);
      if (g !== gen) return;
      log('twitch', 'Chat desconectado. Reintento en 10 s.');
      retry = setTimeout(() => conectar(canal), 10000);
    });
    s.on('error', e => console.error('[twitch] ws error', e.message));
    poll = setInterval(() => vivo(canal), 60000);
  }

  return { conectar, manejar };
};

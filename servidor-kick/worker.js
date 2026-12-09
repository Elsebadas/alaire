// ---------- AlAire · servidor de Kick (Cloudflare Worker) ----------
// Kick pide una clave secreta (Client Secret) para conectar cuentas. No puede ir dentro del instalador,
// así que la guarda este pequeño servidor y solo hace dos cosas:
//   POST /token    { code, code_verifier }  → cambia el permiso del streamer por sus claves de acceso
//   POST /renovar  { refresh_token }        → renueva esas claves cuando caducan
// Los mensajes del chat NO pasan por aquí: van directos del PC del streamer a Kick.
// Variables (Cloudflare → tu Worker → Settings → Variables and Secrets):
//   KICK_CLIENT_ID      (texto)  el Client ID de tu app de Kick
//   KICK_CLIENT_SECRET  (secreto) el Client Secret de tu app de Kick
const VUELTA = 'http://localhost:3000/kick/vuelta'; // la misma que pusiste en tu app de Kick

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const ok = s => typeof s === 'string' && s.length > 0 && s.length < 4096;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/') return json({ ok: true, servicio: 'AlAire · Kick', listo: !!(env.KICK_CLIENT_ID && env.KICK_CLIENT_SECRET) });
    if (req.method !== 'POST') return json({ error: 'No encontrado' }, 404);
    if (!env.KICK_CLIENT_ID || !env.KICK_CLIENT_SECRET) return json({ error: 'El servidor aún no tiene la app de Kick configurada' }, 503);
    let b; try { b = await req.json(); } catch { return json({ error: 'Petición no válida' }, 400); }

    let cuerpo;
    if (url.pathname === '/token') {
      if (!ok(b.code) || !ok(b.code_verifier)) return json({ error: 'Faltan datos' }, 400);
      cuerpo = { grant_type: 'authorization_code', code: b.code, code_verifier: b.code_verifier, redirect_uri: VUELTA };
    } else if (url.pathname === '/renovar') {
      if (!ok(b.refresh_token)) return json({ error: 'Faltan datos' }, 400);
      cuerpo = { grant_type: 'refresh_token', refresh_token: b.refresh_token };
    } else return json({ error: 'No encontrado' }, 404);

    const r = await fetch('https://id.kick.com/oauth/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...cuerpo, client_id: env.KICK_CLIENT_ID, client_secret: env.KICK_CLIENT_SECRET }),
    });
    const d = await r.json().catch(() => ({}));
    // solo se devuelve lo necesario (nunca el secreto)
    if (!r.ok || !d.access_token) return json({ error: d.error_description || d.error || d.message || 'Kick no aceptó la petición' }, r.status === 200 ? 400 : r.status);
    return json({ access_token: d.access_token, refresh_token: d.refresh_token, expires_in: d.expires_in, scope: d.scope });
  },
};

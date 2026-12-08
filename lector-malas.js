// ---------- Lista incluida de groserías e insultos (para el lector de chat) ----------
// Se activa con «Bloquear groserías e insultos». Va aparte de las palabras prohibidas que pone cada uno.
// Reglas de la lista:  «palabra» = esa palabra entera (y su plural) · «raiz*» = cualquier palabra que empiece así
//                      «dos palabras» = esa frase seguida.
// Para comparar se quitan acentos, se deshacen trucos (p3nd3jo, p.u.t.a, putaaaa) y se mira palabra por palabra:
// así «computadora» NO se bloquea por llevar «puta» dentro.
const LISTA = [
  // español (varios países)
  'puta', 'puto', 'putita', 'putito', 'putazo', 'putear', 'puteando', 'hijueputa', 'hijoeputa', 'hijodeputa', 'hijo de puta', 'hija de puta',
  'hdp', 'hp', 'hpta', 'ptm', 'ctm', 'csm', 'conchatumadre', 'concha tu madre', 'concha de tu madre', 'mrd', 'mierd*',
  'pendej*', 'cabron', 'cabrona', 'cabrones', 'verga', 'vergazo', 'chinga*', 'chingad*', 'culer*', 'culo', 'culiao', 'culiado', 'culia*',
  'coño', 'joder', 'jodete', 'jodido', 'jodida', 'gilipollas', 'gilipolla', 'imbecil', 'idiota', 'estupido', 'estupida', 'tarado', 'tarada',
  'retrasado', 'retrasada', 'mongolico', 'mongolica', 'subnormal', 'marica', 'maricon', 'maricona', 'mariconazo', 'joto', 'trolo',
  'zorra', 'perra', 'pinche', 'mamaguevo', 'mamahuevo', 'mamaguevos', 'careverga', 'carechimba', 'malparido', 'malparida', 'gonorrea',
  'pajero', 'pajera', 'pajuo', 'chupala', 'chupamela', 'mamamela', 'mamahuevos', 'huevon', 'weon', 'aweonao', 'boludo', 'boluda', 'pelotudo', 'pelotuda',
  'conchudo', 'conchuda', 'sudaca', 'negrata', 'puñetero', 'puñetera', 'cerdo asqueroso', 'muerete', 'suicidate', 'matate',
  // inglés
  'fuck*', 'motherfuck*', 'shit', 'shitty', 'bitch*', 'cunt', 'nigg*', 'fag', 'fags', 'faggot*', 'retard*', 'whore*', 'slut*', 'dick', 'dickhead',
  'pussy', 'asshole*', 'bastard', 'kys', 'kill yourself',
];

// texto → palabras normalizadas (sin acentos, sin trucos)
const TRUCOS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's' };
function palabras(texto) {
  const t = String(texto || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/(?<=\p{L})[013457@$]|[013457@$](?=\p{L})/gu, c => TRUCOS[c])   // solo pegados a letras: «p3nd3jo», «put@»; «5 rosas» se queda
    .replace(/(\p{L})\1{2,}/gu, '$1');                       // «putaaaa» → «puta» (las dobles como «rr» se quedan)
  const sueltas = t.split(/[^\p{L}]+/u).filter(Boolean);
  // «p u t a» o «p.u.t.a»: letras sueltas seguidas se juntan en una palabra
  const out = []; let junto = '';
  for (const w of sueltas) {
    if (w.length === 1) { junto += w; continue; }
    if (junto.length > 1) out.push(junto); junto = '';
    out.push(w);
  }
  if (junto.length > 1) out.push(junto);
  return out;
}

const norm = s => palabras(s).join(' ');
const ENTRADAS = LISTA.map(e => e.endsWith('*') ? { raiz: norm(e.slice(0, -1)) } : e.includes(' ') ? { frase: ' ' + norm(e) + ' ' } : { palabra: norm(e) });

function tieneMala(texto) {
  const ws = palabras(texto); if (!ws.length) return false;
  const frase = ' ' + ws.join(' ') + ' ';
  return ENTRADAS.some(e => e.frase ? frase.includes(e.frase)
    : e.raiz ? ws.some(w => w.startsWith(e.raiz))
    : ws.some(w => w === e.palabra || w === e.palabra + 's' || w === e.palabra + 'es'));
}

module.exports = { LISTA, tieneMala };

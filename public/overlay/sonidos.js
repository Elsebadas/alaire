// Sonidos de las alertas, generados en el navegador: no hace falta ningún archivo.
// Sonidos.play('cristal', 0.5) · Sonidos.any('f:mi-sonido.mp3') · ver «nombres» abajo
const Sonidos = (() => {
  let ctx, out, wet;

  function init() {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // compresor suave: varios sonidos a la vez no saturan
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = .003; comp.release.value = .2;
    out = ctx.createGain(); out.connect(comp).connect(ctx.destination);
    // reverb corta (sala pequeña) hecha con ruido que se apaga
    const len = Math.floor(ctx.sampleRate * 1.6), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4); }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    wet = ctx.createGain(); wet.gain.value = .25; wet.connect(conv).connect(out);
  }

  const N = n => 440 * Math.pow(2, (n - 69) / 12); // nota MIDI -> Hz (69 = La 440)

  // una nota con envolvente; fm = campana (modulación de frecuencia)
  function tone({ type = 'sine', f, t = 0, dur = .8, vol = .3, attack = .005, glide, fm, rev = true, pan = 0 }) {
    const now = ctx.currentTime + t;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, now);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, now + Math.min(dur * .6, .2));
    if (fm) {
      const m = ctx.createOscillator(), mg = ctx.createGain();
      m.frequency.value = f * fm.ratio;
      mg.gain.setValueAtTime(f * fm.index, now); mg.gain.exponentialRampToValueAtTime(1, now + dur);
      m.connect(mg).connect(o.frequency); m.start(now); m.stop(now + dur + .05);
    }
    g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + attack); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
    let node = o.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node = g.connect(p); }
    node.connect(out); if (rev) node.connect(wet);
    o.start(now); o.stop(now + dur + .05);
  }

  // soplo de aire que sube ("whoosh")
  function air({ t = 0, dur = .6, vol = .06, from = 300, to = 5000 }) {
    const now = ctx.currentTime + t, len = Math.floor(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(); s.buffer = b;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(from, now); bp.frequency.exponentialRampToValueAtTime(to, now + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + dur * .7); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
    s.connect(bp).connect(g); g.connect(out); g.connect(wet); s.start(now); s.stop(now + dur);
  }

  const PRESETS = {
    // campanita de cristal, dos notas (el de por defecto)
    cristal: () => {
      [[88, 0, -.2], [95, .1, .2]].forEach(([n, t, pan]) => {
        tone({ f: N(n), t, dur: 1.5, vol: .2, fm: { ratio: 3.5, index: 1.6 }, pan });
        tone({ f: N(n + 12), t: t + .005, dur: .35, vol: .04, pan });
      });
    },
    // moneda clásica, limpia
    moneda: () => {
      tone({ type: 'square', f: N(83), dur: .08, vol: .06, rev: false });
      tone({ type: 'square', f: N(88), t: .075, dur: .55, vol: .06 });
      tone({ f: N(100), t: .075, dur: .4, vol: .03 });
    },
    // tres burbujas que suben
    burbuja: () => { [0, .08, .16].forEach((t, i) => tone({ f: N(70 + i * 5), glide: N(82 + i * 5), t, dur: .2, vol: .22, attack: .002 })); },
    // la de antes: dos notas suaves
    suave: () => { [[81, 0], [88, .11]].forEach(([n, t]) => tone({ f: N(n), t, dur: 1.2, vol: .18 })); },
    // arpegio de 8 bits
    arcade: () => { [76, 79, 83, 88].forEach((n, i) => tone({ type: 'square', f: N(n), t: i * .06, dur: i === 3 ? .4 : .1, vol: .05, rev: i === 3 })); },

    // donación grande: soplo + acorde que sube + destellos
    fanfarria: () => {
      air({ dur: .55, vol: .05 });
      [[72, 0], [76, .07], [79, .14], [84, .22]].forEach(([n, t], i) => {
        tone({ type: 'triangle', f: N(n), t: t + .4, dur: 1.8, vol: .12, pan: (i - 1.5) * .25 });
        tone({ f: N(n + 12), t: t + .4, dur: 1.3, vol: .05, fm: { ratio: 2, index: 1 } });
      });
      [96, 100, 103, 108].forEach((n, i) => tone({ f: N(n), t: .85 + i * .06, dur: .7, vol: .035, pan: i % 2 ? .4 : -.4 }));
    },

    // suscripción: arpegio brillante que sube y se queda sonando
    estrella: () => {
      air({ dur: .35, vol: .035, from: 1200, to: 9000 });
      [79, 83, 86, 91, 95].forEach((n, i) => tone({ f: N(n), t: .12 + i * .075, dur: i === 4 ? 1.6 : .9, vol: .13, fm: { ratio: 3.5, index: .9 }, pan: (i - 2) * .2 }));
      tone({ type: 'triangle', f: N(67), t: .12, dur: 1.6, vol: .08 });
    },
    // host / raid: golpe grave + acorde que entra
    llegada: () => {
      tone({ f: 110, glide: 55, dur: .45, vol: .35, attack: .003, rev: false });
      air({ t: .02, dur: .5, vol: .045, from: 4000, to: 400 });
      [[67, 0], [71, .03], [74, .06], [79, .09]].forEach(([n, t], i) => tone({ type: 'triangle', f: N(n), t: .18 + t, dur: 1.4, vol: .09, pan: (i - 1.5) * .3 }));
    },
    // monedas cayendo
    lluvia: () => { [0, .07, .13, .2, .26, .33].forEach((t, i) => tone({ type: 'square', f: N(88 + (i % 3) * 3), t, dur: .25, vol: .035, pan: i % 2 ? .35 : -.35 })); tone({ f: N(100), t: .38, dur: .8, vol: .05, fm: { ratio: 3.5, index: 1 } }); },

    // seguidor nuevo: algo corto y discreto
    pluck: () => { tone({ type: 'triangle', f: N(79), dur: .45, vol: .14, attack: .002 }); tone({ f: N(91), t: .05, dur: .35, vol: .04 }); },
    gota: () => tone({ f: N(84), glide: N(96), dur: .3, vol: .16, attack: .002 }),

    // ---- de temporada ----
    // susto: golpe de ruido + acorde disonante muy fuerte (para los jumpscares)
    susto: () => {
      air({ dur: .5, vol: .35, from: 6000, to: 300 });
      [[58, -.3], [59, .3], [65, 0], [70, .15]].forEach(([n, pan]) => tone({ type: 'sawtooth', f: N(n), dur: 1.4, vol: .12, attack: .002, pan }));
      tone({ f: 70, glide: 35, dur: .8, vol: .5, attack: .002, rev: false });
    },
    // fantasma: un «uuuuh» que sube y baja (theremin)
    fantasma: () => {
      const now = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(N(64), now); o.frequency.linearRampToValueAtTime(N(72), now + .8); o.frequency.linearRampToValueAtTime(N(60), now + 2);
      lfo.frequency.value = 6; lg.gain.value = 9; lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.2, now + .3); g.gain.exponentialRampToValueAtTime(.0001, now + 2.2);
      o.connect(g); g.connect(out); g.connect(wet); o.start(now); lfo.start(now); o.stop(now + 2.3); lfo.stop(now + 2.3);
    },
    // latido: dos golpes graves
    latido: () => { [0, .22, .9, 1.12].forEach((t, i) => tone({ f: i % 2 ? 50 : 60, glide: 35, t, dur: .25, vol: .5, attack: .003, rev: false })); },
    // cascabeles de Navidad
    cascabeles: () => {
      for (let i = 0; i < 9; i++) [96, 101, 104].forEach(n => tone({ f: N(n) * (1 + Math.random() * .01), t: i * .09 + Math.random() * .02, dur: .3, vol: .025, fm: { ratio: 5.1, index: 2 }, pan: Math.random() - .5 }));
      [[84, .85], [88, .95], [91, 1.05]].forEach(([n, t]) => tone({ f: N(n), t, dur: 1.2, vol: .1, fm: { ratio: 3.5, index: 1 } }));
    },
    // corazón: tres notas dulces
    corazon: () => { [[84, 0], [88, .12], [91, .24]].forEach(([n, t]) => tone({ type: 'triangle', f: N(n), t, dur: 1, vol: .12 })); },
  };

  return {
    // nombre que se ve en el panel para cada sonido
    nombres: { cristal: 'Cristal', moneda: 'Moneda', burbuja: 'Burbujas', suave: 'Suave', arcade: 'Arcade', lluvia: 'Lluvia de monedas',
      fanfarria: 'Fanfarria', estrella: 'Estrella', llegada: 'Llegada', pluck: 'Toque', gota: 'Gota',
      susto: '😱 Susto', fantasma: '👻 Fantasma', latido: '💓 Latido', cascabeles: '🔔 Cascabeles', corazon: '💘 Corazón' },
    play(name, volume = .5) {
      if (!PRESETS[name]) return;
      try {
        init(); if (ctx.state === 'suspended') ctx.resume();
        out.gain.value = Math.max(0, Math.min(1, volume)) * 1.8;
        PRESETS[name]();
      } catch {}
    },
    // un valor de los ajustes: nombre de sonido, «f:archivo.mp3» o «0» (sin sonido)
    any(v, volume = .5) {
      if (!v || v === '0') return;
      if (v.startsWith('f:')) return this.file(v.slice(2), volume);
      this.play(v, volume);
    },
    // tu propio sonido: un archivo en la carpeta public/sonidos (mp3, ogg o wav)
    file(name, volume = .5) {
      try { const a = new Audio('/sonidos/' + encodeURIComponent(name)); a.volume = Math.max(0, Math.min(1, volume)); a.play().catch(() => {}); } catch {}
    },
  };
})();

// Reproduce el audio del lector de chat con un efecto de voz (Web Audio, sin programas extra).
// Lo usan el overlay «lector» (OBS / TikTok LIVE Studio) y el botón «Probar» del launcher.
// Efectos: ninguno · ardilla (aguda y rápida) · gigante (grave y lenta) · robot · eco · radio
window.LectorAudio = (() => {
  let ctx = null, sonando = null;
  const contexto = () => (ctx ||= new (window.AudioContext || window.webkitAudioContext)());

  function cadena(c, entrada, efecto) {
    const salida = c.createGain();
    if (efecto === 'robot') {
      // modulación en anillo: multiplica la voz por una onda de 55 Hz → voz metálica
      const anillo = c.createGain(); anillo.gain.value = 0;
      const osc = c.createOscillator(); osc.type = 'square'; osc.frequency.value = 55;
      osc.connect(anillo.gain); osc.start();
      const seco = c.createGain(); seco.gain.value = 0.25;
      entrada.connect(anillo).connect(salida); entrada.connect(seco).connect(salida);
      return { salida, parar: () => { try { osc.stop(); } catch {} } };
    }
    if (efecto === 'eco') {
      const retardo = c.createDelay(1); retardo.delayTime.value = 0.22;
      const vuelta = c.createGain(); vuelta.gain.value = 0.38;
      entrada.connect(salida);
      entrada.connect(retardo); retardo.connect(vuelta).connect(retardo); retardo.connect(salida);
      return { salida };
    }
    if (efecto === 'radio') {
      const graves = c.createBiquadFilter(); graves.type = 'highpass'; graves.frequency.value = 600;
      const agudos = c.createBiquadFilter(); agudos.type = 'lowpass'; agudos.frequency.value = 3000;
      const sucio = c.createWaveShaper(); const n = 512, curva = new Float32Array(n);
      for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; curva[i] = Math.tanh(x * 3); }
      sucio.curve = curva;
      entrada.connect(graves).connect(agudos).connect(sucio).connect(salida);
      return { salida };
    }
    entrada.connect(salida);
    return { salida };
  }

  // devuelve una promesa que se cumple cuando termina (o si la paran)
  function reproducir(url, { efecto = 'ninguno', volumen = 0.9, mudo = false } = {}) {
    parar();
    return new Promise(resolve => {
      const a = new Audio(url);
      a.crossOrigin = 'anonymous';
      // ardilla / gigante: cambiar la velocidad SIN conservar el tono
      const ritmo = efecto === 'ardilla' ? 1.45 : efecto === 'gigante' ? 0.72 : 1;
      a.playbackRate = ritmo; a.preservesPitch = a.mozPreservesPitch = a.webkitPreservesPitch = ritmo === 1;
      let fx = null, fin = false, nodos = [];
      // al acabar se desconecta todo: si no, en un directo largo se acumulan cientos y el audio empieza a cortarse
      const acabar = () => { if (fin) return; fin = true; fx?.parar?.(); nodos.forEach(n => { try { n.disconnect(); } catch {} }); if (sonando?.a === a) sonando = null; resolve(); };
      try {
        const c = contexto(); c.resume?.();
        const src = c.createMediaElementSource(a);
        fx = cadena(c, src, efecto);
        const vol = c.createGain(); vol.gain.value = mudo ? 0 : Math.max(0, Math.min(1, volumen));
        fx.salida.connect(vol).connect(c.destination); nodos = [src, fx.salida, vol];
      } catch { a.volume = mudo ? 0 : volumen; } // sin Web Audio: suena sin efecto
      a.onended = acabar; a.onerror = acabar;
      sonando = { a, acabar };
      a.play().catch(acabar);
    });
  }
  function parar() { if (sonando) { sonando.a.pause(); sonando.acabar(); } }
  return { reproducir, parar };
})();

/** Todo el sonido se sintetiza aqui: no hay archivos de audio. */
export function crearSonido() {
  let c, sal, vi, viG, cu, cuG, eco, listo = false, mudo = false, prox = 0, golpe = -9; const e = { viento: 0.5, latido: 0, bpm: 64, cueva: 0, calido: 0 };
  const ruidoBuf = () => { const b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.12; d[i] = l; } return b; };
  const env = (g, t, a, p, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const nota = (f, t, d, v, tipo = 'sine', at = 0.01, ec = 0.5) => { const o = c.createOscillator(), g = c.createGain(), w = c.createGain(); o.type = tipo; o.frequency.value = f; env(g, t, at, v, d); w.gain.value = ec; o.connect(g); g.connect(sal); g.connect(w); w.connect(eco); o.start(t); o.stop(t + at + d + 0.1); return o; };
  const soplo = (t, d, f, v, q = 1, tipo = 'bandpass') => { const s = c.createBufferSource(), fi = c.createBiquadFilter(), g = c.createGain(); s.buffer = vi.buffer; fi.type = tipo; fi.frequency.value = f; fi.Q.value = q; env(g, t, 0.006, v, d); s.connect(fi); fi.connect(g); g.connect(sal); s.start(t, Math.random() * 3); s.stop(t + d + 0.1); };
  const api = {
    get estado() { return c ? c.state : "sin iniciar"; },
    e, get mudo() { return mudo; }, get activo() { return listo; },
    iniciar() {
      if (listo) { c.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; c = new AC(); listo = true; sal = c.createGain(); sal.gain.value = mudo ? 0 : 0.85; const com = c.createDynamicsCompressor(); sal.connect(com); com.connect(c.destination);
      eco = c.createConvolver(); const b = c.createBuffer(2, c.sampleRate * 2.6, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2.6); } eco.buffer = b; const eg = c.createGain(); eg.gain.value = 0.32; eco.connect(eg); eg.connect(sal);
      vi = c.createBufferSource(); vi.buffer = ruidoBuf(); vi.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.7; viG = c.createGain(); viG.gain.value = 0; const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 190; lfo.connect(lg); lg.connect(f.frequency); lfo.start(); vi.connect(f); f.connect(viG); viG.connect(sal); vi.start();
      cuG = c.createGain(); cuG.gain.value = 0; cuG.connect(sal); cu = [55, 82.4, 110.2].map((q, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = q; g.gain.value = [0.5, 0.2, 0.12][i]; o.connect(g); g.connect(cuG); o.start(); return o; }); api.calG = c.createGain(); api.calG.gain.value = 0; api.calG.connect(sal); api.calG.connect(eco);
      [146.8, 220, 277.2, 329.6, 440].forEach((q, i) => { for (const de of [-3, 3]) { const o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = q; o.detune.value = de + i; fl.type = 'lowpass'; fl.frequency.value = 900; g.gain.value = 0.035; o.connect(fl); fl.connect(g); g.connect(api.calG); o.start(); } });
      prox = c.currentTime + 0.3;
    },
    silenciar(v) { mudo = v; if (listo) sal.gain.setTargetAtTime(v ? 0 : 0.85, c.currentTime, 0.05); },
    /** Devuelve la intensidad visual del latido (0 a 1). El reloj propio permite que se vea aunque no haya audio. */
    actualizar(t) {
      if (t >= api._p) { api._p = Math.max(api._p + 60 / e.bpm, t); golpe = t; if (listo && e.latido > 0.01 && !mudo) { const n = c.currentTime + 0.01; for (const [d, f, v] of [[0, 62, 0.85], [0.2, 50, 0.6]]) { const o = nota(f, n + d, 0.17, v * e.latido, 'sine', 0.012, 0.5); o.frequency.setValueAtTime(f * 1.5, n + d); o.frequency.exponentialRampToValueAtTime(f * 0.72, n + d + 0.12); } } }
      if (listo) { const n = c.currentTime; viG.gain.setTargetAtTime(e.viento * 0.9, n, 0.4); cuG.gain.setTargetAtTime(e.cueva * 0.2, n, 0.6); api.calG.gain.setTargetAtTime(e.calido * 0.55, n, 0.9); }
      const d = t - golpe; return e.latido * (Math.exp(-d * 9) + 0.6 * (d > 0.2 ? Math.exp(-(d - 0.2) * 9) : 0));
    }, _p: 0,
    paso() { if (listo) { soplo(c.currentTime, 0.11, 900 + Math.random() * 500, 0.5, 0.8); soplo(c.currentTime + 0.05, 0.08, 2300, 0.16, 1); } },
    aparato(i) { if (listo) { const n = c.currentTime; nota([392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5][i % 8], n, 0.5, 0.10, 'sine', 0.01, 0.8); nota(120, n, 0.12, 0.12, 'triangle', 0.005, 0.2); } },
    trazo(p) { if (listo) nota(520 * Math.pow(2, p * 1.0), c.currentTime, 0.16, 0.055, 'sine', 0.008, 0.9); },
    punto(i) { if (listo) { const f = [523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7][i % 7]; nota(f, c.currentTime, 0.7, 0.14, 'sine', 0.006, 1); nota(f * 2, c.currentTime, 0.4, 0.04, 'sine', 0.006, 1); } },
    aviso() { if (listo) { nota(196, c.currentTime, 0.18, 0.2, 'triangle', 0.01, 0.2); nota(185, c.currentTime + 0.13, 0.22, 0.2, 'triangle', 0.01, 0.2); } },
    logro() { if (listo) [523.3, 659.3, 784, 1046.5].forEach((f, i) => nota(f, c.currentTime + i * 0.07, 1.1, 0.10, 'sine', 0.01, 1)); },
    corte() { if (listo) { soplo(c.currentTime, 0.7, 3400, 0.22, 2); nota(880, c.currentTime, 0.9, 0.08, 'sine', 0.02, 1); nota(110, c.currentTime, 0.8, 0.3, 'sine', 0.02, 0.6); } },
    onda() { if (listo) { const n = c.currentTime; [220, 277.2, 329.6, 440, 554.4, 659.3].forEach((f, i) => nota(f, n + i * 0.09, 2.6, 0.085, 'sine', 0.35, 1)); soplo(n, 2.4, 1500, 0.10, 0.7); } },
  };
  return api;
}

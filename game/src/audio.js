// STARFALL SURVEY — synthesized sound. One job: WebAudio bleeps and chimes,
// no audio files, no network. Silent until the first input wakes the context.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;

  // The context exists only after a user gesture wakes it: creating one
  // earlier makes the browser warn on every call, and attract mode needs none.
  function ensure() {
    return ctx;
  }

  /** Call on the first real input so the browser allows sound. */
  function wake() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function blip(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      gain.gain.setValueAtTime(vol || 0.08, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      osc.connect(gain).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + dur);
    } catch { /* sound is decoration; never break the game */ }
  }

  return {
    wake,
    /** The scan pulse going out. */
    scan() { blip(880, 0.35, 'sine', 0.06, 220); },
    /** A site lights up under the pulse. */
    ping() { blip(1320, 0.18, 'triangle', 0.07); },
    /** A survey lands: a small rising chime. */
    discovery() {
      blip(523, 0.22, 'sine', 0.09);
      setTimeout(() => blip(784, 0.3, 'sine', 0.09), 90);
      setTimeout(() => blip(1046, 0.4, 'sine', 0.07), 180);
    },
    /** A relic found: a deeper two-note chime on top of the discovery. */
    relic() {
      setTimeout(() => blip(392, 0.4, 'triangle', 0.08), 260);
      setTimeout(() => blip(587, 0.5, 'triangle', 0.07), 380);
    },
    /** The deep signal from the far corner. */
    signal() { blip(196, 0.9, 'sine', 0.09, 392); },
    /** A purchase at the dock. */
    buy() { blip(660, 0.12, 'square', 0.05); blip(990, 0.16, 'square', 0.04); },
    /** The expedition is lost. */
    lost() { blip(220, 1.2, 'sawtooth', 0.07, 55); },
    /** The Choir is answered. */
    win() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.5, 'sine', 0.08), i * 140));
    },
    /** Engine hum follows thrust; call every frame with true/false. */
    engine(on) {
      const c = ensure();
      if (!c) return;
      try {
        if (on && !engineOsc) {
          engineOsc = c.createOscillator();
          engineGain = c.createGain();
          engineOsc.type = 'sawtooth';
          engineOsc.frequency.setValueAtTime(52, c.currentTime);
          engineGain.gain.setValueAtTime(0.0, c.currentTime);
          engineGain.gain.linearRampToValueAtTime(0.035, c.currentTime + 0.15);
          engineOsc.connect(engineGain).connect(c.destination);
          engineOsc.start();
        } else if (!on && engineOsc) {
          const osc = engineOsc;
          const gain = engineGain;
          engineOsc = null;
          engineGain = null;
          gain.gain.linearRampToValueAtTime(0.0, c.currentTime + 0.1);
          setTimeout(() => { try { osc.stop(); } catch {} }, 150);
        }
      } catch { /* never break the game for sound */ }
    },
  };
}

// Every sound is synthesised with WebAudio: short oscillator and filtered-noise blips, no
// audio files. The context is created lazily on the first user gesture, so a headless run
// or a browser that blocks audio never throws.
export function createSounds() {
  let context = null;
  let noiseBuffer = null;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      const length = Math.floor(context.sampleRate * 0.25);
      noiseBuffer = context.createBuffer(1, length, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
    } catch {
      context = null;
    }
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (ctx === null) return;
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(amp).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Audio is decoration: a failure here must never break the game.
    }
  }

  function noise(dur, gain, filterFreq) {
    const ctx = ensure();
    if (ctx === null || noiseBuffer === null) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(gain, ctx.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      source.connect(filter).connect(amp).connect(ctx.destination);
      source.start();
      source.stop(ctx.currentTime + dur);
    } catch {
      // Audio is decoration: a failure here must never break the game.
    }
  }

  return {
    /** Unlock the context from a user gesture (click or keypress). */
    unlock() {
      const ctx = ensure();
      if (ctx !== null && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    /** A wooden thunk when the axe meets a tree or a rock. */
    chop() {
      noise(0.09, 0.25, 900);
      tone(140, 0.08, 'triangle', 0.18, 70);
    },
    /** A bright blip when something is picked up or gathered. */
    pickup() {
      tone(660, 0.09, 'sine', 0.16, 990);
    },
    /** Two warm notes when a recipe is finished. */
    craft() {
      tone(392, 0.12, 'triangle', 0.18);
      setTimeout(() => tone(523, 0.16, 'triangle', 0.18), 90);
    },
    /** A low thud when the player is hurt. */
    hurt() {
      tone(180, 0.22, 'sawtooth', 0.2, 60);
      noise(0.15, 0.2, 500);
    },
    /** A short airy whoosh when the player swings. */
    swing() {
      noise(0.12, 0.12, 2400);
    },
    /** A low wobbling growl when a wolf closes in. */
    growl() {
      tone(75, 0.5, 'sawtooth', 0.14, 55);
      tone(95, 0.45, 'sawtooth', 0.08, 60);
    },
    /** A soft pop when the player eats. */
    eat() {
      tone(440, 0.08, 'sine', 0.14, 660);
    },
    /** A rising chime when day breaks or night falls. */
    chime() {
      tone(523, 0.3, 'sine', 0.12);
      setTimeout(() => tone(659, 0.3, 'sine', 0.12), 110);
      setTimeout(() => tone(784, 0.4, 'sine', 0.12), 220);
    },
    /** A crackle when a campfire is raised. */
    fire() {
      noise(0.4, 0.16, 1400);
      tone(220, 0.2, 'triangle', 0.1, 330);
    },
    /** A rising major arpeggio for surviving all five days. */
    win() {
      [523, 659, 784, 1047].forEach((freq, index) => {
        setTimeout(() => tone(freq, 0.4, 'triangle', 0.16), index * 130);
      });
    },
    /** A falling minor phrase for the end of a run. */
    lose() {
      [392, 330, 262, 196].forEach((freq, index) => {
        setTimeout(() => tone(freq, 0.35, 'triangle', 0.14), index * 150);
      });
    },
  };
}

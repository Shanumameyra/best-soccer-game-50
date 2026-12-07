// Every sound is synthesized with WebAudio: no audio files, no network, no
// licensed samples. A tiny synth: oscillators for whistles and thumps, filtered
// noise for the crowd. Created lazily on the first user gesture, so browsers
// allow it; muted with M.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let cheerNodes = null;

  function ensure() {
    if (context !== null) return context;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    return context;
  }

  /** Call from a user gesture (click / key) so the context is allowed to start. */
  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') void ctx.resume();
  }

  function tone(freqStart, freqEnd, duration, type, gainValue, when = 0) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + duration);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(gainValue, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  }

  function noiseBurst(duration, filterFreq, gainValue, when = 0) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const t0 = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + duration);
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (master !== null) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** A boot hitting the ball: low thump. */
    kick(power = 1) {
      tone(150 + 60 * power, 55, 0.12, 'sine', 0.5 * power);
      noiseBurst(0.06, 900, 0.18 * power);
    },
    /** A short pass tick. */
    pass() {
      tone(320, 210, 0.07, 'triangle', 0.22);
    },
    /** The referee's whistle: one blast, or three for full time. */
    whistle(blasts = 1) {
      for (let i = 0; i < blasts; i += 1) {
        tone(2350, 2250, 0.28, 'square', 0.12, i * 0.38);
        tone(2470, 2380, 0.28, 'square', 0.07, i * 0.38);
      }
    },
    /** The crowd roars: a swell of filtered noise that fades over a few seconds. */
    cheer(seconds = 2.5) {
      const ctx = ensure();
      if (ctx === null || muted) return;
      this.stopCheer();
      const length = Math.floor(ctx.sampleRate * seconds);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.5;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start();
      cheerNodes = { source, gain };
    },
    stopCheer() {
      if (cheerNodes !== null) {
        try {
          cheerNodes.source.stop();
        } catch {
          // Already stopped: nothing to do.
        }
        cheerNodes = null;
      }
    },
    /** A low goal horn under the cheer. */
    horn() {
      tone(196, 196, 0.7, 'sawtooth', 0.16);
      tone(147, 147, 0.7, 'sawtooth', 0.14);
    },
  };
}

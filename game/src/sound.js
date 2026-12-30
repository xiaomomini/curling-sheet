// sound.js — original WebAudio synth sounds (lazy, mute, safe when unavailable)
let ctx = null;
let master = null;
let noiseBuf = null;
let muted = false;
let sweepSrc = null;
let sweepGain = null;
let sweepTimer = 0;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);
    // white noise buffer (2 s)
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) {
    ctx = null;
  }
  return ctx;
}

export function unlock() {
  const c = ensure();
  if (c && c.state === "suspended") c.resume().catch(() => {});
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.8;
  if (muted) stopSweep();
  return muted;
}

export function isMuted() {
  return muted;
}

function noiseBurst(dur, freq, q, gain, type = "bandpass") {
  const c = ensure();
  if (!c || muted || !noiseBuf) return;
  try {
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    const now = c.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + dur + 0.05);
  } catch (e) {}
}

export function click() {
  const c = ensure();
  if (!c || muted) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    const now = c.currentTime;
    o.type = "triangle";
    o.frequency.setValueAtTime(680, now);
    o.frequency.exponentialRampToValueAtTime(420, now + 0.07);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    o.connect(g);
    g.connect(master);
    o.start(now);
    o.stop(now + 0.12);
  } catch (e) {}
}

export function slide() {
  noiseBurst(0.55, 900, 0.6, 0.22, "bandpass");
  noiseBurst(0.35, 320, 0.8, 0.12, "lowpass");
}

export function clack(strength = 1) {
  const c = ensure();
  if (!c || muted) return;
  const s = Math.max(0.2, Math.min(1, strength));
  noiseBurst(0.07, 1900 + 500 * s, 1.6, 0.28 * s, "bandpass");
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    const now = c.currentTime;
    o.type = "sine";
    o.frequency.setValueAtTime(150 + 40 * s, now);
    o.frequency.exponentialRampToValueAtTime(60, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.3 * s, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    o.connect(g);
    g.connect(master);
    o.start(now);
    o.stop(now + 0.2);
  } catch (e) {}
}

export function sweepTick(phase) {
  // rhythmic shh-shh while sweeping; called ~every 0.26 s from the loop
  const c = ensure();
  if (!c || muted || !noiseBuf) return;
  try {
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    src.playbackRate.value = 0.9 + 0.2 * (phase % 2);
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(2400, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(1500, c.currentTime + 0.2);
    f.Q.value = 0.9;
    const g = c.createGain();
    const now = c.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.13, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + 0.25);
  } catch (e) {}
}

export function stopSweep() {
  sweepSrc = null;
  sweepGain = null;
  sweepTimer = 0;
}

export function chime() {
  const c = ensure();
  if (!c || muted) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const o = c.createOscillator();
      const g = c.createGain();
      const t0 = c.currentTime + i * 0.11;
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      o.connect(g);
      g.connect(master);
      o.start(t0);
      o.stop(t0 + 0.6);
    });
  } catch (e) {}
}

export function horn() {
  const c = ensure();
  if (!c || muted) return;
  try {
    // curling-club horn: two detuned low saws swelling and fading
    [0, 0.35].forEach((delay, i) => {
      const o = c.createOscillator();
      const o2 = c.createOscillator();
      const f = c.createBiquadFilter();
      const g = c.createGain();
      const now = c.currentTime + delay;
      o.type = "sawtooth";
      o2.type = "sawtooth";
      o.frequency.value = i === 0 ? 174.6 : 196;
      o2.frequency.value = i === 0 ? 176.2 : 197.5;
      f.type = "lowpass";
      f.frequency.value = 720;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.16, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      o.connect(f);
      o2.connect(f);
      f.connect(g);
      g.connect(master);
      o.start(now);
      o2.start(now);
      o.stop(now + 0.95);
      o2.stop(now + 0.95);
    });
  } catch (e) {}
}

export function sweepPulse(dt, active) {
  if (!active) {
    sweepTimer = 0;
    return;
  }
  sweepTimer += dt;
  if (sweepTimer >= 0.26) {
    sweepTimer -= 0.26;
    sweepTick(Math.random() < 0.5 ? 0 : 1);
  }
}

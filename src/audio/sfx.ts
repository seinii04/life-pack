// Synthesised sound effects (Web Audio API) — no audio files to license or download.
type Sfx = 'tap' | 'tear' | 'whoosh' | 'flip' | 'reveal' | 'new' | 'coin' | 'unlock' | 'error' | 'charge';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = true;
let volume = 0.6;

export function configureSfx(on: boolean, vol: number) {
  enabled = on;
  volume = vol;
  if (master) master.gain.value = vol * 0.5;
}

function ac() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = volume * 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.3, slideTo?: number) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(master!);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(start: number, dur: number, from: number, to: number, gain = 0.25, q = 1.2) {
  const c = ctx!;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, start);
  f.frequency.exponentialRampToValueAtTime(to, start + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(gain, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(master!);
  src.start(start);
}

const SCALE = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];

export function play(name: Sfx, rarity = 0) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + 0.01;
  switch (name) {
    case 'tap':
      tone(880, t, 0.06, 'triangle', 0.12);
      break;
    case 'tear':
      noise(t, 0.35, 1800, 6000, 0.35, 0.8);
      noise(t + 0.05, 0.25, 600, 2500, 0.2, 2);
      break;
    case 'whoosh':
      noise(t, 0.4, 300, 2400, 0.18, 0.7);
      break;
    case 'flip':
      noise(t, 0.08, 3000, 1200, 0.25, 3);
      tone(420, t, 0.08, 'triangle', 0.08, 640);
      break;
    case 'charge':
      tone(110, t, 1.1, 'sawtooth', 0.06, 440);
      noise(t, 1.1, 200, 4000, 0.08, 1);
      break;
    case 'reveal': {
      const notes = [2, 3, 4, 5, 6, 7][rarity] ?? 2;
      for (let i = 0; i < notes; i++) tone(SCALE[i], t + i * 0.07, 0.5 + i * 0.05, rarity >= 3 ? 'triangle' : 'sine', 0.16);
      if (rarity >= 4) {
        tone(SCALE[6] * 2, t + notes * 0.07, 1.4, 'sine', 0.1);
        tone(SCALE[3] / 2, t, 1.6, 'triangle', 0.12);
      }
      break;
    }
    case 'new':
      tone(1318.5, t, 0.25, 'sine', 0.15);
      tone(1975.5, t + 0.08, 0.35, 'sine', 0.13);
      break;
    case 'coin':
      tone(987.8, t, 0.08, 'square', 0.06);
      tone(1318.5, t + 0.07, 0.25, 'square', 0.06);
      break;
    case 'unlock':
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.06, 0.5, 'triangle', 0.14));
      break;
    case 'error':
      tone(196, t, 0.18, 'square', 0.08);
      tone(147, t + 0.1, 0.22, 'square', 0.08);
      break;
  }
}

export function vibrate(pattern: number | number[], on: boolean) {
  if (on && 'vibrate' in navigator) {
    try { navigator.vibrate(pattern); } catch { /* ignore */ }
  }
}

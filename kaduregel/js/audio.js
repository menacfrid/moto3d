'use strict';
/* Sound effects and the bouncy tune, all generated with Web Audio. */

let AC = null, master = null, musicG = null, musicOn = true, nextT = 0, mStep = 0, noiseBuf = null;

function initAudio() {
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
      musicG = AC.createGain(); musicG.gain.value = 0.5; musicG.connect(master);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      nextT = AC.currentTime + 0.1;
    }
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { AC = null; }
}
function tone(f, t, dur, type, vol, dest, slide) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(t, dur, vol, freq, q, dest) {
  if (!AC) return;
  const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
  const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.15, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest || master); s.start(t); s.stop(t + dur + 0.05);
}
const sfx = {
  kick(p) { if (AC) { const t = AC.currentTime; tone(150 + p * 60, t, 0.14, 'sine', 0.5, null, 50); noise(t, 0.06, 0.25, 1800, 0.7); } },
  whistle(long) { if (AC) { const t = AC.currentTime, d = long ? 0.9 : 0.3; tone(2350, t, d, 'square', 0.08); tone(2420, t, d, 'square', 0.06); } },
  cheer() { if (AC) { const t = AC.currentTime; noise(t, 2.8, 0.5, 900, 0.5); noise(t, 2.4, 0.3, 2200, 0.8); [0, 4, 7, 12].forEach((s, i) => tone(293.66 * Math.pow(2, s / 12), t + i * 0.11, 0.3, 'triangle', 0.25)); } },
  ooh() { if (AC) noise(AC.currentTime, 0.9, 0.22, 600, 0.6); },
  save() { if (AC) { const t = AC.currentTime; tone(220, t, 0.12, 'triangle', 0.3, null, 110); noise(t, 0.5, 0.18, 1200, 0.6); } },
  post() { if (AC) { const t = AC.currentTime; tone(880, t, 0.35, 'sine', 0.35); tone(1320, t, 0.25, 'sine', 0.15); } },
  meow() { if (AC) { const t = AC.currentTime; tone(700, t, 0.35, 'sawtooth', 0.12, null, 420); } },
  bonus() { if (AC) { const t = AC.currentTime; [0, 5, 9, 14].forEach((s, i) => tone(440 * Math.pow(2, s / 12), t + i * 0.07, 0.18, 'square', 0.12)); } },
  heavy() { if (AC) { const t = AC.currentTime; tone(160, t, 0.5, 'sawtooth', 0.18, null, 70); } }
};

// original tune in D freygish, oom-pah bass
const SC = [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 523.25, 587.33, 622.25, 739.99];
const MEL = [
  0, 2, 3, 4, 4, 3, 2, 3,   4, 5, 4, 3, 2, 1, 0, -1,
  0, 2, 3, 4, 4, 5, 6, 5,   4, 3, 2, 1, 0, 0, 0, -1,
  7, 7, 6, 5, 6, 5, 4, -1,  5, 5, 4, 3, 4, 3, 2, -1,
  3, 4, 5, 6, 7, 6, 5, 4,   3, 2, 1, 2, 0, -1, 0, -1,
  // second strain, an octave play on the same scale
  4, 4, 7, 7, 6, 5, 4, 5,   6, 6, 5, 4, 3, 2, 3, -1,
  4, 4, 7, 7, 8, 7, 6, 5,   4, 5, 4, 3, 2, 1, 0, -1,
  2, 3, 4, 2, 3, 4, 5, 3,   4, 5, 6, 4, 7, -1, 7, -1,
  6, 5, 4, 3, 4, 3, 2, 1,   0, 2, 4, 2, 0, -1, 0, -1
];
const CH_D = [73.42, 110, 185, 220], CH_G = [98, 146.83, 196, 233.08], CH_C = [65.41, 98, 155.56, 196];
const CH = [CH_D, CH_D, CH_D, CH_D, CH_G, CH_D, CH_C, CH_D, CH_D, CH_G, CH_D, CH_D, CH_G, CH_D, CH_C, CH_D];
const E8 = 0.168;
function music(paused) {
  if (!AC) return;
  if (nextT < AC.currentTime) nextT = AC.currentTime + 0.05;
  while (nextT < AC.currentTime + 0.25) {
    if (musicOn && !paused) {
      const n = MEL[mStep], c = CH[mStep >> 3], s = mStep & 7;
      if (n >= 0) { tone(SC[n], nextT, E8 * 0.92, 'square', 0.08, musicG); tone(SC[n] * 2, nextT, E8 * 0.5, 'triangle', 0.05, musicG); }
      if (s % 4 === 0) tone(s === 0 ? c[0] : c[1], nextT, E8 * 1.6, 'triangle', 0.3, musicG);
      if (s % 4 === 2) { tone(c[2], nextT, E8 * 0.7, 'sawtooth', 0.05, musicG); tone(c[3], nextT, E8 * 0.7, 'sawtooth', 0.05, musicG); noise(nextT, 0.05, 0.08, 6000, 1, musicG); }
      if (s % 2 === 1) noise(nextT, 0.03, 0.035, 8000, 1.5, musicG);
    }
    nextT += E8; mStep = (mStep + 1) % MEL.length;
  }
}
